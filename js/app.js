/**
 * MedCare Expo Hub 前端互動應用程式
 * 支援：四大領域複選篩選、國內外地區與國家篩選、關鍵字即時搜尋、
 * 檔期計算、卡片/時間軸/月份行事曆檢視、Google/ICS 行事曆匯出、自動同步紀錄查看
 */

const SAVED_STORAGE_KEY = 'medcare_expo_saved_ids_v1';

const state = {
  exhibitions: [],
  syncLog: null,
  selectedCategories: new Set(), // 空集合代表「全部領域」
  region: 'ALL',
  country: 'ALL',
  timeframe: 'active',
  sortBy: 'date-asc',
  search: '',
  includeEnded: false,
  viewMode: 'grid',
  savedIds: new Set(loadSavedIds())
};

const dom = {
  statTotal: document.getElementById('statTotal'),
  statTotalSub: document.getElementById('statTotalSub'),
  statDomestic: document.getElementById('statDomestic'),
  statInternational: document.getElementById('statInternational'),
  statNextTitle: document.getElementById('statNextTitle'),
  statNextMeta: document.getElementById('statNextMeta'),
  nextExpoCard: document.getElementById('nextExpoCard'),
  lastUpdatedBadge: document.getElementById('lastUpdatedBadge'),

  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  countrySelect: document.getElementById('countrySelect'),
  timeframeSelect: document.getElementById('timeframeSelect'),
  sortSelect: document.getElementById('sortSelect'),
  includeEndedToggle: document.getElementById('includeEndedToggle'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),
  emptyResetBtn: document.getElementById('emptyResetBtn'),

  filteredCount: document.getElementById('filteredCount'),
  resultsContainer: document.getElementById('resultsContainer'),
  emptyState: document.getElementById('emptyState'),

  detailModal: document.getElementById('detailModal'),
  modalBody: document.getElementById('modalBody'),
  closeDetailModal: document.getElementById('closeDetailModal'),

  syncModal: document.getElementById('syncModal'),
  openSyncModalBtn: document.getElementById('openSyncModalBtn'),
  closeSyncModal: document.getElementById('closeSyncModal'),
  syncLogList: document.getElementById('syncLogList'),
  localSyncBar: document.getElementById('localSyncBar'),
  triggerLocalSyncBtn: document.getElementById('triggerLocalSyncBtn')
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

function populateCountries() {
  const countries = [...new Set(state.exhibitions.map((e) => e.country).filter(Boolean))]
    .sort((a, b) => (a === '台灣' ? -1 : b === '台灣' ? 1 : a.localeCompare(b, 'zh-Hant')));

  const current = state.country;
  dom.countrySelect.innerHTML = '<option value="ALL">全部國家</option>' +
    countries.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
  if (countries.includes(current)) dom.countrySelect.value = current;
}

function updateOverviewStats() {
  const active = state.exhibitions.filter((e) => getExpoTiming(e).status !== 'ended');
  const domestic = active.filter((e) => e.region === '國內');
  const intl = active.filter((e) => e.region === '國外');

  dom.statTotal.textContent = String(active.length);
  dom.statTotalSub.textContent = `涵蓋 ${new Set(active.map((e) => e.country)).size} 個國家／地區`;
  dom.statDomestic.textContent = String(domestic.length);
  dom.statInternational.textContent = String(intl.length);

  const sortedActive = [...active].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const next = sortedActive[0];
  if (next) {
    const timing = getExpoTiming(next);
    dom.statNextTitle.textContent = next.title;
    dom.statNextMeta.textContent = `${formatDateRange(next.startDate, next.endDate)} · ${timing.label}`;
    dom.nextExpoCard.onclick = () => openDetailModal(next);
  } else {
    dom.statNextTitle.textContent = '目前無即將開展項目';
    dom.statNextMeta.textContent = '等待下次自動同步';
    dom.nextExpoCard.onclick = null;
  }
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
    state.timeframe !== 'active' ||
    state.search.trim() !== '' ||
    state.includeEnded
  );
}

function renderResults() {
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
    dom.resultsContainer.innerHTML = list.map(renderCardHtml).join('');
  } else if (state.viewMode === 'timeline') {
    dom.resultsContainer.className = 'expo-timeline';
    dom.resultsContainer.innerHTML = list.map(renderTimelineHtml).join('');
  } else {
    dom.resultsContainer.className = 'calendar-groups';
    dom.resultsContainer.innerHTML = renderCalendarHtml(list);
  }

  bindCardEvents(list);
}

