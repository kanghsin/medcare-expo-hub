/**
 * MedCare Expo Hub 前端互動應用程式
 * 支援：互動式全球展區地圖、即時開展倒數計時器、四大領域佔比點擊篩選、
 * 深淺色主題切換、個人觀展行程抽屜（整合 .ics 匯出與列印）、多視圖與自動更新紀錄
 */

const SAVED_STORAGE_KEY = 'medcare_expo_saved_ids_v1';
const THEME_STORAGE_KEY = 'medcare_expo_theme_v1';

// 真實地理經緯度與 ISO-3166-1 Numeric ID 對照（Natural Earth 110m）
const COUNTRY_GEO = {
  '台灣': { lonlat: [121.56, 25.03], isoId: '158', label: '台灣', dx: 10, dy: 4 },
  '日本': { lonlat: [139.69, 35.69], isoId: '392', label: '日本', dx: 10, dy: -4 },
  '泰國': { lonlat: [100.50, 13.75], isoId: '764', label: '泰國', dx: -32, dy: 4 },
  '新加坡': { lonlat: [103.82, 1.35], isoId: '702', label: '新加坡', dx: 10, dy: 6 },
  '阿聯': { lonlat: [55.27, 25.20], isoId: '784', label: '阿聯', dx: 10, dy: 4 },
  '德國': { lonlat: [10.45, 51.16], isoId: '276', label: '德國', dx: 10, dy: -2 },
  '荷蘭': { lonlat: [5.29, 52.13], isoId: '528', label: '荷蘭', dx: -36, dy: -6 },
  '西班牙': { lonlat: [-3.74, 40.46], isoId: '724', label: '西班牙', dx: -40, dy: 6 },
  '美國': { lonlat: [-98.58, 39.83], isoId: '840', label: '美國', dx: 12, dy: 4 }
};

const ISO_TO_COUNTRY = Object.fromEntries(
  Object.entries(COUNTRY_GEO).map(([name, info]) => [info.isoId, name])
);

const MAP_VIEW_PRESETS = {
  world: { center: [15, 20], scale: 175 },
  asia: { center: [112, 20], scale: 520 },
  europe: { center: [8, 49], scale: 760 },
  america: { center: [-96, 38], scale: 450 }
};

let worldCountriesFeatures = null;
let renderedMapFocus = null;

const state = {
  exhibitions: [],
  syncLog: null,
  selectedCategories: new Set(),
  region: 'ALL',
  country: 'ALL',
  admission: 'ALL',
  audience: 'ALL',
  mapFocus: 'world',
  timeframe: 'active',
  sortBy: 'date-asc',
  search: '',
  includeEnded: false,
  viewMode: 'grid',
  savedIds: new Set(loadSavedIds()),
  countdownTimer: null
};

const dom = {
  statTotal: document.getElementById('statTotal'),
  statTotalSub: document.getElementById('statTotalSub'),
  statDomestic: document.getElementById('statDomestic'),
  statInternational: document.getElementById('statInternational'),
  statNextTitle: document.getElementById('statNextTitle'),
  statNextMeta: document.getElementById('statNextMeta'),
  nextExpoCard: document.getElementById('nextExpoCard'),
  cdDays: document.getElementById('cdDays'),
  cdHours: document.getElementById('cdHours'),
  cdMins: document.getElementById('cdMins'),
  cdSecs: document.getElementById('cdSecs'),
  lastUpdatedBadge: document.getElementById('lastUpdatedBadge'),

  worldRadarSvg: document.getElementById('worldRadarSvg'),
  mapFallbackMsg: document.getElementById('mapFallbackMsg'),
  mapTooltip: document.getElementById('mapTooltip'),
  mapResetBtn: document.getElementById('mapResetBtn'),

  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  countrySelect: document.getElementById('countrySelect'),
  admissionSelect: document.getElementById('admissionSelect'),
  audienceSelect: document.getElementById('audienceSelect'),
  timeframeSelect: document.getElementById('timeframeSelect'),
  sortSelect: document.getElementById('sortSelect'),
  includeEndedToggle: document.getElementById('includeEndedToggle'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),

  filteredCount: document.getElementById('filteredCount'),
  resultsContainer: document.getElementById('resultsContainer'),
  emptyState: document.getElementById('emptyState'),

  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeIcon: document.getElementById('themeIcon'),
  themeLabel: document.getElementById('themeLabel'),

  openAnalyticsBtn: document.getElementById('openAnalyticsBtn'),
  analyticsModal: document.getElementById('analyticsModal'),
  closeAnalyticsModal: document.getElementById('closeAnalyticsModal'),
  analyticsSummaryStrip: document.getElementById('analyticsSummaryStrip'),
  monthlyChartWrap: document.getElementById('monthlyChartWrap'),
  domainCompareChartWrap: document.getElementById('domainCompareChartWrap'),

  openWizardBtn: document.getElementById('openWizardBtn'),
  wizardModal: document.getElementById('wizardModal'),
  closeWizardModal: document.getElementById('closeWizardModal'),
  wizardProgressBar: document.getElementById('wizardProgressBar'),
  wizardStepLabel: document.getElementById('wizardStepLabel'),
  wizardBody: document.getElementById('wizardBody'),

  openPlannerBtn: document.getElementById('openPlannerBtn'),
  plannerCountBadge: document.getElementById('plannerCountBadge'),
  plannerDrawerBackdrop: document.getElementById('plannerDrawerBackdrop'),
  closePlannerBtn: document.getElementById('closePlannerBtn'),
  plannerList: document.getElementById('plannerList'),
  exportAllIcsBtn: document.getElementById('exportAllIcsBtn'),
  printPlannerBtn: document.getElementById('printPlannerBtn'),

  detailModal: document.getElementById('detailModal'),
  modalBody: document.getElementById('modalBody'),
  closeDetailModal: document.getElementById('closeDetailModal'),

  syncModal: document.getElementById('syncModal'),
  openSyncModalBtn: document.getElementById('openSyncModalBtn'),
  closeSyncModal: document.getElementById('closeSyncModal'),
  syncLogList: document.getElementById('syncLogList'),
  localSyncBar: document.getElementById('localSyncBar'),
  triggerLocalSyncBtn: document.getElementById('triggerLocalSyncBtn'),

  introSplash: document.getElementById('introSplash'),
  splashParticles: document.getElementById('splashParticles'),
  splashBarFill: document.getElementById('splashBarFill'),
  splashPercent: document.getElementById('splashPercent'),
  backToTopBtn: document.getElementById('backToTopBtn')
};

function loadSavedIds() {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistSavedIds() {
  try {
    localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify([...state.savedIds]));
  } catch {
    // Ignore storage quota errors
  }
  updatePlannerBadge();
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  dom.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  dom.themeLabel.textContent = theme === 'dark' ? '淺色期刊' : '深色模式';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore
  }
}

function initTheme() {
  let saved = 'light';
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY) || 'light';
  } catch {
    saved = 'light';
  }
  applyTheme(saved);
}

