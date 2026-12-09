/**
 * 展覽資訊自動同步與探勘腳本 (Zero-dependency Node.js 20+/24)
 *
 * 執行方式：
 *   node scripts/update-exhibitions.mjs
 *   node scripts/update-exhibitions.mjs --dry-run
 *
 * 功能：
 * 1. 檢查已追蹤展覽官網的連線狀態與 JSON-LD (@type: Event) 結構化展期更新
 * 2. 掃描 Google News RSS 國內外展覽公告，嚴格過濾「僅展覽資訊」與四大領域
 * 3. 自動更新對應展覽之最新公告或新增自動探勘之新展會，並寫入 sync-log.json
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RSS_DISCOVERY_FEEDS,
  EXHIBITION_POSITIVE_KEYWORDS,
  NON_EXHIBITION_EXCLUDE_KEYWORDS,
  CATEGORY_KEYWORDS
} from './sources.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT_DIR, 'data', 'exhibitions.json');
const LOG_FILE = path.join(ROOT_DIR, 'data', 'sync-log.json');

const DRY_RUN = process.argv.includes('--dry-run');
const FETCH_TIMEOUT_MS = 8500;
const USER_AGENT = 'MedCareExpoHubBot/1.0 (+https://github.com/medcare-expo-hub)';

function decodeHtmlEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithTimeout(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7'
      },
      redirect: 'follow'
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text, finalUrl: res.url };
  } catch (err) {
    return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'timeout' : err.message, text: '' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 解析 HTML 中的 Schema.org Event JSON-LD，若有更精確或更新年份的官方展期則擷取
 */
function extractJsonLdEventDates(html) {
  const results = [];
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const json = JSON.parse(match[1].trim());
      const items = Array.isArray(json) ? json : json['@graph'] ? json['@graph'] : [json];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const type = Array.isArray(item['@type']) ? item['@type'].join(',') : String(item['@type'] || '');
        if (/Event/i.test(type) && item.startDate) {
          const start = normalizeIsoDate(item.startDate);
          const end = normalizeIsoDate(item.endDate || item.startDate);
          if (start && end && start <= end) {
            results.push({ startDate: start, endDate: end, name: item.name || '' });
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return results;
}

function normalizeIsoDate(raw) {
  if (!raw) return null;
  const isoMatch = String(raw).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * 從中英文公告標題或摘要中嘗試擷取展覽起訖日期 (YYYY-MM-DD)
 */
function extractDateRangeFromText(text) {
  if (!text) return null;

  // 格式 1: 2027年5月13日～5月16日 或 2027/05/13 - 2027/05/16
  const zhRange = text.match(/(\d{4})\s*[年\/\-]\s*(\d{1,2})\s*[月\/\-]\s*(\d{1,2})\s*日?\s*[~～\-–—至]\s*(?:(\d{4})\s*[年\/\-]\s*)?(?:(\d{1,2})\s*[月\/\-]\s*)?(\d{1,2})\s*日?/);
  if (zhRange) {
    const y1 = Number(zhRange[1]);
    const m1 = Number(zhRange[2]);
    const d1 = Number(zhRange[3]);
    const y2 = Number(zhRange[4] || y1);
    const m2 = Number(zhRange[5] || m1);
    const d2 = Number(zhRange[6]);
    if (isValidDateParts(y1, m1, d1) && isValidDateParts(y2, m2, d2)) {
      return {
        startDate: toIso(y1, m1, d1),
        endDate: toIso(y2, m2, d2)
      };
    }
  }

  // 格式 2: May 13 - 16, 2027 or Sept. 15-18, 2027
  const months = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };
  const enRange = text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2})\s*[\-–—to]+\s*(?:(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+)?(\d{1,2}),?\s+(202[6-9])\b/i);
  if (enRange) {
    const m1 = months[enRange[1].toLowerCase().replace('.', '')];
    const d1 = Number(enRange[2]);
    const m2 = enRange[3] ? months[enRange[3].toLowerCase().replace('.', '')] : m1;
    const d2 = Number(enRange[4]);
    const y = Number(enRange[5]);
    if (m1 && m2 && isValidDateParts(y, m1, d1) && isValidDateParts(y, m2, d2)) {
      return {
        startDate: toIso(y, m1, d1),
        endDate: toIso(y, m2, d2)
      };
    }
  }

  return null;
}

function isValidDateParts(y, m, d) {
  return y >= 2026 && y <= 2030 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

function toIso(y, m, d) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parseRssItems(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const getTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? decodeHtmlEntities(m[1]) : '';
    };
    const title = getTag('title');
    const link = getTag('link');
    const pubDate = getTag('pubDate');
    const description = getTag('description');
    if (title && link) {
      items.push({ title, link, pubDate, description });
    }
  }
  return items;
}

function classifyCategories(text) {
  const lower = text.toLowerCase();
  const matched = [];
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      matched.push(cat);
    }
  }
  return matched;
}

function isStrictExhibitionAnnouncement(text) {
  const lower = text.toLowerCase();
  const hasPositive = EXHIBITION_POSITIVE_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()));
  const hasExcluded = NON_EXHIBITION_EXCLUDE_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()));
  return hasPositive && !hasExcluded;
}