function renderCardHtml(expo) {
  const timing = getExpoTiming(expo);
  const isSaved = state.savedIds.has(expo.id);
  const regionClass = expo.region === '國內' ? 'region-domestic' : 'region-intl';
  const regionLabel = expo.region === '國內' ? `🇹🇼 國內 · ${expo.city}` : `🌐 國外 · ${expo.country}`;
  const sourceLabel = expo.sourceType === 'rss-discovered' ? 'RSS 自動探勘' : '官網自動追蹤';

  return `
    <article class="expo-card ${timing.status === 'ended' ? 'is-ended' : ''}" data-id="${escapeHtml(expo.id)}">
      <div class="card-top">
        <div class="badge-row">
          <span class="region-badge ${regionClass}">${escapeHtml(regionLabel)}</span>
          <span class="status-badge ${timing.badgeClass}">${escapeHtml(timing.label)}</span>
        </div>
        <button class="fav-btn ${isSaved ? 'saved' : ''}" type="button" data-fav="${escapeHtml(expo.id)}" title="收藏展覽" aria-label="收藏展覽">
          ${isSaved ? '★' : '☆'}
        </button>
      </div>

      <div>
        <h2 class="card-title">${escapeHtml(expo.title)}</h2>
        ${expo.englishTitle && expo.englishTitle !== expo.title ? `<p class="card-en-title">${escapeHtml(expo.englishTitle)}</p>` : ''}
      </div>

      <div class="card-meta-list">
        <div class="card-meta-item">
          <span class="meta-icon" aria-hidden="true">📅</span>
          <span>${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</span>
        </div>
        <div class="card-meta-item">
          <span class="meta-icon" aria-hidden="true">📍</span>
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
        <strong>${escapeHtml(formatDateRange(expo.startDate, expo.endDate))}</strong>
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
  // Google Calendar all-day end date is exclusive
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

function downloadIcsFile(expo) {
  const start = expo.startDate.replace(/-/g, '');
  const endObj = new Date(`${expo.endDate}T00:00:00`);
  endObj.setDate(endObj.getDate() + 1);
  const end = endObj.toISOString().slice(0, 10).replace(/-/g, '');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MedCare Expo Hub//ZH-TW',
    'BEGIN:VEVENT',
    `UID:${expo.id}@medcare-expo-hub`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${expo.title}`,
    `LOCATION:${expo.venue} (${expo.city}, ${expo.country})`,
    `DESCRIPTION:${expo.summary} 官方網站: ${expo.officialUrl}`,
    `URL:${expo.officialUrl}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${expo.id}.ics`;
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
        <small>上次自動驗證時間</small>
        <strong>${escapeHtml(formatTaipeiTime(expo.lastVerifiedAt))}</strong>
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
      <button id="modalFavBtn" class="secondary-btn" type="button">${isSaved ? '★ 已收藏' : '☆ 收藏展覽'}</button>
    </div>
  `;

  document.getElementById('downloadIcsBtn').addEventListener('click', () => downloadIcsFile(expo));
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

function resetAllFilters() {
  state.selectedCategories.clear();
  state.region = 'ALL';
  state.country = 'ALL';
  state.timeframe = 'active';
  state.search = '';
  state.includeEnded = false;

  dom.searchInput.value = '';
  dom.clearSearchBtn.classList.add('hidden');
  dom.countrySelect.value = 'ALL';
  dom.timeframeSelect.value = 'active';
  dom.includeEndedToggle.checked = false;

  document.querySelectorAll('.chip[data-category]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.category === 'ALL');
  });
  document.querySelectorAll('.chip[data-region]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.region === 'ALL');
  });

  renderResults();
}

function setupEventListeners() {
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
    renderResults();
  });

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
      } else {
        if (state.selectedCategories.has(cat)) {
          state.selectedCategories.delete(cat);
        } else {
          state.selectedCategories.add(cat);
        }
      }

      document.querySelectorAll('.chip[data-category]').forEach((b) => {
        const c = b.dataset.category;
        const isActive = c === 'ALL'
          ? state.selectedCategories.size === 0
          : state.selectedCategories.has(c);
        b.classList.toggle('active', isActive);
      });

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

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dom.detailModal.classList.add('hidden');
      dom.syncModal.classList.add('hidden');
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
}

async function loadData() {
  const cacheBust = `?t=${Date.now()}`;
  const [expoRes, logRes] = await Promise.all([
    fetch(`data/exhibitions.json${cacheBust}`),
    fetch(`data/sync-log.json${cacheBust}`)
  ]);

  if (!expoRes.ok) throw new Error('無法載入展覽資料');
  const expoJson = await expoRes.json();
  state.exhibitions = Array.isArray(expoJson.exhibitions) ? expoJson.exhibitions : [];

  if (logRes.ok) {
    state.syncLog = await logRes.json();
  }

  dom.lastUpdatedBadge.textContent = `上次更新：${formatTaipeiTime(expoJson.meta?.lastUpdated)}`;
  populateCountries();
  updateOverviewStats();
  renderResults();
}

setupEventListeners();
loadData().catch((err) => {
  dom.resultsContainer.innerHTML = `<div class="empty-state"><h3>資料載入發生問題</h3><p>${escapeHtml(err.message)}</p></div>`;
});