function updatePlannerBadge() {
  const validCount = state.exhibitions.filter((e) => state.savedIds.has(e.id)).length;
  dom.plannerCountBadge.textContent = String(validCount);
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDays(fromIso, toIso) {
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

function getExpoTiming(expo) {
  const today = getTodayIso();
  const daysToStart = diffDays(today, expo.startDate);
  const daysToEnd = diffDays(today, expo.endDate);

  if (daysToEnd < 0) {
    return { status: 'ended', label: '已結束', badgeClass: 'status-ended', daysToStart };
  }
  if (daysToStart <= 0 && daysToEnd >= 0) {
    return { status: 'ongoing', label: '展覽進行中', badgeClass: 'status-ongoing', daysToStart: 0 };
  }
  if (daysToStart <= 30) {
    return { status: 'soon', label: `倒數 ${daysToStart} 天`, badgeClass: 'status-soon', daysToStart };
  }
  return { status: 'upcoming', label: `${daysToStart} 天後開展`, badgeClass: 'status-upcoming', daysToStart };
}

function formatDateRange(startIso, endIso) {
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const s = new Date(`${startIso}T00:00:00`);
  const e = new Date(`${endIso}T00:00:00`);
  const sStr = `${s.getFullYear()}/${s.getMonth() + 1}/${s.getDate()} (${weekdays[s.getDay()]})`;
  const eStr = s.getFullYear() === e.getFullYear()
    ? `${e.getMonth() + 1}/${e.getDate()} (${weekdays[e.getDay()]})`
    : `${e.getFullYear()}/${e.getMonth() + 1}/${e.getDate()} (${weekdays[e.getDay()]})`;
  return startIso === endIso ? sStr : `${sStr} – ${eStr}`;
}

function formatTaipeiTime(isoStr) {
  if (!isoStr) return '尚未同步';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('zh-TW', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }) + ' (UTC+8)';
}

function startLiveCountdown(targetExpo) {
  if (state.countdownTimer) clearInterval(state.countdownTimer);
  if (!targetExpo) {
    dom.cdDays.textContent = '00';
    dom.cdHours.textContent = '00';
    dom.cdMins.textContent = '00';
    dom.cdSecs.textContent = '00';
    return;
  }

  const updateTick = () => {
    const targetMs = new Date(`${targetExpo.startDate}T09:00:00+08:00`).getTime();
    const diff = Math.max(0, targetMs - Date.now());
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);

    dom.cdDays.textContent = String(days).padStart(2, '0');
    dom.cdHours.textContent = String(hours).padStart(2, '0');
    dom.cdMins.textContent = String(mins).padStart(2, '0');
    dom.cdSecs.textContent = String(secs).padStart(2, '0');
  };

  updateTick();
  state.countdownTimer = setInterval(updateTick, 1000);
}

function populateCountries() {
  const countries = [...new Set(state.exhibitions.map((e) => e.country).filter(Boolean))]
    .sort((a, b) => (a === '台灣' ? -1 : b === '台灣' ? 1 : a.localeCompare(b, 'zh-Hant')));

  const current = state.country;
  dom.countrySelect.innerHTML = '<option value="ALL">全部國家</option>' +
    countries.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  if (countries.includes(current)) dom.countrySelect.value = current;
}

function animateCountUp(el, target) {
  if (!el) return;
  const duration = 650;
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = String(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function updateOverviewStats() {
  const active = state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended');
  const domestic = active.filter((e) => e.region === '國內');
  const intl = active.filter((e) => e.region === '國外');

  animateCountUp(dom.statTotal, active.length);
  dom.statTotalSub.textContent = `涵蓋 ${new Set(active.map((e) => e.country)).size} 個國家／地區`;
  animateCountUp(dom.statDomestic, domestic.length);
  animateCountUp(dom.statInternational, intl.length);

  // 更新四大領域佔比條
  const total = Math.max(1, active.length);
  for (const cat of ['輔具', '長照', '遠距醫療', '智慧醫療']) {
    const count = active.filter((e) => e.categories.includes(cat)).length;
    const countEl = document.getElementById(`countCat${cat}`);
    const barEl = document.getElementById(`barCat${cat}`);
    if (countEl) countEl.textContent = String(count);
    if (barEl) barEl.style.width = `${Math.round((count / total) * 100)}%`;
  }

  const sortedActive = [...active].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const next = sortedActive[0];
  if (next) {
    dom.statNextTitle.textContent = next.title;
    dom.statNextMeta.textContent = `${formatDateRange(next.startDate, next.endDate)} · ${next.country} ${next.city}`;
    dom.nextExpoCard.onclick = () => openDetailModal(next);
    startLiveCountdown(next);
  } else {
    dom.statNextTitle.textContent = '目前無即將開展項目';
    dom.statNextMeta.textContent = '等待下次自動同步';
    dom.nextExpoCard.onclick = null;
    startLiveCountdown(null);
  }

  renderWorldRadarMap(active);
  updatePlannerBadge();
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === '1') return resolve();
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.dataset.src = src;
    s.addEventListener('load', () => {
      s.dataset.loaded = '1';
      resolve();
    }, { once: true });
    s.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
    document.head.appendChild(s);
  });
}