function findMatchingExhibition(exhibitions, text, todayIso) {
  const lower = text.toLowerCase();
  const yearMatch = text.match(/\b(202[6-9])\b/);
  const targetYear = yearMatch ? yearMatch[1] : null;

  const aliases = [
    'ATLife', '台北國際照顧博覽會', 'Cares Expo', '台灣醫療科技展', 'Healthcare+ Expo',
    'Medical Taiwan', '台灣國際醫療暨健康照護展', '智慧城市展', '亞洲生技大展', 'BIO Asia-Taiwan',
    'REHACARE', 'MEDICA', 'HIMSS', 'ATA Nexus', 'Care Show Japan', 'H.C.R.', 'CSUN',
    'ATIA', 'WHX Dubai', 'HLTH', 'ViVE', 'Medical Fair Thailand', 'Medical Fair Asia'
  ];

  // 優先比對年份相符或尚未結束之場次
  const ordered = [...exhibitions].sort((a, b) => {
    const aYearMatch = targetYear && a.startDate.startsWith(targetYear) ? 1 : 0;
    const bYearMatch = targetYear && b.startDate.startsWith(targetYear) ? 1 : 0;
    if (aYearMatch !== bYearMatch) return bYearMatch - aYearMatch;
    const aFuture = a.endDate >= todayIso ? 1 : 0;
    const bFuture = b.endDate >= todayIso ? 1 : 0;
    return bFuture - aFuture;
  });

  for (const expo of ordered) {
    const keyTokens = [
      expo.title.replace(/202\d/g, '').trim(),
      expo.englishTitle.replace(/202\d/g, '').trim()
    ].filter((t) => t.length >= 4);

    for (const alias of aliases) {
      if (lower.includes(alias.toLowerCase()) &&
          (expo.title.toLowerCase().includes(alias.toLowerCase()) ||
           expo.englishTitle.toLowerCase().includes(alias.toLowerCase()))) {
        return expo;
      }
    }
    if (keyTokens.some((tok) => lower.includes(tok.toLowerCase()))) {
      return expo;
    }
  }
  return null;
}

function slugifyId(title, startDate) {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const hash = Buffer.from(title).toString('hex').slice(0, 6);
  return `auto-${ascii || 'expo'}-${startDate}-${hash}`;
}

async function main() {
  const now = new Date();
  const nowIso = now.toISOString();
  const todayIso = nowIso.slice(0, 10);

  const rawData = await fs.readFile(DATA_FILE, 'utf8');
  const dataset = JSON.parse(rawData);
  let exhibitions = Array.isArray(dataset.exhibitions) ? dataset.exhibitions : [];

  let logData = { runs: [] };
  try {
    logData = JSON.parse(await fs.readFile(LOG_FILE, 'utf8'));
  } catch {
    logData = { runs: [] };
  }

  let officialChecked = 0;
  let officialOnline = 0;
  let datesUpdated = 0;
  let rssItemsScanned = 0;
  let newlyDiscovered = 0;
  let announcementsAttached = 0;

  console.log(`[MedCare Expo Hub] 開始自動同步展覽資訊 (${nowIso})`);

  // 1. 檢查各官方展覽網站健康度與 Schema.org Event 展期更新
  const uniqueUrls = [...new Set(exhibitions.map((e) => e.officialUrl).filter(Boolean))];
  const urlCheckResults = new Map();

  await Promise.all(
    uniqueUrls.map(async (url) => {
      officialChecked += 1;
      const res = await fetchWithTimeout(url);
      urlCheckResults.set(url, res);
      if (res.ok) officialOnline += 1;
    })
  );

  for (const expo of exhibitions) {
    const check = urlCheckResults.get(expo.officialUrl);
    if (!check) continue;

    if (check.ok) {
      expo.lastVerifiedAt = nowIso;
      expo.sourceStatus = 'online';

      const events = extractJsonLdEventDates(check.text);
      const matchingFuture = events.find((ev) => ev.startDate >= todayIso);
      if (matchingFuture && expo.startDate < todayIso) {
        // 若現有記錄已過期且官網公告了下一屆未來展期，自動推進或更新日期
        if (matchingFuture.startDate !== expo.startDate) {
          expo.startDate = matchingFuture.startDate;
          expo.endDate = matchingFuture.endDate;
          datesUpdated += 1;
          console.log(`  ↻ 自動更新官網展期: ${expo.title} -> ${expo.startDate} ~ ${expo.endDate}`);
        }
      }
    } else {
      expo.sourceStatus = check.status === 403 ? 'protected' : 'unreachable';
    }
  }

  // 2. 掃描 RSS 展覽公告來源 (僅收錄展覽公告、嚴格篩選四大領域)
  for (const feed of RSS_DISCOVERY_FEEDS) {
    const res = await fetchWithTimeout(feed.url);
    if (!res.ok || !res.text) {
      console.log(`  ⚠ RSS 無法連線 (${feed.id}): ${res.error || res.status}`);
      continue;
    }

    const items = parseRssItems(res.text);
    rssItemsScanned += items.length;

    for (const item of items) {
      const combinedText = `${item.title} ${item.description}`;
      if (!isStrictExhibitionAnnouncement(combinedText)) continue;

      const categories = classifyCategories(combinedText);
      if (categories.length === 0) continue;

      // 優先比對是否屬於既有的展覽之最新公告
      const existing = findMatchingExhibition(exhibitions, combinedText, todayIso);
      if (existing) {
        const pubIso = normalizeIsoDate(item.pubDate) || todayIso;
        if (!existing.latestAnnouncement || pubIso >= existing.latestAnnouncement.date) {
          existing.latestAnnouncement = {
            title: item.title.slice(0, 140),
            url: item.link,
            date: pubIso
          };
          announcementsAttached += 1;
        }
        continue;
      }

      // 若為新發現的展覽且可明確解析出未來展期日期，自動新增至資料庫
      const extractedDates = extractDateRangeFromText(combinedText);
      if (extractedDates && extractedDates.endDate >= todayIso) {
        const cleanTitle = item.title.replace(/\s*[-|–]\s*[^-|–]+$/, '').trim();
        const isDuplicate = exhibitions.some(
          (e) => e.title === cleanTitle || (e.startDate === extractedDates.startDate && e.categories[0] === categories[0] && e.region === feed.regionHint)
        );
        if (isDuplicate) continue;

        const isTaiwan = /台灣|台北|台中|高雄|南港|世貿|taiwan|taipei/i.test(combinedText);
        const region = isTaiwan ? '國內' : feed.regionHint;

        exhibitions.push({
          id: slugifyId(cleanTitle, extractedDates.startDate),
          title: cleanTitle,
          englishTitle: cleanTitle,
          region,
          country: region === '國內' ? '台灣' : feed.defaultCountry,
          city: isTaiwan ? '台灣（詳見公告）' : '國際展區（詳見公告）',
          venue: '詳見官方展覽公告',
          startDate: extractedDates.startDate,
          endDate: extractedDates.endDate,
          categories,
          tags: ['自動探勘', ...categories],
          organizer: 'RSS 自動探勘收錄',
          audience: ['醫護與臨床專業', '產業與科技 B2B'],
          admission: '詳見官方展覽公告',
          admissionType: 'free',
          transit: '詳見官方交通指引',
          summary: decodeHtmlEntities(item.description).slice(0, 180) || '由自動排程從公開展覽公告探勘收錄之展會資訊。',
          officialUrl: item.link,
          sourceType: 'rss-discovered',
          lastVerifiedAt: nowIso
        });
        newlyDiscovered += 1;
        console.log(`  ✚ 自動探勘新增展覽: ${cleanTitle} (${extractedDates.startDate})`);
      }
    }
  }

  // 3. 自動淘汰過期超過 180 天之歷史展覽並依日期排序
  const cutoffDate = new Date(now.getTime() - 180 * 86400 * 1000).toISOString().slice(0, 10);
  exhibitions = exhibitions
    .filter((e) => e.endDate >= cutoffDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  dataset.meta = {
    ...dataset.meta,
    lastUpdated: nowIso,
    totalSources: uniqueUrls.length + RSS_DISCOVERY_FEEDS.length,
    autoUpdateEnabled: true
  };
  dataset.exhibitions = exhibitions;

  const runRecord = {
    runAt: nowIso,
    status: 'success',
    officialChecked,
    officialOnline,
    rssItemsScanned,
    newlyDiscovered,
    datesUpdated,
    announcementsAttached,
    note: `完成自動同步：檢查 ${officialChecked} 個官網來源（${officialOnline} 個即時連線回應）、掃描 ${rssItemsScanned} 則 RSS 展訊，新增 ${newlyDiscovered} 場展覽、更新 ${datesUpdated} 筆展期、關聯 ${announcementsAttached} 則最新展會公告。`
  };

  logData.lastRunAt = nowIso;
  logData.nextScheduledHint = '每 6 小時（台灣時間 02:00 / 08:00 / 14:00 / 20:00）由 GitHub Actions 自動執行';
  logData.mode = 'github-actions-cron';
  logData.summary = {
    totalExhibitions: exhibitions.length,
    officialChecked,
    rssFeedsChecked: RSS_DISCOVERY_FEEDS.length,
    newlyDiscovered,
    datesUpdated
  };
  logData.runs = [runRecord, ...(logData.runs || [])].slice(0, 20);

  if (!DRY_RUN) {
    await fs.writeFile(DATA_FILE, JSON.stringify(dataset, null, 2) + '\n', 'utf8');
    await fs.writeFile(LOG_FILE, JSON.stringify(logData, null, 2) + '\n', 'utf8');
    console.log(`[MedCare Expo Hub] 同步完成並寫入資料檔 (${exhibitions.length} 筆展覽)`);
  } else {
    console.log('[MedCare Expo Hub] Dry-run 完成:', runRecord.note);
  }
}

main().catch((err) => {
  console.error('[MedCare Expo Hub] 自動更新失敗:', err);
  process.exit(1);
});