async function ensureWorldAtlasLoaded() {
  if (worldCountriesFeatures) return worldCountriesFeatures;

  const [, , atlasRes] = await Promise.all([
    window.d3 ? Promise.resolve() : loadExternalScript('vendor/d3.min.js').catch(() => loadExternalScript('https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js')),
    window.topojson ? Promise.resolve() : loadExternalScript('vendor/topojson-client.min.js').catch(() => loadExternalScript('https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js')),
    fetch('data/world-110m.json').catch(() => fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json'))
  ]);

  if (!window.d3 || !window.topojson) {
    throw new Error('地圖套件尚未載入');
  }
  const res = atlasRes.ok ? atlasRes : await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json');
  if (!res.ok) throw new Error('無法取得世界地圖向量資料');
  const topo = await res.json();
  worldCountriesFeatures = window.topojson
    .feature(topo, topo.objects.countries)
    .features.filter((f) => String(f.id) !== '010'); // 排除南極洲以保留最佳比例
  return worldCountriesFeatures;
}

function updateWorldMapSelection() {
  dom.mapResetBtn.classList.toggle('hidden', state.country === 'ALL');
  if (!window.d3) return;
  const d3 = window.d3;
  const svg = d3.select(dom.worldRadarSvg);

  svg.selectAll('path.map-country.has-expo').classed('is-selected', (d) => {
    const countryName = ISO_TO_COUNTRY[String(d.id).padStart(3, '0')];
    return state.country === countryName;
  });

  svg.selectAll('g.map-pin-group').each(function () {
    const g = d3.select(this);
    const country = g.attr('data-map-country');
    const isSelected = state.country === country;
    const isTaiwan = country === '台灣';
    const color = isSelected ? '#7c3aed' : isTaiwan ? '#ec4899' : '#3b82f6';
    g.select('.map-pin-dot').attr('fill', color);
    g.select('.map-pin-pulse')
      .attr('stroke', color)
      .classed('is-pulsing', isSelected || isTaiwan);
  });
}

async function renderWorldRadarMap(activeExhibitions) {
  const byCountry = new Map();
  for (const expo of activeExhibitions) {
    if (!COUNTRY_GEO[expo.country]) continue;
    if (!byCountry.has(expo.country)) byCountry.set(expo.country, []);
    byCountry.get(expo.country).push(expo);
  }

  dom.mapResetBtn.classList.toggle('hidden', state.country === 'ALL');

  // 若已經繪製過相同縮放區域，僅更新選取樣式避免重繪 177 個國家向量路徑
  if (renderedMapFocus === state.mapFocus && dom.worldRadarSvg.childElementCount > 0) {
    updateWorldMapSelection();
    return;
  }

  try {
    const features = await ensureWorldAtlasLoaded();
    dom.mapFallbackMsg.classList.add('hidden');

    const d3 = window.d3;
    const preset = MAP_VIEW_PRESETS[state.mapFocus] || MAP_VIEW_PRESETS.world;
    const projection = d3.geoNaturalEarth1()
      .center(preset.center)
      .scale(preset.scale)
      .translate([480, 225]);

    const pathGen = d3.geoPath(projection);
    const svg = d3.select(dom.worldRadarSvg);
    svg.selectAll('*').remove();

    // 經緯格線
    const graticule = d3.geoGraticule10();
    svg.append('path')
      .datum(graticule)
      .attr('class', 'map-graticule')
      .attr('d', pathGen);

    // 真實國家地理輪廓
    const countriesGroup = svg.append('g');
    countriesGroup.selectAll('path')
      .data(features)
      .join('path')
      .attr('d', pathGen)
      .attr('class', (d) => {
        const countryName = ISO_TO_COUNTRY[String(d.id).padStart(3, '0')];
        if (!countryName || !byCountry.has(countryName)) return 'map-country';
        const classes = ['map-country', 'has-expo'];
        if (countryName === '台灣') classes.push('is-taiwan');
        if (state.country === countryName) classes.push('is-selected');
        return classes.join(' ');
      })
      .on('mouseenter', (event, d) => {
        const countryName = ISO_TO_COUNTRY[String(d.id).padStart(3, '0')];
        if (!countryName || !byCountry.has(countryName)) return;
        const list = byCountry.get(countryName);
        dom.mapTooltip.innerHTML = `<strong>${escapeHtml(countryName)}</strong> · ${list.length} 場展覽（最近：${escapeHtml(list[0].title)}）`;
        dom.mapTooltip.classList.remove('hidden');
      })
      .on('mouseleave', () => {
        dom.mapTooltip.classList.add('hidden');
      })
      .on('click', (event, d) => {
        const countryName = ISO_TO_COUNTRY[String(d.id).padStart(3, '0')];
        if (!countryName || !byCountry.has(countryName)) return;
        toggleMapCountryFilter(countryName, activeExhibitions);
      });

    // 以台灣為中心連線至各國展區之大地測量弧線
    const twCoord = COUNTRY_GEO['台灣'].lonlat;
    const arcsGroup = svg.append('g').attr('class', 'map-arcs');
    for (const [country] of byCountry.entries()) {
      if (country === '台灣') continue;
      const target = COUNTRY_GEO[country].lonlat;
      arcsGroup.append('path')
        .datum({ type: 'LineString', coordinates: [twCoord, target] })
        .attr('d', pathGen);
    }

    // 展會國家座標脈衝點與標籤
    const pinsGroup = svg.append('g');
    for (const [country, list] of byCountry.entries()) {
      const geo = COUNTRY_GEO[country];
      const projected = projection(geo.lonlat);
      if (!projected) continue;
      const [px, py] = projected;
      if (px < -10 || px > 970 || py < -10 || py > 450) continue;

      const isSelected = state.country === country;
      const isTaiwan = country === '台灣';
      const color = isSelected ? '#7c3aed' : isTaiwan ? '#ec4899' : '#3b82f6';
      const r = isTaiwan ? 6.5 : Math.min(8, 4.5 + list.length * 0.55);

      const g = pinsGroup.append('g')
        .attr('class', 'map-pin-group')
        .attr('data-map-country', country)
        .on('mouseenter', () => {
          dom.mapTooltip.innerHTML = `<strong>${escapeHtml(country)}</strong> · ${list.length} 場展覽（最近：${escapeHtml(list[0].title)}）`;
          dom.mapTooltip.classList.remove('hidden');
        })
        .on('mouseleave', () => dom.mapTooltip.classList.add('hidden'))
        .on('click', () => toggleMapCountryFilter(country, activeExhibitions));

      g.append('circle')
        .attr('class', `map-pin-pulse ${isSelected || isTaiwan ? 'is-pulsing' : ''}`)
        .attr('cx', px)
        .attr('cy', py)
        .attr('r', r + 2)
        .attr('stroke', color);

      g.append('circle')
        .attr('class', 'map-pin-dot')
        .attr('cx', px)
        .attr('cy', py)
        .attr('r', r)
        .attr('fill', color);

      g.append('text')
        .attr('class', 'map-pin-label')
        .attr('x', px + geo.dx)
        .attr('y', py + geo.dy)
        .text(`${geo.label} (${list.length})`);
    }

    renderedMapFocus = state.mapFocus;
  } catch {
    dom.mapFallbackMsg.classList.remove('hidden');
    dom.mapFallbackMsg.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;padding:16px">
        ${[...byCountry.entries()].map(([country, list]) => `
          <button type="button" class="chip ${state.country === country ? 'active' : ''}" data-fallback-country="${escapeHtml(country)}" style="pointer-events:auto">
            ${escapeHtml(country)} (${list.length})
          </button>
        `).join('')}
      </div>
    `;
    dom.mapFallbackMsg.querySelectorAll('[data-fallback-country]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleMapCountryFilter(btn.getAttribute('data-fallback-country'), activeExhibitions);
      });
    });
  }
}

function toggleMapCountryFilter(country, activeExhibitions) {
  state.country = state.country === country ? 'ALL' : country;
  dom.countrySelect.value = state.country;
  renderWorldRadarMap(activeExhibitions);
  renderResults();
}

function getFilteredExhibitions() {
  const query = state.search.trim().toLowerCase();

  const filtered = state.exhibitions.filter((expo) => {
    const timing = getExpoTiming(expo);

    if (!state.includeEnded && timing.status === 'ended' && state.timeframe !== 'saved') {
      return false;
    }

    if (state.selectedCategories.size > 0) {
      const hasCat = expo.categories.some((c) => state.selectedCategories.has(c));
      if (!hasCat) return false;
    }

    if (state.region !== 'ALL' && expo.region !== state.region) {
      return false;
    }

    if (state.country !== 'ALL' && expo.country !== state.country) {
      return false;
    }

    if (state.admission !== 'ALL' && (expo.admissionType || 'free') !== state.admission) {
      return false;
    }

    if (state.audience !== 'ALL') {
      const listAud = expo.audience || [];
      if (!listAud.includes(state.audience)) return false;
    }

    if (state.timeframe === 'soon30') {
      if (timing.status === 'ended' || timing.daysToStart > 30) return false;
    } else if (state.timeframe === 'soon90') {
      if (timing.status === 'ended' || timing.daysToStart > 90) return false;
    } else if (state.timeframe === 'year2027') {
      if (!expo.startDate.startsWith('2027')) return false;
    } else if (state.timeframe === 'year2028') {
      if (!expo.startDate.startsWith('2028')) return false;
    } else if (state.timeframe === 'saved') {
      if (!state.savedIds.has(expo.id)) return false;
    }

    if (query) {
      const haystack = [
        expo.title,
        expo.englishTitle,
        expo.country,
        expo.city,
        expo.venue,
        expo.organizer,
        expo.summary,
        ...(expo.categories || []),
        ...(expo.tags || [])
      ].join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (state.sortBy === 'domestic-first') {
      if (a.region !== b.region) return a.region === '國內' ? -1 : 1;
      return a.startDate.localeCompare(b.startDate);
    }
    if (state.sortBy === 'verified-desc') {
      return (b.lastVerifiedAt || '').localeCompare(a.lastVerifiedAt || '');
    }
    return a.startDate.localeCompare(b.startDate);
  });

  return filtered;
}

function hasActiveFilters() {
  return (
    state.selectedCategories.size > 0 ||
    state.region !== 'ALL' ||
    state.country !== 'ALL' ||
    state.admission !== 'ALL' ||
    state.audience !== 'ALL' ||
    state.timeframe !== 'active' ||
    state.search.trim() !== '' ||
    state.includeEnded
  );
}

function syncUrlFromState() {
  try {
    const params = new URLSearchParams();
    if (state.selectedCategories.size > 0) params.set('cat', [...state.selectedCategories].join(','));
    if (state.region !== 'ALL') params.set('region', state.region);
    if (state.country !== 'ALL') params.set('country', state.country);
    if (state.admission !== 'ALL') params.set('admission', state.admission);
    if (state.audience !== 'ALL') params.set('audience', state.audience);
    if (state.timeframe !== 'active') params.set('time', state.timeframe);
    if (state.search.trim()) params.set('q', state.search.trim());
    const qs = params.toString();
    const newUrl = qs ? `${location.pathname}?${qs}` : location.pathname;
    history.replaceState(null, '', newUrl);
  } catch {
    // Ignore history API errors
  }
}

function loadStateFromUrl() {
  try {
    const params = new URLSearchParams(location.search);
    const cat = params.get('cat');
    if (cat) {
      cat.split(',').filter(Boolean).forEach((c) => state.selectedCategories.add(c));
    }
    if (params.get('region')) state.region = params.get('region');
    if (params.get('country')) state.country = params.get('country');
    if (params.get('admission')) state.admission = params.get('admission');
    if (params.get('audience')) state.audience = params.get('audience');
    if (params.get('time')) state.timeframe = params.get('time');
    if (params.get('q')) state.search = params.get('q');

    if (dom.searchInput && state.search) {
      dom.searchInput.value = state.search;
      dom.clearSearchBtn?.classList.remove('hidden');
    }
    if (dom.admissionSelect) dom.admissionSelect.value = state.admission;
    if (dom.audienceSelect) dom.audienceSelect.value = state.audience;
    if (dom.timeframeSelect) dom.timeframeSelect.value = state.timeframe;

    syncCategoryChipUI();
    document.querySelectorAll('.chip[data-region]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.region === state.region);
    });
  } catch {
    // Ignore
  }
}

function renderResults() {
  syncUrlFromState();
  const list = getFilteredExhibitions();
  dom.filteredCount.textContent = String(list.length);
  dom.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilters());

  if (list.length === 0) {
    dom.resultsContainer.innerHTML = '';
    dom.resultsContainer.className = '';
    dom.emptyState.classList.remove('hidden');
    return;
  }

  dom.emptyState.classList.add('hidden');

  if (state.viewMode === 'grid') {
    dom.resultsContainer.className = 'expo-grid';
    dom.resultsContainer.innerHTML = list.map((expo, idx) => renderCardHtml(expo, idx)).join('');
  } else if (state.viewMode === 'timeline') {
    dom.resultsContainer.className = 'expo-timeline';
    dom.resultsContainer.innerHTML = list.map(renderTimelineHtml).join('');
  } else {
    dom.resultsContainer.className = 'calendar-groups';
    dom.resultsContainer.innerHTML = renderCalendarHtml(list);
  }

  bindCardEvents(list);
}

function renderCardHtml(expo, index = 0) {
  const timing = getExpoTiming(expo);
  const isSaved = state.savedIds.has(expo.id);
  const primaryCat = expo.categories?.[0] || '智慧醫療';
  const regionClass = expo.region === '國內' ? 'region-domestic' : 'region-intl';
  const regionLabel = expo.region === '國內' ? `🇹🇼 國內 · ${expo.city}` : `🌐 國外 · ${expo.country}`;
  const sourceLabel = expo.sourceType === 'rss-discovered' ? 'RSS 自動探勘' : '官網自動追蹤';
  const isFree = (expo.admissionType || 'free') === 'free';
  const admissionBadge = isFree
    ? '<span class="admission-pill admission-free">🎟️ 免費參觀</span>'
    : '<span class="admission-pill admission-paid">💳 購票註冊</span>';

  const [y, m, d] = expo.startDate.split('-');

  return `
    <article class="expo-card accent-${escapeHtml(primaryCat)} ${timing.status === 'ended' ? 'is-ended' : ''}" style="--i:${Math.min(index, 12)}" data-id="${escapeHtml(expo.id)}">
      <div class="card-top">
        <div class="date-stub" aria-hidden="true">
          <span class="date-stub-ym">${escapeHtml(y)}.${escapeHtml(m)}</span>
          <strong class="date-stub-day">${escapeHtml(d)}</strong>
        </div>

        <div class="card-top-meta">
          <div class="badge-row">
            <span class="region-badge ${regionClass}">${escapeHtml(regionLabel)}</span>
            <span class="status-badge ${timing.badgeClass}">${escapeHtml(timing.label)}</span>
            ${admissionBadge}
          </div>
          <span style="font-size:0.78rem;color:var(--text-light)">${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</span>
        </div>

        <button class="fav-btn ${isSaved ? 'saved' : ''}" type="button" data-fav="${escapeHtml(expo.id)}" title="加入我的觀展行程" aria-label="加入我的觀展行程">
          ${isSaved ? '★' : '☆'}
        </button>
      </div>

      <div>
        <h2 class="card-title">${escapeHtml(expo.title)}</h2>
        ${expo.englishTitle && expo.englishTitle !== expo.title ? `<p class="card-en-title">${escapeHtml(expo.englishTitle)}</p>` : ''}
      </div>

      <div class="card-meta-list">
        <div class="card-meta-item">
          <span aria-hidden="true">📍</span>
          <span>${escapeHtml(expo.venue)}（${escapeHtml(expo.city)}）</span>
        </div>
      </div>

      <p class="card-summary">${escapeHtml(expo.summary)}</p>

      <div class="category-list">
        ${expo.categories.map((cat) => `<span class="cat-badge cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>`).join('')}
      </div>

      <div class="card-footer">
        <span>${escapeHtml(sourceLabel)}</span>
        <a class="card-link" href="${escapeHtml(expo.officialUrl)}" target="_blank" rel="noopener noreferrer" data-external="true">官網資訊 ↗</a>
      </div>
    </article>
  `;
}

function renderTimelineHtml(expo) {
  const timing = getExpoTiming(expo);
  const regionClass = expo.region === '國內' ? 'region-domestic' : 'region-intl';
  return `
    <article class="timeline-item ${timing.status === 'ended' ? 'is-ended' : ''}" data-id="${escapeHtml(expo.id)}">
      <div class="timeline-date">
        <strong class="mono-num">${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</strong>
        <span class="status-badge ${timing.badgeClass}" style="width:fit-content">${escapeHtml(timing.label)}</span>
      </div>
      <div>
        <div class="badge-row" style="margin-bottom:6px">
          <span class="region-badge ${regionClass}">${escapeHtml(expo.region)} · ${escapeHtml(expo.country)}</span>
          ${expo.categories.map((cat) => `<span class="cat-badge cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>`).join('')}
        </div>
        <h2 class="card-title">${escapeHtml(expo.title)}</h2>
        <div style="font-size:0.84rem;color:var(--text-muted);margin-top:4px">
          📍 ${escapeHtml(expo.venue)} · 主辦：${escapeHtml(expo.organizer)}
        </div>
      </div>
      <a class="secondary-btn" href="${escapeHtml(expo.officialUrl)}" target="_blank" rel="noopener noreferrer" data-external="true">官網 ↗</a>
    </article>
  `;
}

function renderCalendarHtml(list) {
  const groups = new Map();
  for (const expo of list) {
    const ym = expo.startDate.slice(0, 7);
    if (!groups.has(ym)) groups.set(ym, []);
    groups.get(ym).push(expo);
  }

  return [...groups.entries()].map(([ym, items]) => {
    const [year, month] = ym.split('-');
    return `
      <section class="month-block">
        <div class="month-header">
          <span>${escapeHtml(year)} 年 ${Number(month)} 月</span>
          <span style="font-size:0.84rem;color:var(--text-light)">${items.length} 場展覽</span>
        </div>
        <div class="month-list">
          ${items.map((expo) => {
            const timing = getExpoTiming(expo);
            return `
              <div class="month-cell" data-id="${escapeHtml(expo.id)}">
                <div class="badge-row">
                  <span class="region-badge ${expo.region === '國內' ? 'region-domestic' : 'region-intl'}">${escapeHtml(expo.region)} · ${escapeHtml(expo.country)}</span>
                  <span class="status-badge ${timing.badgeClass}">${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</span>
                </div>
                <strong style="font-size:0.96rem">${escapeHtml(expo.title)}</strong>
                <span style="font-size:0.82rem;color:var(--text-muted)">📍 ${escapeHtml(expo.venue)}</span>
                <div class="category-list">
                  ${expo.categories.map((cat) => `<span class="cat-badge cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>`).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }).join('');
}

function bindCardEvents(list) {
  const byId = new Map(list.map((e) => [e.id, e]));

  dom.resultsContainer.querySelectorAll('[data-fav]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-fav');
      if (state.savedIds.has(id)) {
        state.savedIds.delete(id);
      } else {
        state.savedIds.add(id);
      }
      persistSavedIds();
      renderResults();
    });
  });

  dom.resultsContainer.querySelectorAll('[data-external="true"]').forEach((link) => {
    link.addEventListener('click', (e) => e.stopPropagation());
  });

  dom.resultsContainer.querySelectorAll('[data-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const expo = byId.get(el.getAttribute('data-id'));
      if (expo) openDetailModal(expo);
    });
  });
}

function buildGoogleCalendarUrl(expo) {
  const start = expo.startDate.replace(/-/g, '');
  const endObj = new Date(`${expo.endDate}T00:00:00`);
  endObj.setDate(endObj.getDate() + 1);
  const end = endObj.toISOString().slice(0, 10).replace(/-/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: expo.title,
    dates: `${start}/${end}`,
    location: `${expo.venue}, ${expo.city}, ${expo.country}`,
    details: `${expo.summary}\n\n官方網站：${expo.officialUrl}`
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function buildIcsEvents(expos) {
  const events = expos.map((expo) => {
    const start = expo.startDate.replace(/-/g, '');
    const endObj = new Date(`${expo.endDate}T00:00:00`);
    endObj.setDate(endObj.getDate() + 1);
    const end = endObj.toISOString().slice(0, 10).replace(/-/g, '');
    return [
      'BEGIN:VEVENT',
      `UID:${expo.id}@medcare-expo-hub`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${expo.title}`,
      `LOCATION:${expo.venue} (${expo.city}, ${expo.country})`,
      `DESCRIPTION:${expo.summary} 官方網站: ${expo.officialUrl}`,
      `URL:${expo.officialUrl}`,
      'END:VEVENT'
    ].join('\r\n');
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MedCare Expo Hub//ZH-TW',
    ...events,
    'END:VCALENDAR'
  ].join('\r\n');
}

function downloadIcsBlob(icsText, filename) {
  const blob = new Blob([icsText], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function openDetailModal(expo) {
  const timing = getExpoTiming(expo);
  const isSaved = state.savedIds.has(expo.id);

  dom.modalBody.innerHTML = `
    <div class="badge-row">
      <span class="region-badge ${expo.region === '國內' ? 'region-domestic' : 'region-intl'}">${escapeHtml(expo.region)} · ${escapeHtml(expo.country)}</span>
      <span class="status-badge ${timing.badgeClass}">${escapeHtml(timing.label)}</span>
    </div>

    <h2 id="modalTitle" class="modal-title">${escapeHtml(expo.title)}</h2>
    ${expo.englishTitle && expo.englishTitle !== expo.title ? `<p class="modal-subtitle">${escapeHtml(expo.englishTitle)}</p>` : ''}

    <div class="category-list" style="margin-bottom:14px">
      ${expo.categories.map((cat) => `<span class="cat-badge cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>`).join('')}
      ${(expo.tags || []).map((t) => `<span class="chip" style="padding:2px 9px;font-size:0.74rem;cursor:default">#${escapeHtml(t)}</span>`).join('')}
    </div>

    <p style="margin:0 0 12px;color:var(--text-muted)">${escapeHtml(expo.summary)}</p>

    <div class="modal-info-grid">
      <div class="modal-info-item">
        <small>展覽日期</small>
        <strong>${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</strong>
      </div>
      <div class="modal-info-item">
        <small>舉辦城市與場館</small>
        <strong>${escapeHtml(expo.city)} · ${escapeHtml(expo.venue)}</strong>
      </div>
      <div class="modal-info-item">
        <small>主辦單位</small>
        <strong>${escapeHtml(expo.organizer || '官方主辦單位')}</strong>
      </div>
      <div class="modal-info-item">
        <small>入場方式</small>
        <strong>${escapeHtml(expo.admission || '詳見官方網站')}</strong>
      </div>
      <div class="modal-info-item">
        <small>適合參觀對象</small>
        <strong>${escapeHtml((expo.audience || ['醫護與臨床專業']).join('・'))}</strong>
      </div>
      <div class="modal-info-item">
        <small>上次自動驗證時間</small>
        <strong>${escapeHtml(formatTaipeiTime(expo.lastVerifiedAt))}</strong>
      </div>
      <div class="modal-info-item" style="grid-column: 1 / -1">
        <small>🚇 交通指引</small>
        <strong>${escapeHtml(expo.transit || '請參閱官方網站交通資訊')}</strong>
      </div>
    </div>

    ${expo.latestAnnouncement ? `
      <div class="announcement-box">
        <strong>📢 自動探勘最新展會公告（${escapeHtml(expo.latestAnnouncement.date)}）：</strong>
        <div style="margin-top:4px">
          <a href="${escapeHtml(expo.latestAnnouncement.url)}" target="_blank" rel="noopener noreferrer">
            ${escapeHtml(expo.latestAnnouncement.title)} ↗
          </a>
        </div>
      </div>
    ` : ''}

    <div class="modal-actions">
      <a class="primary-btn" href="${escapeHtml(expo.officialUrl)}" target="_blank" rel="noopener noreferrer">前往展覽官網 ↗</a>
      <a class="secondary-btn" href="${escapeHtml(buildGoogleCalendarUrl(expo))}" target="_blank" rel="noopener noreferrer">加入 Google 行事曆</a>
      <button id="downloadIcsBtn" class="secondary-btn" type="button">下載 .ics 行事曆</button>
      <button id="modalFavBtn" class="secondary-btn" type="button">${isSaved ? '★ 已在行程清單' : '☆ 加入觀展行程'}</button>
    </div>
  `;

  document.getElementById('downloadIcsBtn').addEventListener('click', () => {
    downloadIcsBlob(buildIcsEvents([expo]), `${expo.id}.ics`);
  });
  document.getElementById('modalFavBtn').addEventListener('click', () => {
    if (state.savedIds.has(expo.id)) {
      state.savedIds.delete(expo.id);
    } else {
      state.savedIds.add(expo.id);
    }
    persistSavedIds();
    openDetailModal(expo);
    renderResults();
  });

  dom.detailModal.classList.remove('hidden');
}

function renderPlannerDrawer() {
  const saved = state.exhibitions
    .filter((e) => state.savedIds.has(e.id))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  if (saved.length === 0) {
    dom.plannerList.innerHTML = '<p style="color:var(--text-light);text-align:center;padding:32px 0">目前尚未收藏任何展覽。<br>點擊展覽卡片上的「☆」即可加入！</p>';
  } else {
    dom.plannerList.innerHTML = saved.map((expo) => `
      <div class="planner-item">
        <div>
          <div class="mono-num" style="font-size:0.78rem;color:var(--accent);font-weight:700">${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</div>
          <strong style="font-size:0.94rem">${escapeHtml(expo.title)}</strong>
          <div style="font-size:0.78rem;color:var(--text-muted)">📍 ${escapeHtml(expo.country)} · ${escapeHtml(expo.venue)}</div>
        </div>
        <button class="ghost-xs-btn" type="button" data-remove-saved="${escapeHtml(expo.id)}">移除</button>
      </div>
    `).join('');

    dom.plannerList.querySelectorAll('[data-remove-saved]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.savedIds.delete(btn.getAttribute('data-remove-saved'));
        persistSavedIds();
        renderPlannerDrawer();
        renderResults();
      });
    });
  }

  dom.exportAllIcsBtn.disabled = saved.length === 0;
  dom.printPlannerBtn.disabled = saved.length === 0;
}

function renderAnalyticsModal() {
  const active = state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended');
  const expos2027 = active.filter((e) => e.startDate.startsWith('2027'));

  // 統計 2027 各月份國內外展覽數
  const monthStats = Array.from({ length: 12 }, (_, idx) => {
    const mStr = String(idx + 1).padStart(2, '0');
    const items = expos2027.filter((e) => e.startDate.slice(5, 7) === mStr);
    const domestic = items.filter((e) => e.region === '國內').length;
    const intl = items.filter((e) => e.region === '國外').length;
    return { month: idx + 1, domestic, intl, total: domestic + intl, items };
  });

  const maxMonth = Math.max(1, ...monthStats.map((m) => m.total));
  const peakMonths = monthStats.filter((m) => m.total === maxMonth && m.total > 0).map((m) => `${m.month}月`);
  const freeCount = active.filter((e) => (e.admissionType || 'free') === 'free').length;
  const freePct = active.length ? Math.round((freeCount / active.length) * 100) : 0;
  const domesticCount = active.filter((e) => e.region === '國內').length;

  if (dom.analyticsSummaryStrip) {
    dom.analyticsSummaryStrip.innerHTML = `
      <div class="analytics-kpi">
        <small>2027 展覽最密集月份</small>
        <strong>${peakMonths.length ? peakMonths.join('、') : '—'}（各 ${maxMonth} 場）</strong>
      </div>
      <div class="analytics-kpi">
        <small>免費參觀／登錄比例</small>
        <strong>${freePct}%（${freeCount} / ${active.length} 場）</strong>
      </div>
      <div class="analytics-kpi">
        <small>國內 vs. 國外佔比</small>
        <strong>國內 ${domesticCount} 場 · 國外 ${active.length - domesticCount} 場</strong>
      </div>
    `;
  }

  if (dom.monthlyChartWrap) {
    dom.monthlyChartWrap.innerHTML = monthStats.map((m) => {
      const domH = m.domestic ? Math.max(8, Math.round((m.domestic / maxMonth) * 104)) : 0;
      const intlH = m.intl ? Math.max(8, Math.round((m.intl / maxMonth) * 104)) : 0;
      const tip = m.items.map((x) => x.title).join('、') || '本月暫無收錄展會';
      return `
        <div class="month-bar-col" title="${escapeHtml(`${m.month}月：${tip}`)}">
          <span class="month-bar-count">${m.total || ''}</span>
          <div class="month-bar-stack">
            ${domH ? `<div class="bar-seg-domestic" style="height:${domH}px"></div>` : ''}
            ${intlH ? `<div class="bar-seg-intl" style="height:${intlH}px"></div>` : ''}
          </div>
          <span class="month-bar-label">${m.month}月</span>
        </div>
      `;
    }).join('');
  }

  if (dom.domainCompareChartWrap) {
    const cats = ['輔具', '長照', '遠距醫療', '智慧醫療'];
    const rows = cats.map((cat) => {
      const list = active.filter((e) => e.categories.includes(cat));
      const domCount = list.filter((e) => e.region === '國內').length;
      const intlCount = list.filter((e) => e.region === '國外').length;
      return { cat, domCount, intlCount };
    });
    const maxVal = Math.max(1, ...rows.flatMap((r) => [r.domCount, r.intlCount]));

    dom.domainCompareChartWrap.innerHTML = rows.map((r) => `
      <div class="compare-row" data-analytics-cat="${escapeHtml(r.cat)}">
        <div class="compare-row-top">
          <span>${escapeHtml(r.cat)}</span>
          <span style="color:var(--text-light);font-size:0.76rem">共 ${r.domCount + r.intlCount} 場次觸及</span>
        </div>
        <div class="compare-bars">
          <div class="compare-bar-line">
            <span>國內</span>
            <div class="compare-track"><div class="compare-fill-domestic" style="width:${Math.round((r.domCount / maxVal) * 100)}%"></div></div>
            <strong class="mono-num">${r.domCount}</strong>
          </div>
          <div class="compare-bar-line">
            <span>國外</span>
            <div class="compare-track"><div class="compare-fill-intl" style="width:${Math.round((r.intlCount / maxVal) * 100)}%"></div></div>
            <strong class="mono-num">${r.intlCount}</strong>
          </div>
        </div>
      </div>
    `).join('');

    dom.domainCompareChartWrap.querySelectorAll('[data-analytics-cat]').forEach((row) => {
      row.addEventListener('click', () => {
        const cat = row.getAttribute('data-analytics-cat');
        state.selectedCategories.clear();
        state.selectedCategories.add(cat);
        syncCategoryChipUI();
        renderResults();
        dom.analyticsModal.classList.add('hidden');
        document.querySelector('.filter-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }
}

const wizardState = {
  step: 1,
  audience: '一般民眾與家屬',
  region: '國內',
  categories: new Set(['輔具', '長照']),
  preferFree: true
};

function computeWizardRecommendations() {
  const active = state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended');
  const pickedCats = wizardState.categories.size > 0
    ? [...wizardState.categories]
    : ['輔具', '長照', '遠距醫療', '智慧醫療'];

  const scored = active.map((expo) => {
    let score = 0;
    const reasons = [];

    const matchedCats = expo.categories.filter((c) => pickedCats.includes(c));
    if (matchedCats.length > 0) {
      score += 36 + Math.min(12, matchedCats.length * 6);
      reasons.push(`涵蓋「${matchedCats.join('・')}」`);
    }

    if (wizardState.region === 'ALL') {
      score += 20;
      reasons.push(expo.region === '國內' ? '台灣交通便利' : `國際指標展 (${expo.country})`);
    } else if (expo.region === wizardState.region) {
      score += 25;
      reasons.push(expo.region === '國內' ? '符合台灣國內看展需求' : `精選國際大型展 (${expo.country})`);
    }

    if ((expo.audience || []).includes(wizardState.audience)) {
      score += 20;
      reasons.push(`適合「${wizardState.audience}」`);
    }

    if (wizardState.preferFree && (expo.admissionType || 'free') === 'free') {
      score += 10;
      reasons.push('免費參觀／登錄入場');
    } else if (!wizardState.preferFree) {
      score += 6;
    }

    const timing = getExpoTiming(expo);
    if (timing.daysToStart <= 180) score += 5;

    const matchPct = Math.min(99, Math.max(60, score));
    return { expo, matchPct, reasons };
  });

  scored.sort((a, b) => b.matchPct - a.matchPct || a.expo.startDate.localeCompare(b.expo.startDate));
  return scored.slice(0, 3);
}

function renderWizard() {
  if (!dom.wizardBody) return;
  const pct = wizardState.step === 1 ? 33 : wizardState.step === 2 ? 66 : wizardState.step === 3 ? 90 : 100;
  if (dom.wizardProgressBar) dom.wizardProgressBar.style.width = `${pct}%`;
  if (dom.wizardStepLabel) {
    dom.wizardStepLabel.textContent = wizardState.step <= 3 ? `步驟 ${wizardState.step} / 3` : '配對完成 ✨';
  }

  if (wizardState.step === 1) {
    const options = [
      { value: '一般民眾與家屬', title: '🏡 一般民眾與家屬', desc: '想幫家人找實用輔具、無障礙或長照資源' },
      { value: '長照與照護機構', title: '🩺 長照與照護機構人員', desc: '關注社區照護、機構管理、銀髮照護設備' },
      { value: '醫護與臨床專業', title: '👨‍⚕️ 醫護與臨床專業', desc: '關注遠距診療、智慧醫院與臨床輔助系統' },
      { value: '產業與科技 B2B', title: '💡 醫療科技與產業研發', desc: '尋找新創趨勢、醫材供應鏈或國際合作' }
    ];
    dom.wizardBody.innerHTML = `
      <h3 class="wizard-q-title">Q1. 請問你的觀展身分最接近哪一種？</h3>
      <div class="wizard-options-grid">
        ${options.map((o) => `
          <button type="button" class="wizard-option-card ${wizardState.audience === o.value ? 'is-picked' : ''}" data-wiz-aud="${escapeHtml(o.value)}">
            <strong>${escapeHtml(o.title)}</strong>
            <small>${escapeHtml(o.desc)}</small>
          </button>
        `).join('')}
      </div>
      <div class="wizard-nav">
        <span></span>
        <button type="button" class="primary-btn" id="wizNext1">下一題 →</button>
      </div>
    `;
    dom.wizardBody.querySelectorAll('[data-wiz-aud]').forEach((btn) => {
      btn.addEventListener('click', () => {
        wizardState.audience = btn.getAttribute('data-wiz-aud');
        renderWizard();
      });
    });
    document.getElementById('wizNext1').addEventListener('click', () => {
      wizardState.step = 2;
      renderWizard();
    });
    return;
  }

  if (wizardState.step === 2) {
    const regions = [
      { value: '國內', title: '🇹🇼 台灣國內展覽為主', desc: '優先推薦台北南港／世貿等台灣本地展會' },
      { value: '國外', title: '🌐 想看國外國際大展', desc: '聚焦日本、德國、美國、東南亞、杜拜等指標展' },
      { value: 'ALL', title: '✨ 國內外都可以', desc: '不限地區，幫我挑最符合主題的 Top 3 展會' }
    ];
    dom.wizardBody.innerHTML = `
      <h3 class="wizard-q-title">Q2. 這次比較傾向去哪裡看展？</h3>
      <div class="wizard-options-grid">
        ${regions.map((r) => `
          <button type="button" class="wizard-option-card ${wizardState.region === r.value ? 'is-picked' : ''}" data-wiz-reg="${escapeHtml(r.value)}">
            <strong>${escapeHtml(r.title)}</strong>
            <small>${escapeHtml(r.desc)}</small>
          </button>
        `).join('')}
      </div>
      <div class="wizard-nav">
        <button type="button" class="secondary-btn" id="wizPrev2">← 上一題</button>
        <button type="button" class="primary-btn" id="wizNext2">下一題 →</button>
      </div>
    `;
    dom.wizardBody.querySelectorAll('[data-wiz-reg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        wizardState.region = btn.getAttribute('data-wiz-reg');
        renderWizard();
      });
    });
    document.getElementById('wizPrev2').addEventListener('click', () => {
      wizardState.step = 1;
      renderWizard();
    });
    document.getElementById('wizNext2').addEventListener('click', () => {
      wizardState.step = 3;
      renderWizard();
    });
    return;
  }

  if (wizardState.step === 3) {
    const cats = [
      { value: '輔具', title: '🦾 輔具科技', desc: '輪椅、復健輔具、無障礙與生活輔助' },
      { value: '長照', title: '🏡 長期照護', desc: '居家照護、長照 3.0、銀髮與介護設備' },
      { value: '遠距醫療', title: '📡 遠距醫療', desc: '遠距監測 (RPM)、虛擬照護、居家醫療' },
      { value: '智慧醫療', title: '🤖 智慧醫療', desc: 'AI 輔助診斷、智慧醫院與數位健康' }
    ];
    dom.wizardBody.innerHTML = `
      <h3 class="wizard-q-title">Q3. 最想逛哪些主題領域？（可複選）</h3>
      <div class="wizard-options-grid">
        ${cats.map((c) => `
          <button type="button" class="wizard-option-card ${wizardState.categories.has(c.value) ? 'is-picked' : ''}" data-wiz-cat="${escapeHtml(c.value)}">
            <strong>${escapeHtml(c.title)}</strong>
            <small>${escapeHtml(c.desc)}</small>
          </button>
        `).join('')}
      </div>
      <label class="toggle-ended" style="margin-top:14px">
        <input type="checkbox" id="wizPreferFree" ${wizardState.preferFree ? 'checked' : ''} />
        <span>🎟️ 優先推薦免費參觀／線上登錄即可入場的展覽</span>
      </label>
      <div class="wizard-nav">
        <button type="button" class="secondary-btn" id="wizPrev3">← 上一題</button>
        <button type="button" class="primary-btn" id="wizFinish">✨ 產生專屬推薦結果</button>
      </div>
    `;
    dom.wizardBody.querySelectorAll('[data-wiz-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-wiz-cat');
        if (wizardState.categories.has(val)) {
          wizardState.categories.delete(val);
        } else {
          wizardState.categories.add(val);
        }
        renderWizard();
      });
    });
    document.getElementById('wizPreferFree').addEventListener('change', (e) => {
      wizardState.preferFree = e.target.checked;
    });
    document.getElementById('wizPrev3').addEventListener('click', () => {
      wizardState.step = 2;
      renderWizard();
    });
    document.getElementById('wizFinish').addEventListener('click', () => {
      wizardState.step = 4;
      renderWizard();
    });
    return;
  }

  // Step 4: 顯示 Top 3 推薦結果
  const recs = computeWizardRecommendations();
  dom.wizardBody.innerHTML = `
    <div class="wizard-rec-list">
      ${recs.map(({ expo, matchPct, reasons }, idx) => {
        const isSaved = state.savedIds.has(expo.id);
        return `
          <article class="wizard-rec-card">
            <div class="wizard-rec-top">
              <div class="badge-row">
                <span class="match-badge">TOP ${idx + 1} · 符合度 ${matchPct}%</span>
                <span class="region-badge ${expo.region === '國內' ? 'region-domestic' : 'region-intl'}">${escapeHtml(expo.region)} · ${escapeHtml(expo.country)}</span>
              </div>
              <span class="mono-num" style="font-size:0.82rem;color:var(--primary-dark);font-weight:700">${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</span>
            </div>
            <strong style="font-size:1.05rem">${escapeHtml(expo.title)}</strong>
            <div style="font-size:0.82rem;color:var(--text-muted)">📍 ${escapeHtml(expo.venue)} · ${escapeHtml(expo.admission || '')}</div>
            <div class="wizard-reasons">
              ${reasons.map((r) => `<span class="reason-pill">✓ ${escapeHtml(r)}</span>`).join('')}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
              <button type="button" class="secondary-btn" data-wiz-detail="${escapeHtml(expo.id)}">查看完整資訊</button>
              <button type="button" class="secondary-btn" data-wiz-save="${escapeHtml(expo.id)}">${isSaved ? '★ 已在行程清單' : '☆ 加入行程'}</button>
            </div>
          </article>
        `;
      }).join('')}
    </div>
    <div class="wizard-nav">
      <button type="button" class="secondary-btn" id="wizRestart">↺ 重新測驗</button>
      <button type="button" class="primary-btn" id="wizSaveAll">⭐ 一鍵將這 3 場全部加入我的行程</button>
    </div>
  `;

  dom.wizardBody.querySelectorAll('[data-wiz-detail]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const expo = state.exhibitions.find((e) => e.id === btn.getAttribute('data-wiz-detail'));
      if (expo) {
        dom.wizardModal.classList.add('hidden');
        openDetailModal(expo);
      }
    });
  });

  dom.wizardBody.querySelectorAll('[data-wiz-save]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-wiz-save');
      if (state.savedIds.has(id)) state.savedIds.delete(id);
      else state.savedIds.add(id);
      persistSavedIds();
      renderResults();
      renderWizard();
    });
  });

  document.getElementById('wizRestart').addEventListener('click', () => {
    wizardState.step = 1;
    renderWizard();
  });

  document.getElementById('wizSaveAll').addEventListener('click', () => {
    recs.forEach(({ expo }) => state.savedIds.add(expo.id));
    persistSavedIds();
    renderResults();
    renderWizard();
  });
}

function renderSyncModal() {
  const runs = state.syncLog?.runs || [];
  dom.syncLogList.innerHTML = runs.length === 0
    ? '<p style="color:var(--text-light)">尚無執行紀錄。</p>'
    : runs.slice(0, 8).map((run) => `
      <div class="sync-log-item">
        <div class="sync-log-top">
          <span>✅ ${escapeHtml(formatTaipeiTime(run.runAt))}</span>
          <span style="color:var(--primary-dark)">檢查 ${run.officialChecked || 0} 官網 · 新增 ${run.newlyDiscovered || 0} 展會</span>
        </div>
        <div style="color:var(--text-muted)">${escapeHtml(run.note || '')}</div>
      </div>
    `).join('');

  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  dom.localSyncBar.classList.toggle('hidden', !isLocal);
}

function syncCategoryChipUI() {
  document.querySelectorAll('.chip[data-category]').forEach((b) => {
    const c = b.dataset.category;
    const isActive = c === 'ALL'
      ? state.selectedCategories.size === 0
      : state.selectedCategories.has(c);
    b.classList.toggle('active', isActive);
  });
}

function resetAllFilters() {
  state.selectedCategories.clear();
  state.region = 'ALL';
  state.country = 'ALL';
  state.admission = 'ALL';
  state.audience = 'ALL';
  state.timeframe = 'active';
  state.search = '';
  state.includeEnded = false;

  dom.searchInput.value = '';
  dom.clearSearchBtn.classList.add('hidden');
  dom.countrySelect.value = 'ALL';
  if (dom.admissionSelect) dom.admissionSelect.value = 'ALL';
  if (dom.audienceSelect) dom.audienceSelect.value = 'ALL';
  dom.timeframeSelect.value = 'active';
  dom.includeEndedToggle.checked = false;

  syncCategoryChipUI();
  document.querySelectorAll('.chip[data-region]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.region === 'ALL');
  });

  renderWorldRadarMap(state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended'));
  renderResults();
}

function setupEventListeners() {
  dom.themeToggleBtn.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

  dom.openPlannerBtn.addEventListener('click', () => {
    renderPlannerDrawer();
    dom.plannerDrawerBackdrop.classList.remove('hidden');
  });
  dom.closePlannerBtn.addEventListener('click', () => dom.plannerDrawerBackdrop.classList.add('hidden'));
  dom.plannerDrawerBackdrop.addEventListener('click', (e) => {
    if (e.target === dom.plannerDrawerBackdrop) dom.plannerDrawerBackdrop.classList.add('hidden');
  });

  dom.exportAllIcsBtn.addEventListener('click', () => {
    const saved = state.exhibitions.filter((e) => state.savedIds.has(e.id));
    if (saved.length > 0) downloadIcsBlob(buildIcsEvents(saved), 'my-medcare-expos.ics');
  });
  dom.printPlannerBtn.addEventListener('click', () => window.print());

  dom.mapResetBtn.addEventListener('click', () => {
    state.country = 'ALL';
    dom.countrySelect.value = 'ALL';
    renderWorldRadarMap(state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended'));
    renderResults();
  });

  document.querySelectorAll('[data-map-focus]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mapFocus = btn.getAttribute('data-map-focus');
      document.querySelectorAll('[data-map-focus]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-map-focus') === state.mapFocus);
      });
      renderWorldRadarMap(state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended'));
    });
  });

  document.querySelectorAll('[data-quick-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.getAttribute('data-quick-cat');
      state.selectedCategories.clear();
      state.selectedCategories.add(cat);
      syncCategoryChipUI();
      renderResults();
      document.querySelector('.filter-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  dom.searchInput.addEventListener('input', (e) => {
    state.search = e.target.value;
    dom.clearSearchBtn.classList.toggle('hidden', !state.search);
    renderResults();
  });

  dom.clearSearchBtn.addEventListener('click', () => {
    state.search = '';
    dom.searchInput.value = '';
    dom.clearSearchBtn.classList.add('hidden');
    renderResults();
  });

  dom.countrySelect.addEventListener('change', (e) => {
    state.country = e.target.value;
    renderWorldRadarMap(state.exhibitions.filter((ex) => getExpoTiming(ex).status !== 'ended'));
    renderResults();
  });

  if (dom.admissionSelect) {
    dom.admissionSelect.addEventListener('change', (e) => {
      state.admission = e.target.value;
      renderResults();
    });
  }

  if (dom.audienceSelect) {
    dom.audienceSelect.addEventListener('change', (e) => {
      state.audience = e.target.value;
      renderResults();
    });
  }

  dom.timeframeSelect.addEventListener('change', (e) => {
    state.timeframe = e.target.value;
    renderResults();
  });

  dom.sortSelect.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderResults();
  });

  dom.includeEndedToggle.addEventListener('change', (e) => {
    state.includeEnded = e.target.checked;
    renderResults();
  });

  document.querySelectorAll('.chip[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.category;
      if (cat === 'ALL') {
        state.selectedCategories.clear();
      } else if (state.selectedCategories.has(cat)) {
        state.selectedCategories.delete(cat);
      } else {
        state.selectedCategories.add(cat);
      }
      syncCategoryChipUI();
      renderResults();
    });
  });

  document.querySelectorAll('.chip[data-region]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.region = btn.dataset.region;
      document.querySelectorAll('.chip[data-region]').forEach((b) => {
        b.classList.toggle('active', b.dataset.region === state.region);
      });
      renderResults();
    });
  });

  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.viewMode = btn.dataset.view;
      document.querySelectorAll('.view-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.view === state.viewMode);
      });
      renderResults();
    });
  });

  dom.resetFiltersBtn.addEventListener('click', resetAllFilters);
  dom.emptyResetBtn.addEventListener('click', resetAllFilters);

  dom.closeDetailModal.addEventListener('click', () => dom.detailModal.classList.add('hidden'));
  dom.detailModal.addEventListener('click', (e) => {
    if (e.target === dom.detailModal) dom.detailModal.classList.add('hidden');
  });

  dom.openSyncModalBtn.addEventListener('click', () => {
    renderSyncModal();
    dom.syncModal.classList.remove('hidden');
  });
  dom.closeSyncModal.addEventListener('click', () => dom.syncModal.classList.add('hidden'));
  dom.syncModal.addEventListener('click', (e) => {
    if (e.target === dom.syncModal) dom.syncModal.classList.add('hidden');
  });

  if (dom.openAnalyticsBtn && dom.analyticsModal && dom.closeAnalyticsModal) {
    dom.openAnalyticsBtn.addEventListener('click', () => {
      renderAnalyticsModal();
      dom.analyticsModal.classList.remove('hidden');
    });
    dom.closeAnalyticsModal.addEventListener('click', () => dom.analyticsModal.classList.add('hidden'));
    dom.analyticsModal.addEventListener('click', (e) => {
      if (e.target === dom.analyticsModal) dom.analyticsModal.classList.add('hidden');
    });
  }

  if (dom.openWizardBtn && dom.wizardModal && dom.closeWizardModal) {
    dom.openWizardBtn.addEventListener('click', () => {
      wizardState.step = 1;
      renderWizard();
      dom.wizardModal.classList.remove('hidden');
    });
    dom.closeWizardModal.addEventListener('click', () => dom.wizardModal.classList.add('hidden'));
    dom.wizardModal.addEventListener('click', (e) => {
      if (e.target === dom.wizardModal) dom.wizardModal.classList.add('hidden');
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dom.detailModal.classList.add('hidden');
      dom.syncModal.classList.add('hidden');
      dom.analyticsModal?.classList.add('hidden');
      dom.wizardModal?.classList.add('hidden');
      dom.plannerDrawerBackdrop.classList.add('hidden');
    }
  });

  dom.triggerLocalSyncBtn.addEventListener('click', async () => {
    dom.triggerLocalSyncBtn.disabled = true;
    dom.triggerLocalSyncBtn.textContent = '同步中...';
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const data = await res.json();
      if (data.ok) {
        await loadData();
        renderSyncModal();
      } else {
        alert('同步失敗：' + (data.error || '未知錯誤'));
      }
    } catch (err) {
      alert('無法連線本機同步端點：' + err.message);
    } finally {
      dom.triggerLocalSyncBtn.disabled = false;
      dom.triggerLocalSyncBtn.textContent = '立即執行自動同步';
    }
  });

  // 捲動離開頁面頂部時，右下角顯示「回到最上方」小圓形按鈕
  const toggleBackToTop = () => {
    if (!dom.backToTopBtn) return;
    dom.backToTopBtn.classList.toggle('is-visible', window.scrollY > 200);
  };
  window.addEventListener('scroll', toggleBackToTop, { passive: true });
  toggleBackToTop();

  if (dom.backToTopBtn) {
    dom.backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // 開場 0% -> 100% 載入進度，到達 100% 時粒子與畫面往螢幕外散開
  runIntroSplashAnimation();
}

function runIntroSplashAnimation() {
  if (!dom.introSplash) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    dom.introSplash.remove();
    return;
  }

  // 生成 24 顆淺藍到淺粉散開粒子
  if (dom.splashParticles) {
    const colors = ['#60a5fa', '#93c5fd', '#bae6fd', '#f472b6', '#f9a8d4', '#c4b5fd'];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 24; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'splash-particle';
      const angle = (Math.PI * 2 * i) / 24 + (Math.random() * 0.25 - 0.12);
      const dist = 55 + Math.random() * 35; // vw/vh 向螢幕外放射
      const size = 10 + Math.random() * 16;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--tx', `${Math.cos(angle) * dist}vw`);
      dot.style.setProperty('--ty', `${Math.sin(angle) * dist}vh`);
      frag.appendChild(dot);
    }
    dom.splashParticles.appendChild(frag);
  }

  const duration = 620;
  const start = performance.now();
  let dismissed = false;

  const dismissSplash = () => {
    if (dismissed) return;
    dismissed = true;
    if (dom.splashPercent) dom.splashPercent.textContent = '100%';
    if (dom.splashBarFill) dom.splashBarFill.style.width = '100%';
    dom.introSplash?.classList.add('is-scattering');
    setTimeout(() => dom.introSplash?.remove(), 380);
  };

  dom.introSplash.addEventListener('click', dismissSplash, { once: true });

  const tick = (now) => {
    if (dismissed) return;
    const raw = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - raw, 2.2);
    const pct = Math.round(eased * 100);

    if (dom.splashPercent) dom.splashPercent.textContent = `${pct}%`;
    if (dom.splashBarFill) dom.splashBarFill.style.width = `${pct}%`;

    if (raw < 1) {
      requestAnimationFrame(tick);
    } else {
      setTimeout(dismissSplash, 45);
    }
  };

  requestAnimationFrame(tick);
}

async function loadData() {
  const expoRes = await fetch('data/exhibitions.json', { cache: 'no-cache' });

  if (!expoRes.ok) throw new Error('無法載入展覽資料');
  const expoJson = await expoRes.json();
  state.exhibitions = Array.isArray(expoJson.exhibitions) ? expoJson.exhibitions : [];

  dom.lastUpdatedBadge.textContent = `上次更新：${formatTaipeiTime(expoJson.meta?.lastUpdated)}`;
  populateCountries();
  updateOverviewStats();
  renderResults();

  // 背景載入同步紀錄，不阻塞首屏顯示
  fetch('data/sync-log.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .then((log) => {
      if (log) state.syncLog = log;
    })
    .catch(() => {});
}

initTheme();
loadStateFromUrl();
setupEventListeners();
loadData().catch((err) => {
  dom.resultsContainer.innerHTML = `<div class="empty-state"><h3>資料載入發生問題</h3><p>${escapeHtml(err.message)}</p></div>`;
});
