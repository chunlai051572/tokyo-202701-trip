/**
 * 東京 202701 互動旅遊地圖 & 已去打卡清單 (v2)
 * - All 123 places verified to exact branch & region (zero ambiguous bucket!)
 * - Click any department store / building badge (e.g. 🏢 銀座三越) to view all counters in the same building
 * - Add custom places (manual or live Google Places search) & remove/restore places
 * - Export latest CSV (All Active or Unvisited Only) for Google My Maps sync + JSON backup/restore
 * - Modern Google Maps Platform Maps JS API (v=weekly, AdvancedMarkerElement, Place.searchByText, TransitLayer)
 */

const STORAGE_VISITED_KEY = 'tokyo202701_visited_v1';
const STORAGE_NOTES_KEY = 'tokyo202701_notes_v1';
const STORAGE_CUSTOM_KEY = 'tokyo202701_custom_places_v1';
const STORAGE_REMOVED_KEY = 'tokyo202701_removed_ids_v1';
const STORAGE_APIKEY_KEY = 'tokyo202701_gmp_key_v1';
const STORAGE_FX_KEY = 'tokyo202701_jpy_hkd_fx_v1';

const CATEGORY_META = {
  '美食': { emoji: '🍜', color: '#ef4444' },
  '珠寶名牌美妝': { emoji: '💎', color: '#a855f7' },
  '服飾百貨古著': { emoji: '🛍️', color: '#3b82f6' },
  '動漫玩具相機電器': { emoji: '🎮', color: '#f59e0b' },
  '景點神社': { emoji: '⛩️', color: '#10b981' },
  '住宿交通': { emoji: '🏨', color: '#06b6d4' },
};

const REGION_ORDER = [
  '全部',
  '銀座・有樂町・東京站',
  '新宿',
  '原宿・表參道・澀谷',
  '秋葉原・神田',
  '池袋・大塚・駒込',
  '上野・晴空塔・錦糸町',
  '豐洲・東京鐵塔・江東',
  '中野',
  '川崎',
  '輕井澤',
  '長野・戶隱・地獄谷',
  '妙高',
  '白馬',
  '草津溫泉',
  '其他地區',
];

// Macro-region camera centers for panning & GPS nearest-region classification
const REGION_CAMERA = {
  '全部': { center: { lat: 35.6895, lng: 139.6917 }, zoom: 11 },
  '銀座・有樂町・東京站': { center: { lat: 35.6735, lng: 139.7660 }, zoom: 15 },
  '新宿': { center: { lat: 35.6909, lng: 139.7015 }, zoom: 15 },
  '原宿・表參道・澀谷': { center: { lat: 35.6650, lng: 139.7045 }, zoom: 15 },
  '秋葉原・神田': { center: { lat: 35.6984, lng: 139.7731 }, zoom: 16 },
  '池袋・大塚・駒込': { center: { lat: 35.7295, lng: 139.7200 }, zoom: 14 },
  '上野・晴空塔・錦糸町': { center: { lat: 35.7060, lng: 139.7980 }, zoom: 13 },
  '豐洲・東京鐵塔・江東': { center: { lat: 35.6540, lng: 139.7750 }, zoom: 13 },
  '中野': { center: { lat: 35.7074, lng: 139.6659 }, zoom: 16 },
  '川崎': { center: { lat: 35.5250, lng: 139.7010 }, zoom: 14 },
  '輕井澤': { center: { lat: 36.3480, lng: 138.6340 }, zoom: 13 },
  '長野・戶隱・地獄谷': { center: { lat: 36.6650, lng: 138.2250 }, zoom: 11 },
  '妙高': { center: { lat: 36.8730, lng: 138.1850 }, zoom: 12 },
  '白馬': { center: { lat: 36.6982, lng: 137.8619 }, zoom: 12 },
  '草津溫泉': { center: { lat: 36.6228, lng: 138.5960 }, zoom: 15 },
  '其他地區': { center: { lat: 36.2048, lng: 138.2529 }, zoom: 7 },
};

const BASE_PLACES = (window.TOKYO_TRIP_DATA && window.TOKYO_TRIP_DATA.places) || [];

// App State
const state = {
  region: '全部',
  category: '全部',
  building: null,
  flagFilter: null, // 'winter' | 'popup' | 'closed' | null
  sortByRating: false,
  statusFilter: 'all',
  search: '',
  selectedPlaceId: null,
  visited: loadJsonStorage(STORAGE_VISITED_KEY, {}),
  notes: loadJsonStorage(STORAGE_NOTES_KEY, {}),
  customPlaces: loadJsonStorage(STORAGE_CUSTOM_KEY, []),
  removedIds: loadJsonStorage(STORAGE_REMOVED_KEY, {}),
  // Runtime-only session cache of live Places API (New) results (NOT persisted per ToS)
  resolvedPlaces: new Map(),
  mapReady: false,
  transitVisible: false,
  isResolving: false,
  haltResolveOnQuotaError: false,
};

// Google Maps Platform runtime references
let map = null;
let infoWindow = null;
let transitLayer = null;
let AdvancedMarkerElementClass = null;
let PlaceClass = null;
let LatLngBoundsClass = null;
const markersById = new Map();

// DOM Elements
const els = {
  mobileCount: document.getElementById('mobile-count'),
  searchInput: document.getElementById('search-input'),
  statusFilter: document.getElementById('status-filter'),
  regionChips: document.getElementById('region-chips'),
  categoryChips: document.getElementById('category-chips'),
  filteredSummary: document.getElementById('filtered-summary'),
  activeBuildingPill: document.getElementById('active-building-pill'),
  filtersSticky: document.getElementById('filters-sticky'),
  btnToggleFilters: document.getElementById('btn-toggle-filters'),
  placesContainer: document.getElementById('places-container'),
  btnResetFilters: document.getElementById('btn-reset-filters'),
  btnTaxCalc: document.getElementById('btn-tax-calc'),
  btnApiKey: document.getElementById('btn-api-key'),
  btnOpenKeyModal2: document.getElementById('btn-open-key-modal-2'),
  btnAddPlace: document.getElementById('btn-add-place'),
  btnResolveFiltered: document.getElementById('btn-resolve-filtered'),
  resolveCount: document.getElementById('resolve-count'),
  btnToggleTransit: document.getElementById('btn-toggle-transit'),
  btnFitBounds: document.getElementById('btn-fit-bounds'),
  mapStatus: document.getElementById('map-status'),
  mapPlaceholder: document.getElementById('map-placeholder'),
  panelList: document.getElementById('panel-list'),
  panelMap: document.getElementById('panel-map'),
  // Modals
  keyModal: document.getElementById('key-modal'),
  apiKeyInput: document.getElementById('api-key-input'),
  rememberKeyCheckbox: document.getElementById('remember-key-checkbox'),
  keyError: document.getElementById('key-error'),
  btnSaveKey: document.getElementById('btn-save-key'),
  btnClearKey: document.getElementById('btn-clear-key'),
  addModal: document.getElementById('add-modal'),
  addSmartInput: document.getElementById('add-smart-input'),
  btnSmartResolve: document.getElementById('btn-smart-resolve'),
  addSmartStatus: document.getElementById('add-smart-status'),
  addPlacesResults: document.getElementById('add-places-results'),
  addName: document.getElementById('add-name'),
  addRegion: document.getElementById('add-region'),
  addCategory: document.getElementById('add-category'),
  addBuilding: document.getElementById('add-building'),
  addUrl: document.getElementById('add-url'),
  addTip: document.getElementById('add-tip'),
  addError: document.getElementById('add-error'),
  btnConfirmAdd: document.getElementById('btn-confirm-add'),
  taxModal: document.getElementById('tax-modal'),
  fxStatusDot: document.getElementById('fx-status-dot'),
  fxStatusText: document.getElementById('fx-status-text'),
  taxPayMethodGroup: document.getElementById('tax-pay-method-group'),
  btnRefreshFx: document.getElementById('btn-refresh-fx'),
  taxAmount: document.getElementById('tax-amount'),
  taxPriceType: document.getElementById('tax-price-type'),
  taxRate: document.getElementById('tax-rate'),
  taxCompanySelect: document.getElementById('tax-company-select'),
  taxPayoutGroup: document.getElementById('tax-payout-group'),
  taxCouponGroup: document.getElementById('tax-coupon-group'),
  taxFeeMode: document.getElementById('tax-fee-mode'),
  taxFeePct: document.getElementById('tax-fee-pct'),
  taxExtraPct: document.getElementById('tax-extra-pct'),
  taxFixedFee: document.getElementById('tax-fixed-fee'),
  taxCouponPct: document.getElementById('tax-coupon-pct'),
  taxFxRate: document.getElementById('tax-fx-rate'),
  taxThresholdAlert: document.getElementById('tax-threshold-alert'),
  resFinalJpy: document.getElementById('res-final-jpy'),
  resFinalHkd: document.getElementById('res-final-hkd'),
  resNetRefundJpy: document.getElementById('res-net-refund-jpy'),
  resNetRefundSub: document.getElementById('res-net-refund-sub'),
  resPaidJpy: document.getElementById('res-paid-jpy'),
  resExclJpy: document.getElementById('res-excl-jpy'),
  resGrossTaxJpy: document.getElementById('res-gross-tax-jpy'),
  resFeeJpy: document.getElementById('res-fee-jpy'),
  rowHsbcFee: document.getElementById('row-hsbc-fee'),
  resHsbcFee: document.getElementById('res-hsbc-fee'),
  rowHsbcRebate: document.getElementById('row-hsbc-rebate'),
  labelHsbcRebate: document.getElementById('label-hsbc-rebate'),
  resHsbcRebate: document.getElementById('res-hsbc-rebate'),
  btnTaxReset: document.getElementById('btn-tax-reset'),
  toast: document.getElementById('toast'),
};

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    showToast('無法寫入瀏覽器儲存空間');
  }
}

function getAllPlaces() {
  return [...BASE_PLACES, ...state.customPlaces];
}

function getActivePlaces(includeRemoved = false) {
  return getAllPlaces().filter((p) => includeRemoved || !state.removedIds[p.id]);
}

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getGoogleMapsNavUrl(place) {
  const live = state.resolvedPlaces.get(place.id);
  if (live && live.googleMapsURI) return live.googleMapsURI;
  if (place.mapsUrl) return place.mapsUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.searchQuery || place.name)}`;
}

function getFilteredPlaces() {
  const q = state.search.trim().toLowerCase();
  const isViewingRemoved = state.statusFilter === 'removed';
  const pool = getAllPlaces();

  return pool.filter((p) => {
    const isRemoved = Boolean(state.removedIds[p.id]);
    if (isViewingRemoved) {
      if (!isRemoved) return false;
    } else {
      if (isRemoved) return false;
    }

    if (state.region !== '全部' && p.region !== state.region) return false;
    if (state.category !== '全部' && p.category !== state.category) return false;
    if (state.building && p.building !== state.building) return false;
    if (state.flagFilter === 'closed' && p.status !== 'closed') return false;
    if (state.flagFilter && state.flagFilter !== 'closed' && !(p.flags || []).includes(state.flagFilter)) return false;

    const isVisited = Boolean(state.visited[p.id]);
    if (state.statusFilter === 'unvisited' && (isVisited || p.status === 'closed')) return false;
    if (state.statusFilter === 'visited' && !isVisited) return false;
    if (state.statusFilter === 'custom' && !p.isCustom) return false;
    if (state.statusFilter === 'alerts') {
      const hasAlert = p.status === 'closed' ||
        (p.flags || []).includes('popup') ||
        (p.flags || []).includes('winter') ||
        (p.flags || []).includes('location_note');
      if (!hasAlert) return false;
    }

    if (q) {
      const userNote = (state.notes[p.id] || '').toLowerCase();
      const hay = `${p.name} ${p.building || ''} ${p.region} ${p.category} ${p.originalCategory || ''} ${p.tip || ''} ${userNote}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => {
    if (!state.sortByRating) return 0;
    const ra = a.rating == null ? -1 : a.rating;
    const rb = b.rating == null ? -1 : b.rating;
    if (rb !== ra) return rb - ra;
    return (b.reviewCount || 0) - (a.reviewCount || 0);
  });
}

function updateProgress() {
  // Visited progress bar removed per user request; individual visited badges & filters remain active.
}

function renderFilterChips() {
  const activePool = getActivePlaces(false);
  const regionCounts = { '全部': activePool.length };
  for (const p of activePool) {
    regionCounts[p.region] = (regionCounts[p.region] || 0) + 1;
  }

  els.regionChips.innerHTML = REGION_ORDER
    .filter((r) => regionCounts[r])
    .map((r) => `
      <button class="chip ${state.region === r ? 'active' : ''}" data-region="${escapeHtml(r)}">
        ${escapeHtml(r)}<span class="chip-count">${regionCounts[r]}</span>
      </button>
    `)
    .join('');

  const catCounts = { '全部': activePool.length };
  for (const p of activePool) {
    catCounts[p.category] = (catCounts[p.category] || 0) + 1;
  }
  const catOrder = ['全部', ...Object.keys(CATEGORY_META)];

  els.categoryChips.innerHTML = catOrder
    .filter((c) => catCounts[c])
    .map((c) => {
      const emoji = CATEGORY_META[c] ? `${CATEGORY_META[c].emoji} ` : '';
      return `
        <button class="chip ${state.category === c ? 'active' : ''}" data-category="${escapeHtml(c)}">
          ${emoji}${escapeHtml(c)}<span class="chip-count">${catCounts[c]}</span>
        </button>
      `;
    })
    .join('');

  const activeExtras = [];
  if (state.building) activeExtras.push(`🏢 ${state.building}`);
  if (state.flagFilter === 'winter') activeExtras.push('❄️ 冬季留意');
  if (state.flagFilter === 'popup') activeExtras.push('⚠️ POP-UP 待確認');
  if (state.flagFilter === 'closed') activeExtras.push('⚠️ 永久停業');
  if (state.sortByRating) activeExtras.push('★ 評分由高至低');

  if (activeExtras.length) {
    els.activeBuildingPill.textContent = `${activeExtras.join(' · ')} ✕`;
    els.activeBuildingPill.classList.remove('hidden');
  } else {
    els.activeBuildingPill.classList.add('hidden');
  }
}

function renderPlacesList() {
  const activeTotal = getActivePlaces(false).length;
  const filtered = getFilteredPlaces();
  els.filteredSummary.textContent = state.statusFilter === 'removed'
    ? `已移除項目：${filtered.length} 個`
    : `顯示 ${filtered.length} / ${activeTotal} 個地點`;
  els.mobileCount.textContent = String(filtered.length);

  const unresolvedInFilter = filtered.filter((p) => !state.resolvedPlaces.has(p.id) && p.status !== 'closed');
  els.resolveCount.textContent = String(unresolvedInFilter.length);
  if (state.mapReady && !state.isResolving) {
    els.btnResolveFiltered.disabled = unresolvedInFilter.length === 0;
  }

  if (filtered.length === 0) {
    els.placesContainer.innerHTML = `
      <div class="empty-state">
        <p style="font-size:28px;margin:0 0 8px;">🔎</p>
        <p style="margin:0;">沒有符合條件的地點，可以按「重設篩選」試試。</p>
      </div>
    `;
    syncMarkersVisibility(filtered);
    return;
  }

  const isRemovedView = state.statusFilter === 'removed';

  els.placesContainer.innerHTML = filtered.map((p) => {
    const isVisited = Boolean(state.visited[p.id]);
    const isClosed = p.status === 'closed';
    const catMeta = CATEGORY_META[p.category] || { emoji: '📍', color: '#64748b' };
    const live = state.resolvedPlaces.get(p.id);
    const userNote = state.notes[p.id] || '';
    const flags = p.flags || [];

    const badges = [];
    badges.push(`<button type="button" class="badge badge-cat badge-clickable ${state.category === p.category ? 'is-active' : ''}" style="background:${catMeta.color}" data-action="filter-category" data-category="${escapeHtml(p.category)}" title="撳此篩選同類別：${escapeHtml(p.category)}">${catMeta.emoji} ${escapeHtml(p.category)}</button>`);
    badges.push(`<button type="button" class="badge badge-clickable ${state.region === p.region ? 'is-active' : ''}" data-action="filter-region" data-region="${escapeHtml(p.region)}" title="撳此篩選同區域：${escapeHtml(p.region)}">${escapeHtml(p.region)}</button>`);
    if (p.building) {
      badges.push(`<button type="button" class="badge badge-building badge-clickable ${state.building === p.building ? 'is-active' : ''}" data-action="filter-building" data-building="${escapeHtml(p.building)}" title="只睇同棟商場內所有地點">🏢 ${escapeHtml(p.building)}</button>`);
    }
    if (p.isCustom) {
      badges.push(`<button type="button" class="badge badge-custom badge-clickable ${state.statusFilter === 'custom' ? 'is-active' : ''}" data-action="filter-custom" title="只睇新增嘅地點">🆕 新增</button>`);
    }
    if (p.rating != null) {
      badges.push(`<button type="button" class="badge badge-rating badge-clickable ${state.sortByRating ? 'is-active' : ''}" data-action="toggle-sort-rating" title="撳此按 Google 評分由高至低排序">★ ${p.rating} (${p.reviewCount || 0})</button>`);
    }
    if (p.priceLevel) {
      badges.push(`<span class="badge">${escapeHtml(p.priceLevel)}</span>`);
    }
    if (isClosed) {
      badges.push(`<button type="button" class="badge badge-danger badge-clickable ${state.flagFilter === 'closed' ? 'is-active' : ''}" data-action="filter-flag" data-flag="closed" title="只睇永久停業地點">⚠️ 永久停業</button>`);
    }
    if (flags.includes('popup')) {
      badges.push(`<button type="button" class="badge badge-warn badge-clickable ${state.flagFilter === 'popup' ? 'is-active' : ''}" data-action="filter-flag" data-flag="popup" title="只睇 POP-UP 待確認地點">⚠️ POP-UP 待確認</button>`);
    }
    if (flags.includes('winter')) {
      badges.push(`<button type="button" class="badge badge-snow badge-clickable ${state.flagFilter === 'winter' ? 'is-active' : ''}" data-action="filter-flag" data-flag="winter" title="只睇冬季大雪留意地點">❄️ 冬季留意</button>`);
    }
    if (live) {
      badges.push(`<span class="badge badge-live">📍 已定位</span>`);
    }

    const cardClasses = [
      'place-card',
      isVisited ? 'is-visited' : '',
      isClosed ? 'is-closed' : '',
      state.selectedPlaceId === p.id ? 'is-selected' : '',
    ].filter(Boolean).join(' ');

    return `
      <article class="${cardClasses}" data-id="${p.id}">
        <div class="card-top">
          <div class="card-title-wrap">
            <h3 class="place-title">
              <span class="place-index">${p.isCustom ? '🆕' : `#${p.id}`}</span>${escapeHtml(p.name)}
            </h3>
          </div>
          ${!isClosed && !isRemovedView ? `
            <button class="visit-btn ${isVisited ? 'visited' : ''}" data-action="toggle-visit" data-id="${p.id}">
              ${isVisited ? '✅ 已去' : '⬜ 標記已去'}
            </button>
          ` : ''}
          ${isRemovedView ? `
            <button class="visit-btn" data-action="restore-place" data-id="${p.id}">
              ↩️ 還原
            </button>
          ` : ''}
        </div>

        <div class="badges-row">${badges.join('')}</div>

        ${p.tip ? `<p class="place-tip">${escapeHtml(p.tip)}</p>` : ''}
        ${live && live.formattedAddress ? `<p class="place-address">📍 ${escapeHtml(live.formattedAddress)}</p>` : ''}
        ${p.isCustom && !isRemovedView ? `
          <div class="inline-edit-row">
            <select class="inline-select" data-action="edit-custom-region" data-id="${p.id}" aria-label="修改區域">
              ${REGION_ORDER.filter((r) => r !== '全部').map((r) => `<option value="${escapeHtml(r)}" ${p.region === r ? 'selected' : ''}>區域：${escapeHtml(r)}</option>`).join('')}
            </select>
            <select class="inline-select" data-action="edit-custom-category" data-id="${p.id}" aria-label="修改類別">
              ${Object.keys(CATEGORY_META).map((c) => `<option value="${escapeHtml(c)}" ${p.category === c ? 'selected' : ''}>${CATEGORY_META[c].emoji} ${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
        ` : ''}

        <input
          type="text"
          class="note-input"
          data-action="note"
          data-id="${p.id}"
          placeholder="✏️ 加個人備註（例：Day 2 去、買送俾朋友、已預約18:00）..."
          value="${escapeHtml(userNote)}"
        />

        <div class="card-actions">
          <a class="card-action-btn primary" href="${escapeHtml(getGoogleMapsNavUrl(p))}" target="_blank" rel="noopener">
            🧭 Google Maps 導航
          </a>
          <button class="card-action-btn" data-action="locate-one" data-id="${p.id}">
            📍 ${live ? '在地圖聚焦' : '定位到地圖'}
          </button>
          ${!isRemovedView ? `
            <button class="card-action-btn danger" data-action="remove-place" data-id="${p.id}" title="從清單移除（原清單地點可隨時還原）">
              🗑️ 移除
            </button>
          ` : ''}
        </div>
      </article>
    `;
  }).join('');

  syncMarkersVisibility(filtered);
}

function toggleVisited(placeId) {
  const place = getAllPlaces().find((p) => p.id === placeId);
  if (!place) return;
  if (state.visited[placeId]) {
    delete state.visited[placeId];
    showToast(`已取消「${place.name}」的已去標記`);
  } else {
    state.visited[placeId] = { at: new Date().toISOString() };
    showToast(`✅ 已標記去過「${place.name}」`);
  }
  saveJsonStorage(STORAGE_VISITED_KEY, state.visited);
  updateProgress();
  refreshMarkerAppearance(placeId);
  renderPlacesList();
}

function removePlace(placeId) {
  const place = getAllPlaces().find((p) => p.id === placeId);
  if (!place) return;
  if (place.isCustom) {
    state.customPlaces = state.customPlaces.filter((p) => p.id !== placeId);
    saveJsonStorage(STORAGE_CUSTOM_KEY, state.customPlaces);
    delete state.visited[placeId];
    saveJsonStorage(STORAGE_VISITED_KEY, state.visited);
    const marker = markersById.get(placeId);
    if (marker) {
      marker.map = null;
      markersById.delete(placeId);
    }
    showToast(`🗑️ 已刪除新增地點「${place.name}」`);
  } else {
    state.removedIds[placeId] = true;
    saveJsonStorage(STORAGE_REMOVED_KEY, state.removedIds);
    showToast(`🗑️ 已移除「${place.name}」（可於狀態選單「已移除項目」隨時還原）`);
  }
  updateProgress();
  renderFilterChips();
  renderPlacesList();
}

function restorePlace(placeId) {
  const place = getAllPlaces().find((p) => p.id === placeId);
  delete state.removedIds[placeId];
  saveJsonStorage(STORAGE_REMOVED_KEY, state.removedIds);
  updateProgress();
  renderFilterChips();
  renderPlacesList();
  showToast(`↩️ 已還原「${place ? place.name : placeId}」`);
}

// ---------- Smart Add Place (Paste Google Maps Link OR Search Name) ----------

let pendingAddMeta = null;

const MALL_PATTERNS = [
  { name: '銀座三越', re: /銀座三越|mitsukoshi\s*ginza|ginza\s*mitsukoshi/i },
  { name: 'GINZA SIX', re: /ginza\s*six/i },
  { name: '大丸東京', re: /大丸東京|daimaru\s*tokyo/i },
  { name: '松屋銀座', re: /松屋銀座|matsuya\s*ginza/i },
  { name: '伊勢丹新宿', re: /伊勢丹新宿|isetan\s*shinjuku/i },
  { name: '新宿マルイ本館', re: /新宿マルイ|shinjuku\s*marui/i },
  { name: '表參道Hills', re: /表参道ヒルズ|表參道hills|omotesando\s*hills/i },
  { name: 'LUMINE 有樂町', re: /ルミネ有楽町|lumine\s*yurakucho/i },
  { name: 'EXITMELSA 銀座', re: /exitmelsa/i },
  { name: 'Shibuya Parco', re: /渋谷parco|shibuya\s*parco/i },
  { name: 'Sunshine City', re: /サンシャインシティ|sunshine\s*city/i },
  { name: 'Laforet原宿', re: /ラフォーレ原宿|laforet\s*harajuku/i },
  { name: '中野百老匯', re: /中野ブロードウェイ|nakano\s*broadway/i },
  { name: '錦糸町丸井', re: /錦糸町マルイ|kinshicho\s*marui/i },
  { name: '輕井澤王子購物廣場', re: /軽井沢・プリンスショッピングプラザ|karuizawa\s*prince\s*shopping/i },
  { name: '東京晴空街道', re: /東京ソラマチ|tokyo\s*solamachi/i },
];

function extractUrlAndText(rawInput) {
  const str = String(rawInput || '').trim();
  const urlMatch = str.match(/https?:\/\/[^\s]+/i);
  const url = urlMatch ? urlMatch[0] : null;
  const textWithoutUrl = url ? str.replace(url, '').trim() : str;
  return { url, textWithoutUrl };
}

function parseFullGoogleMapsUrl(url) {
  let name = null;
  let lat = null;
  let lng = null;

  const placeMatch = url.match(/\/maps\/place\/([^/@?]+)/);
  if (placeMatch) {
    try {
      name = decodeURIComponent(placeMatch[1]).replace(/\+/g, ' ').trim();
    } catch {
      name = placeMatch[1].replace(/\+/g, ' ').trim();
    }
  }
  if (!name) {
    try {
      const u = new URL(url);
      const q = u.searchParams.get('q') || u.searchParams.get('query');
      if (q && !/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(q.trim())) {
        name = q.trim();
      }
    } catch {
      // ignore invalid URL
    }
  }
  const pinMatch = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (pinMatch) {
    lat = parseFloat(pinMatch[1]);
    lng = parseFloat(pinMatch[2]);
  } else {
    const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      lat = parseFloat(atMatch[1]);
      lng = parseFloat(atMatch[2]);
    }
  }
  return { name, lat, lng };
}

function detectBuilding(text) {
  for (const m of MALL_PATTERNS) {
    if (m.re.test(text || '')) return m.name;
  }
  return '';
}

function nearestRegionByCoords(lat, lng) {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let bestRegion = null;
  let bestDist = Infinity;
  for (const reg of REGION_ORDER) {
    if (reg === '全部' || reg === '其他地區') continue;
    const c = REGION_CAMERA[reg]?.center;
    if (!c) continue;
    const dLat = lat - c.lat;
    const dLng = (lng - c.lng) * Math.cos((lat * Math.PI) / 180);
    const dist = Math.hypot(dLat, dLng);
    if (dist < bestDist) {
      bestDist = dist;
      bestRegion = reg;
    }
  }
  return bestRegion;
}

function classifyRegionSmart(name, address, lat, lng) {
  const hay = `${name || ''} ${address || ''}`.toLowerCase();
  if (/銀座|ginza|有楽町|有樂町|yurakucho|丸の内|丸之內|marunouchi|大丸東京|東京駅|東京站|京橋|kyobashi|茅場町|kayabacho|日比谷|日本橋|nihombashi/.test(hay)) return '銀座・有樂町・東京站';
  if (/新宿|shinjuku|歌舞伎町|kabukicho|伊勢丹/.test(hay)) return '新宿';
  if (/原宿|harajuku|表参道|表參道|omotesando|渋谷|澀谷|shibuya|竹下通|神宮前|青山|aoyama/.test(hay)) return '原宿・表參道・澀谷';
  if (/秋葉原|秋叶原|akihabara|akiba|神田|kanda|外神田|sotokanda/.test(hay)) return '秋葉原・神田';
  if (/池袋|ikebukuro|大塚|otsuka|駒込|komagome|sunshine|東池袋/.test(hay)) return '池袋・大塚・駒込';
  if (/上野|ueno|浅草|淺草|asakusa|晴空|skytree|solamachi|錦糸町|kinshicho|墨田|sumida/.test(hay)) return '上野・晴空塔・錦糸町';
  if (/豊洲|豐洲|toyosu|東京タワー|東京鐵塔|tokyo tower|台場|odaiba|江東|koto|港区|港區|minato|六本木|roppongi/.test(hay)) return '豐洲・東京鐵塔・江東';
  if (/中野|nakano/.test(hay)) return '中野';
  if (/川崎|kawasaki/.test(hay)) return '川崎';
  if (/軽井沢|輕井澤|karuizawa/.test(hay)) return '輕井澤';
  // Check 妙高 and 白馬 BEFORE 長野 (because 白馬 addresses include 長野県 / Nagano!)
  if (/妙高|myoko|いもり池|imori|赤倉|akakura|池の平|ikenotaira|杉ノ原|suginohara|苗名滝|naena/.test(hay)) return '妙高';
  if (/白馬|白马|hakuba|八方尾根|happo|岩岳|iwatake|栂池|tsugaike|五竜|goryu|北安曇|kitaazumi/.test(hay)) return '白馬';
  if (/長野|长野|nagano|戸隠|戶隱|togakushi|善光寺|zenkoji|地獄谷|jigokudani/.test(hay)) return '長野・戶隱・地獄谷';
  if (/草津|kusatsu|湯畑|yubatake/.test(hay)) return '草津溫泉';

  return nearestRegionByCoords(lat, lng) || '其他地區';
}

function classifyCategorySmart(name, primaryType, types = []) {
  const allTypes = [primaryType || '', ...(types || [])].map((t) => String(t).toLowerCase());
  const hasType = (re) => allTypes.some((t) => re.test(t));

  if (hasType(/restaurant|cafe|coffee|bakery|bar|food|meal|ramen|sushi|steak|ice_cream|dessert|tea_house|izakaya|diner|bistro/)) return '美食';
  if (hasType(/jewelry|cosmetics|perfume|beauty_salon/)) return '珠寶名牌美妝';
  if (hasType(/shrine|temple|place_of_worship|park|tourist_attraction|museum|art_gallery|zoo|aquarium|church|observation_deck|landmark/)) return '景點神社';
  if (hasType(/hotel|lodging|resort|hostel|train_station|subway_station|transit_station|bus_station|airport/)) return '住宿交通';
  if (hasType(/electronics|toy|book_store|hobby|camera|video_game|audio|record_store/)) return '動漫玩具相機電器';
  if (hasType(/clothing|department_store|shopping_mall|shoe_store|discount_store|store|boutique|sporting_goods|outlet/)) return '服飾百貨古著';

  const hay = String(name || '').toLowerCase();
  if (/寿司|壽司|sushi|拉麵|拉面|ramen|焼肉|燒肉|烧肉|yakiniku|敘敘苑|叙々苑|jojoen|和牛|wagyu|壽喜燒|天婦羅|烏冬|串燒|咖啡|cafe|coffee|抹茶|甜品|甜點|蛋糕|bakery|麵包|蕎麥|soba|餐廳|restaurant|居酒屋|鰻魚|豬排|丼|牛舌|市場|海鮮/.test(hay)) return '美食';
  if (/神社|shrine|寺|temple|公園|park|展望|tower|鐵塔|瀑布|waterfall|池|pond|商店街|美術館|museum|教堂|church|湯畑/.test(hay)) return '景點神社';
  if (/hotel|酒店|飯店|旅館|ryokan|station|駅|車站/.test(hay)) return '住宿交通';
  if (/jewelry|珠寶|珠宝|chanel|dior|hermes|vuitton|tiffany|cartier|van cleef|bulgari|harry winston|agete|ahkah|ponte vecchio|vendome|roberto coin|ami paris|refa|香水|美妝|化妝/.test(hay)) return '珠寶名牌美妝';
  if (/toy|玩具|anime|動漫|动漫|hobby|camera|相機|照相机|biccamera|yodobashi|友都八喜|sanrio|pokemon|nintendo|mandarake|駿河屋|壽屋|amiami|gamers|earphone|耳機|hard off/.test(hay)) return '動漫玩具相機電器';
  return '服飾百貨古著';
}

function setSmartStatus(text, tone = '') {
  if (!text) {
    els.addSmartStatus.classList.add('hidden');
    return;
  }
  els.addSmartStatus.textContent = text;
  els.addSmartStatus.className = `smart-status ${tone}`.trim();
}

function applyPlaceHitToForm(hit, fallbackUrl = '') {
  const loc = hit.location;
  const lat = loc ? (typeof loc.lat === 'function' ? loc.lat() : loc.lat) : null;
  const lng = loc ? (typeof loc.lng === 'function' ? loc.lng() : loc.lng) : null;
  const name = hit.displayName || '';
  const addr = hit.formattedAddress || '';
  const region = classifyRegionSmart(name, addr, lat, lng);
  const category = classifyCategorySmart(name, hit.primaryType, hit.types);
  const building = detectBuilding(`${name} ${addr}`);

  els.addName.value = name;
  els.addRegion.value = region;
  els.addCategory.value = category;
  els.addBuilding.value = building;
  els.addUrl.value = hit.googleMapsURI || fallbackUrl || els.addUrl.value || '';

  pendingAddMeta = {
    rating: hit.rating != null ? Number(hit.rating) : null,
    reviewCount: hit.userRatingCount != null ? Number(hit.userRatingCount) : null,
    location: lat != null && lng != null ? { lat, lng } : null,
    formattedAddress: addr,
    businessStatus: hit.businessStatus || '',
    googleMapsURI: hit.googleMapsURI || fallbackUrl || '',
    placeId: hit.id || null,
  };

  const summaryBits = [`區域：${region}`, `類別：${category}`];
  if (building) summaryBits.push(`商場：${building}`);
  if (pendingAddMeta.rating != null) summaryBits.push(`★ ${pendingAddMeta.rating} (${pendingAddMeta.reviewCount || 0})`);
  setSmartStatus(`✅ 已自動識別！${summaryBits.join(' ・ ')} — 確認無誤即可撳「➕ 加入清單」`);
  els.addPlacesResults.innerHTML = '';
}

function populateAddModalSelects() {
  els.addRegion.innerHTML = REGION_ORDER
    .filter((r) => r !== '全部')
    .map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`)
    .join('');

  els.addCategory.innerHTML = Object.keys(CATEGORY_META)
    .map((c) => `<option value="${escapeHtml(c)}">${CATEGORY_META[c].emoji} ${escapeHtml(c)}</option>`)
    .join('');
}

function openAddModal() {
  pendingAddMeta = null;
  els.addError.classList.add('hidden');
  setSmartStatus('');
  els.addSmartInput.value = '';
  els.addName.value = '';
  els.addBuilding.value = '';
  els.addUrl.value = '';
  els.addTip.value = '';
  els.addPlacesResults.innerHTML = '';

  if (state.region !== '全部') els.addRegion.value = state.region;
  if (state.category !== '全部') els.addCategory.value = state.category;

  els.addModal.classList.remove('hidden');
  setTimeout(() => els.addSmartInput.focus(), 50);
}

async function handleSmartResolveInput() {
  const raw = els.addSmartInput.value.trim();
  if (!raw) return;

  els.addError.classList.add('hidden');
  els.addPlacesResults.innerHTML = '';
  pendingAddMeta = null;

  const { url, textWithoutUrl } = extractUrlAndText(raw);
  let resolvedUrl = url || '';
  let extractedName = textWithoutUrl || '';
  let lat = null;
  let lng = null;

  if (url) {
    els.addUrl.value = url;
    const isShort = /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl|g\.co)\//i.test(url);
    if (isShort) {
      setSmartStatus('⏳ 正在展開 Google Maps 短連結...', 'loading');
      try {
        const resp = await fetch(`/api/resolve-maps-link?url=${encodeURIComponent(url)}`);
        if (resp.ok) {
          const data = await resp.json();
          if (data.resolvedUrl) resolvedUrl = data.resolvedUrl;
          if (data.name && !extractedName) extractedName = data.name;
          if (data.lat != null && data.lng != null) {
            lat = data.lat;
            lng = data.lng;
          }
        }
      } catch (err) {
        console.warn('Short link resolver unavailable:', err);
      }
    } else {
      const parsed = parseFullGoogleMapsUrl(url);
      if (parsed.name && !extractedName) extractedName = parsed.name;
      lat = parsed.lat;
      lng = parsed.lng;
    }
  }

  if (state.mapReady && PlaceClass && (extractedName || (lat != null && lng != null))) {
    setSmartStatus('⏳ 正在透過 Google Places 識別店名、分類與區域...', 'loading');
    try {
      const req = {
        textQuery: extractedName || `${lat},${lng}`,
        fields: ['id', 'displayName', 'location', 'formattedAddress', 'primaryType', 'types', 'rating', 'userRatingCount', 'businessStatus', 'googleMapsURI'],
        language: 'zh-HK',
        region: 'jp',
        maxResultCount: url ? 1 : 4,
        internalUsageAttributionIds: ['gmp_git_agentskills_v1'],
      };
      if (lat != null && lng != null) {
        req.locationBias = { lat, lng };
      }
      const { places } = await PlaceClass.searchByText(req);
      if (places && places.length > 0) {
        if (url || places.length === 1) {
          applyPlaceHitToForm(places[0], resolvedUrl || url);
          return;
        }
        setSmartStatus('👇 請點選以下搜尋結果（點一下即自動填入所有分類）：', 'loading');
        els.addPlacesResults.innerHTML = '';
        for (const hit of places) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'search-result-item';
          const ratingTxt = hit.rating != null ? ` · ★ ${hit.rating} (${hit.userRatingCount || 0})` : '';
          btn.innerHTML = `<strong>${escapeHtml(hit.displayName)}</strong><span style="color:#b45309;">${ratingTxt}</span><br><span style="color:#64748b;">${escapeHtml(hit.formattedAddress || '')}</span>`;
          btn.addEventListener('click', () => applyPlaceHitToForm(hit, ''));
          els.addPlacesResults.append(btn);
        }
        return;
      }
    } catch (err) {
      console.warn('Places search error in Add modal:', err);
    }
  }

  if (extractedName || (lat != null && lng != null)) {
    const finalName = extractedName || '新 Google Maps 地點';
    const region = classifyRegionSmart(finalName, '', lat, lng);
    const category = classifyCategorySmart(finalName, '', []);
    const building = detectBuilding(finalName);

    els.addName.value = finalName;
    els.addRegion.value = region;
    els.addCategory.value = category;
    els.addBuilding.value = building;
    if (resolvedUrl) els.addUrl.value = resolvedUrl;

    pendingAddMeta = lat != null && lng != null
      ? { location: { lat, lng }, googleMapsURI: resolvedUrl || url || '' }
      : null;

    setSmartStatus(`✅ 已從連結自動識別：區域「${region}」・類別「${category}」${building ? `・商場「${building}」` : ''}（確認無誤即可加入！）`);
  } else {
    setSmartStatus('💡 已幫你保留條導航連結喺下方！因 GitHub Pages 屬靜態網頁未能直接展開 maps.app.goo.gl，請喺上面改打店名（例：敘敘苑 銀座）再撳「🔍 識別」就會自動填晒區域同分類！', 'warn');
  }
}

function confirmAddPlace() {
  const name = els.addName.value.trim();
  if (!name) {
    els.addError.textContent = '請先貼上 Google Maps 連結識別，或輸入地點名稱。';
    els.addError.classList.remove('hidden');
    return;
  }

  const region = els.addRegion.value;
  const category = els.addCategory.value;
  const building = els.addBuilding.value.trim() || null;
  const mapsUrl = els.addUrl.value.trim() || null;
  const tip = els.addTip.value.trim();

  const newId = Date.now();
  const newPlace = {
    id: newId,
    name,
    originalName: name,
    building,
    originalCategory: category,
    rating: pendingAddMeta?.rating ?? null,
    reviewCount: pendingAddMeta?.reviewCount ?? null,
    priceLevel: null,
    region,
    category,
    searchQuery: `${name}, ${region}, Japan`,
    mapsUrl,
    status: 'open',
    flags: [],
    tip: tip || (building ? `位於 ${building}` : '透過 Google Maps 連結新增'),
    isCustom: true,
  };

  state.customPlaces.unshift(newPlace);
  saveJsonStorage(STORAGE_CUSTOM_KEY, state.customPlaces);

  if (pendingAddMeta && pendingAddMeta.location) {
    state.resolvedPlaces.set(newId, {
      placeId: pendingAddMeta.placeId || null,
      displayName: name,
      location: pendingAddMeta.location,
      formattedAddress: pendingAddMeta.formattedAddress || '',
      businessStatus: pendingAddMeta.businessStatus || '',
      googleMapsURI: pendingAddMeta.googleMapsURI || mapsUrl || '',
    });
    upsertMarker(newPlace);
  }

  pendingAddMeta = null;
  closeAllModals();

  state.region = region;
  state.category = '全部';
  state.building = null;
  if (state.statusFilter === 'visited' || state.statusFilter === 'removed') {
    state.statusFilter = 'all';
    els.statusFilter.value = 'all';
  }
  renderFilterChips();
  renderPlacesList();
  if (state.mapReady && map) {
    const live = state.resolvedPlaces.get(newId);
    if (live?.location) {
      map.panTo(live.location);
      map.setZoom(16);
    } else {
      const cam = REGION_CAMERA[region] || REGION_CAMERA['全部'];
      map.panTo(cam.center);
      map.setZoom(cam.zoom);
    }
  }
  showToast(`🆕 已加入「${name}」到 ${region}（${category}）！`);
}

// ---------- Google Maps Platform Integration ----------

function loadGoogleMapsBootstrap(apiKey) {
  return new Promise((resolve) => {
    if (window.google && window.google.maps && window.google.maps.importLibrary) {
      resolve();
      return;
    }
    ((g) => {
      var h, a, k, p = 'The Google Maps JavaScript API', c = 'google', l = 'importLibrary', q = '__ib__', m = document, b = window;
      b = b[c] || (b[c] = {});
      var d = b.maps || (b.maps = {}), r = new Set(), e = new URLSearchParams(),
        u = () => h || (h = new Promise(async (f, n) => {
          a = m.createElement('script');
          e.set('libraries', [...r] + '');
          for (k in g) e.set(k.replace(/[A-Z]/g, (t) => '_' + t[0].toLowerCase()), g[k]);
          e.set('callback', c + '.maps.' + q);
          a.src = `https://maps.${c}apis.com/maps/api/js?` + e;
          d[q] = f;
          a.onerror = () => (h = n(Error(p + ' could not load.')));
          a.nonce = m.querySelector('script[nonce]')?.nonce || '';
          m.head.append(a);
        }));
      d[l] ? console.warn(p + ' only loads once. Ignoring:', g) : (d[l] = (f, ...n) => r.add(f) && u().then(() => d[l](f, ...n)));
    })({
      key: apiKey,
      v: 'weekly',
      language: 'zh-HK',
      region: 'JP',
    });
    resolve();
  });
}

async function initGoogleMap(apiKey) {
  els.mapStatus.textContent = '⏳ 正在載入 Google Maps Platform...';
  try {
    await loadGoogleMapsBootstrap(apiKey);
    const [mapsLib, markerLib, placesLib, coreLib] = await Promise.all([
      google.maps.importLibrary('maps'),
      google.maps.importLibrary('marker'),
      google.maps.importLibrary('places'),
      google.maps.importLibrary('core'),
    ]);

    const { Map: GoogleMap, InfoWindow, TransitLayer } = mapsLib;
    AdvancedMarkerElementClass = markerLib.AdvancedMarkerElement;
    PlaceClass = placesLib.Place;
    LatLngBoundsClass = coreLib.LatLngBounds;

    const cam = REGION_CAMERA[state.region] || REGION_CAMERA['全部'];
    map = new GoogleMap(document.getElementById('map'), {
      center: cam.center,
      zoom: cam.zoom,
      renderingType: 'VECTOR',
      mapId: 'DEMO_MAP_ID', // Required for AdvancedMarkerElement (CF9)
      mapTypeControl: false,
      streetViewControl: true,
      fullscreenControl: true,
      gestureHandling: 'greedy',
      internalUsageAttributionIds: ['gmp_git_agentskills_v1'],
    });

    infoWindow = new InfoWindow();
    transitLayer = new TransitLayer();

    state.mapReady = true;
    state.haltResolveOnQuotaError = false;
    els.mapPlaceholder.classList.add('hidden');
    els.btnToggleTransit.disabled = false;
    els.btnFitBounds.disabled = false;
    els.btnApiKey.textContent = '🔑 已啟用地圖';
    els.mapStatus.textContent = '✅ 地圖已就緒！先揀一個區域，再撳「📍 定位目前篩選地點」即可顯示圖釘';
    renderPlacesList();
    showToast('🗺️ Google Maps 載入成功！');
  } catch (err) {
    console.error('Google Maps init error:', err);
    els.mapStatus.textContent = '❌ 載入 Google Maps 失敗，請檢查 API Key 是否正確';
    showKeyError('載入失敗：請確認 API Key 正確且已啟用 Maps JavaScript API 與 Places API (New)。');
  }
}

function buildMarkerElement(place) {
  const catMeta = CATEGORY_META[place.category] || { emoji: '📍', color: '#475569' };
  const isVisited = Boolean(state.visited[place.id]);
  const div = document.createElement('div');
  div.className = `custom-pin ${isVisited ? 'visited' : ''}`;
  div.style.background = isVisited ? '#64748b' : catMeta.color;
  div.title = `${place.isCustom ? '🆕' : `#${place.id}`} ${place.name}`;

  const iconSpan = document.createElement('span');
  iconSpan.textContent = isVisited ? '✅' : catMeta.emoji;

  const labelSpan = document.createElement('span');
  labelSpan.className = 'pin-label';
  labelSpan.textContent = place.name;

  div.append(iconSpan, labelSpan);
  return div;
}

function upsertMarker(place) {
  if (!state.mapReady || !AdvancedMarkerElementClass) return null;
  const live = state.resolvedPlaces.get(place.id);
  if (!live || !live.location) return null;

  let marker = markersById.get(place.id);
  if (!marker) {
    marker = new AdvancedMarkerElementClass({
      map,
      position: live.location,
      title: place.name,
    });
    // Per CF7: use marker.append(el) and plain 'click' on v=weekly
    marker.append(buildMarkerElement(place));
    marker.addListener('click', () => {
      openPlaceInfoWindow(place, marker);
    });
    markersById.set(place.id, marker);
  } else {
    marker.position = live.location;
    refreshMarkerAppearance(place.id);
  }
  return marker;
}

function refreshMarkerAppearance(placeId) {
  const marker = markersById.get(placeId);
  const place = getAllPlaces().find((p) => p.id === placeId);
  if (!marker || !place) return;
  marker.replaceChildren(buildMarkerElement(place));
}

function syncMarkersVisibility(filteredPlaces) {
  if (!state.mapReady) return;
  const visibleIds = new Set(filteredPlaces.map((p) => p.id));
  for (const [id, marker] of markersById.entries()) {
    marker.map = visibleIds.has(id) ? map : null;
  }
}

function openPlaceInfoWindow(place, marker) {
  if (!infoWindow || !map) return;
  state.selectedPlaceId = place.id;
  const isVisited = Boolean(state.visited[place.id]);
  const live = state.resolvedPlaces.get(place.id);
  const statusMap = {
    OPERATIONAL: '營業中',
    CLOSED_TEMPORARILY: '⚠️ 暫停營業',
    CLOSED_PERMANENTLY: '🚫 永久停業',
  };
  const liveStatus = live && live.businessStatus ? (statusMap[live.businessStatus] || live.businessStatus) : '';

  const container = document.createElement('div');
  container.className = 'iw-wrap';
  container.innerHTML = `
    <div class="iw-title">${place.isCustom ? '🆕' : `#${place.id}`} ${escapeHtml(place.name)}</div>
    <div class="iw-meta">${escapeHtml(place.region)} · ${escapeHtml(place.category)}${liveStatus ? ` · ${escapeHtml(liveStatus)}` : ''}</div>
    ${live && live.formattedAddress ? `<div class="iw-addr">📍 ${escapeHtml(live.formattedAddress)}</div>` : ''}
    ${place.tip ? `<div class="iw-meta">${escapeHtml(place.tip)}</div>` : ''}
    <div class="iw-actions">
      <button type="button" class="iw-btn ${isVisited ? 'visited' : ''}" id="iw-toggle-visit">
        ${isVisited ? '✅ 已去（撳取消）' : '⬜ 標記已去'}
      </button>
      <a class="iw-btn primary" href="${escapeHtml(getGoogleMapsNavUrl(place))}" target="_blank" rel="noopener">
        🧭 導航
      </a>
    </div>
  `;

  container.querySelector('#iw-toggle-visit').addEventListener('click', () => {
    toggleVisited(place.id);
    openPlaceInfoWindow(place, marker);
  });

  infoWindow.setContent(container);
  infoWindow.open({ anchor: marker, map });
}

async function resolveSinglePlace(place) {
  if (!state.mapReady || !PlaceClass) return null;
  if (state.resolvedPlaces.has(place.id)) return state.resolvedPlaces.get(place.id);
  if (state.haltResolveOnQuotaError) return null;

  const cam = REGION_CAMERA[place.region] || REGION_CAMERA['全部'];
  const request = {
    textQuery: place.searchQuery || place.name,
    fields: ['id', 'displayName', 'location', 'formattedAddress', 'businessStatus', 'googleMapsURI'],
    locationBias: cam.center,
    language: 'zh-HK',
    region: 'jp',
    maxResultCount: 1,
    internalUsageAttributionIds: ['gmp_git_agentskills_v1'],
  };

  try {
    const { places } = await PlaceClass.searchByText(request);
    if (places && places.length > 0) {
      const hit = places[0];
      const loc = hit.location;
      const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
      const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
      const resolved = {
        placeId: hit.id,
        displayName: hit.displayName,
        location: { lat, lng },
        formattedAddress: hit.formattedAddress || '',
        businessStatus: hit.businessStatus || '',
        googleMapsURI: hit.googleMapsURI || '',
      };
      state.resolvedPlaces.set(place.id, resolved);
      upsertMarker(place);
      return resolved;
    }
    return null;
  } catch (err) {
    const msg = String(err?.message || err || '');
    console.error('Place.searchByText error for', place.name, err);
    if (/429|403|OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|PERMISSION_DENIED|REQUEST_DENIED/i.test(msg)) {
      state.haltResolveOnQuotaError = true;
      els.mapStatus.textContent = '⚠️ API 額度或權限不足（429/403），已停止自動請求以避免浪費配額';
      showToast('⚠️ 達到 API 額度上限或未啟用 Places API (New)');
    }
    return null;
  }
}

async function resolveFilteredPlaces() {
  if (!state.mapReady || state.isResolving) return;
  const filtered = getFilteredPlaces().filter((p) => !state.resolvedPlaces.has(p.id) && p.status !== 'closed');
  if (filtered.length === 0) {
    fitVisibleMarkers();
    return;
  }

  const batch = filtered.slice(0, 25);
  state.isResolving = true;
  state.haltResolveOnQuotaError = false;
  els.btnResolveFiltered.disabled = true;

  let done = 0;
  let success = 0;
  for (const place of batch) {
    if (state.haltResolveOnQuotaError) break;
    els.mapStatus.textContent = `📍 正在定位 (${done + 1}/${batch.length})：${place.name}...`;
    const res = await resolveSinglePlace(place);
    done += 1;
    if (res) success += 1;
    await new Promise((r) => setTimeout(r, 180));
  }

  state.isResolving = false;
  renderPlacesList();
  fitVisibleMarkers();

  if (!state.haltResolveOnQuotaError) {
    const remaining = filtered.length - batch.length;
    els.mapStatus.textContent = remaining > 0
      ? `✅ 本批已定位 ${success}/${batch.length} 個地點（本篩選尚餘 ${remaining} 個，可再撳一次繼續定位）`
      : `✅ 已完成定位 ${success}/${batch.length} 個地點！點擊任何圖釘可睇詳情及標記已去`;
  }
}

function fitVisibleMarkers() {
  if (!state.mapReady || !map || !LatLngBoundsClass) return;
  const bounds = new LatLngBoundsClass();
  let count = 0;
  for (const marker of markersById.values()) {
    if (marker.map && marker.position) {
      bounds.extend(marker.position);
      count += 1;
    }
  }
  if (count === 1) {
    map.setCenter(bounds.getCenter());
    map.setZoom(16);
  } else if (count > 1) {
    map.fitBounds(bounds, 56);
  } else {
    const cam = REGION_CAMERA[state.region] || REGION_CAMERA['全部'];
    map.setCenter(cam.center);
    map.setZoom(cam.zoom);
  }
}

async function focusPlaceOnMap(placeId) {
  const place = getAllPlaces().find((p) => p.id === placeId);
  if (!place) return;
  state.selectedPlaceId = placeId;

  if (window.innerWidth <= 900) {
    switchMobileView('map');
  }

  if (!state.mapReady) {
    openKeyModal();
    showToast('請先貼上免費 Maps Demo Key 啟用互動地圖');
    return;
  }

  els.mapStatus.textContent = `📍 正在定位「${place.name}」...`;
  const resolved = await resolveSinglePlace(place);
  if (resolved) {
    const marker = upsertMarker(place);
    if (marker) {
      marker.map = map;
      map.panTo(resolved.location);
      map.setZoom(16);
      openPlaceInfoWindow(place, marker);
      els.mapStatus.textContent = `📍 已定位：${place.name}`;
    }
    renderPlacesList();
  } else if (!state.haltResolveOnQuotaError) {
    els.mapStatus.textContent = `⚠️ 搵唔到「${place.name}」嘅精確座標，請用「🧭 Google Maps 導航」直接搜尋`;
  }
}

// ---------- Modals & Navigation ----------

function closeAllModals() {
  els.keyModal.classList.add('hidden');
  els.addModal.classList.add('hidden');
  els.taxModal.classList.add('hidden');
}

// ---------- Japan Tax-Free / Refund Calculator + Live JPY->HKD FX ----------

const TAX_COMPANY_PRESETS = {
  zero: { label: '🏪 J-TaxRefund 0%（唐吉訶德 / BicCamera / 路面店）', feeMode: 'excl_pct', feePct: 0, fixedFee: 0 },
  gb_dept: { label: '🔵 Global Blue 百貨（大丸/三越/伊勢丹/G6/Parco/Marui）', feeMode: 'excl_pct', feePct: 2.3, fixedFee: 0 },
  gb_155: { label: '🔵 Global Blue 低費百貨（高島屋等 1.55%）', feeMode: 'excl_pct', feePct: 1.55, fixedFee: 0 },
  gb_yodobashi: { label: '🔵 Global Blue 電器（Yodobashi / Edion 2.1%）', feeMode: 'excl_pct', feePct: 2.1, fixedFee: 0 },
  jtax_matsuya: { label: '🏢 J-TaxRefund 松屋銀座（含稅 2.15%）', feeMode: 'incl_pct', feePct: 2.15, fixedFee: 0 },
  jtax_10: { label: '🏢 J-TaxRefund 優惠百貨（池袋東武等 1.0%）', feeMode: 'excl_pct', feePct: 1.0, fixedFee: 0 },
  pie_vat_low: { label: '🟢 PIE VAT 低費商場（1.5%）', feeMode: 'excl_pct', feePct: 1.5, fixedFee: 0 },
  pie_vat: { label: '🟢 PIE VAT（Outlet / mont-bell 2.5%）', feeMode: 'excl_pct', feePct: 2.5, fixedFee: 0 },
  pie_vat_high: { label: '🟢 PIE VAT 高費商場（3.0%）', feeMode: 'excl_pct', feePct: 3.0, fixedFee: 0 },
  smart_detax: { label: '🟡 JPrefund / Smart Detax（1.3% + ¥320）', feeMode: 'excl_pct', feePct: 1.3, fixedFee: 320 },
  taxrefund_japan: { label: '📷 TAXREFUND JAPAN（Map Camera 參考 2.0%）', feeMode: 'excl_pct', feePct: 2.0, fixedFee: 0 },
  smaregi: { label: '🟣 Smaregi Tax Refund（獨立選物店 1.98%）', feeMode: 'excl_pct', feePct: 1.98, fixedFee: 0 },
  gtf_planet: { label: '🌐 Global Tax Free / Planet（2.2%）', feeMode: 'excl_pct', feePct: 2.2, fixedFee: 0 },
  taxfreeonline: { label: '🌐 TaxFreeOnline.jp（2.0%）', feeMode: 'excl_pct', feePct: 2.0, fixedFee: 0 },
  other_small: { label: '🌐 Ocean / Tourega / JapanRefund / InTaxFree（2.5%）', feeMode: 'excl_pct', feePct: 2.5, fixedFee: 0 },
  buddha_cash: { label: '✈️ 機場佛系現金退稅（估計 3.5%）', feeMode: 'excl_pct', feePct: 3.5, fixedFee: 0 },
  pct20: { label: '💳 退稅額抽成 20%', feeMode: 'tax_pct', feePct: 20, fixedFee: 0 },
};

const TAX_PAYOUT_PRESETS = {
  hsbc_debit_jpy: { extraPct: 0, extraFixed: 0, refundSpreadPct: 0 },
  hsbc_red_hkd: { extraPct: 0, extraFixed: 0, refundSpreadPct: 1.5 }, // ~1.5% bank buy/sell FX spread when refunded to HKD credit card
  airport_cash_pct: { extraPct: 1.1, extraFixed: 0, refundSpreadPct: 0 },
  airport_cash_500: { extraPct: 0, extraFixed: 500, refundSpreadPct: 0 },
};

let activePayMethod = 'hsbc_debit'; // 'hsbc_debit' | 'cash' | 'hsbc_red'
let activePayoutKey = 'hsbc_debit_jpy';
let fxState = loadJsonStorage(STORAGE_FX_KEY, {
  ratePer100: 4.85,
  fetchedAt: null,
  source: '預設參考',
  isManual: false,
});

async function fetchLiveJpyHkdRate(force = false) {
  // Use cached live rate if fetched within last 30 minutes (unless forced)
  const thirtyMin = 30 * 60 * 1000;
  if (!force && !fxState.isManual && fxState.fetchedAt && (Date.now() - fxState.fetchedAt < thirtyMin)) {
    applyFxToUi();
    return;
  }

  els.fxStatusDot.className = 'fx-dot loading';
  els.fxStatusText.textContent = '⏳ 正在獲取即時日圓匯率...';

  const endpoints = [
    {
      name: 'ER-API',
      url: 'https://open.er-api.com/v6/latest/JPY',
      parse: (d) => d && d.rates && d.rates.HKD ? Number(d.rates.HKD) * 100 : null,
    },
    {
      name: 'Frankfurter',
      url: 'https://api.frankfurter.dev/v1/latest?base=JPY&symbols=HKD',
      parse: (d) => d && d.rates && d.rates.HKD ? Number(d.rates.HKD) * 100 : null,
    },
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, { cache: 'no-store' });
      if (!res.ok) continue;
      const json = await res.json();
      const per100 = ep.parse(json);
      if (per100 && Number.isFinite(per100) && per100 > 1 && per100 < 20) {
        fxState = {
          ratePer100: Number(per100.toFixed(4)),
          fetchedAt: Date.now(),
          source: ep.name,
          isManual: false,
        };
        saveJsonStorage(STORAGE_FX_KEY, fxState);
        applyFxToUi();
        renderTaxCalculator();
        if (force) showToast(`🔄 已更新即時匯率：100 JPY = HK$${fxState.ratePer100.toFixed(2)}`);
        return;
      }
    } catch (err) {
      console.warn('FX fetch failed for', ep.name, err);
    }
  }

  // Offline / fallback
  els.fxStatusDot.className = 'fx-dot offline';
  els.fxStatusText.textContent = `離線模式：100 JPY ≈ HK$${Number(fxState.ratePer100).toFixed(2)}（上次快取／參考匯率）`;
  els.taxFxRate.value = Number(fxState.ratePer100).toFixed(2);
  renderTaxCalculator();
}

function applyFxToUi() {
  const rate = Number(fxState.ratePer100) || 4.85;
  els.taxFxRate.value = rate.toFixed(2);
  if (fxState.isManual) {
    els.fxStatusDot.className = 'fx-dot offline';
    els.fxStatusText.textContent = `手動匯率：100 JPY = HK$${rate.toFixed(2)}`;
  } else if (fxState.fetchedAt) {
    const dt = new Date(fxState.fetchedAt);
    const timeStr = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    els.fxStatusDot.className = 'fx-dot';
    els.fxStatusText.textContent = `即時匯率：100 JPY = HK$${rate.toFixed(2)}（${timeStr} 更新）`;
  } else {
    els.fxStatusDot.className = 'fx-dot offline';
    els.fxStatusText.textContent = `參考匯率：100 JPY = HK$${rate.toFixed(2)}`;
  }
}

function fmtJpy(n) {
  return `¥${Math.round(n).toLocaleString('en-US')}`;
}

function fmtHkd(jpy, effectiveRatePer100) {
  const hkd = (jpy * effectiveRatePer100) / 100;
  return `HK$${hkd.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}`;
}

function computeTaxScenario(rawAmount, priceType, taxRatePct, couponPct, feeMode, feePct, extraPct, fixedFee) {
  const amount = Math.max(0, Number(rawAmount) || 0);
  const taxRate = (Number(taxRatePct) || 10) / 100;
  const couponFactor = 1 - Math.min(50, Math.max(0, Number(couponPct) || 0)) / 100;

  let exclPrice;
  let inclPrice;
  if (priceType === 'inclusive') {
    inclPrice = amount * couponFactor;
    exclPrice = inclPrice / (1 + taxRate);
  } else {
    exclPrice = amount * couponFactor;
    inclPrice = exclPrice * (1 + taxRate);
  }

  const grossTax = inclPrice - exclPrice;
  const eligible = exclPrice >= 5000;

  let fee = 0;
  if (eligible) {
    const pct = Math.max(0, Number(feePct) || 0) / 100;
    const extra = Math.max(0, Number(extraPct) || 0) / 100;
    const fixed = Math.max(0, Number(fixedFee) || 0);

    let companyFee = 0;
    if (feeMode === 'excl_pct') {
      companyFee = exclPrice * pct;
    } else if (feeMode === 'incl_pct') {
      companyFee = inclPrice * pct;
    } else if (feeMode === 'tax_pct') {
      companyFee = grossTax * pct;
    }
    const payoutExtraFee = exclPrice * extra;
    fee = Math.min(grossTax, companyFee + payoutExtraFee + fixed);
  }

  const netRefund = eligible ? Math.max(0, grossTax - fee) : 0;
  const finalPrice = inclPrice - netRefund;
  const effectiveRefundRate = exclPrice > 0 ? (netRefund / exclPrice) * 100 : 0;

  return {
    inclPrice,
    exclPrice,
    grossTax,
    eligible,
    fee,
    netRefund,
    finalPrice,
    effectiveRefundRate,
  };
}

function renderTaxCalculator() {
  const amount = els.taxAmount.value;
  const priceType = els.taxPriceType.value;
  const taxRate = Number(els.taxRate.value) || 10;
  const feeMode = els.taxFeeMode.value;
  const feePct = Number(els.taxFeePct.value) || 0;
  const extraPct = Number(els.taxExtraPct.value) || 0;
  const fixedFee = Number(els.taxFixedFee.value) || 0;
  const couponPct = Number(els.taxCouponPct.value) || 0;
  const fxPer100 = Math.max(0.01, Number(els.taxFxRate.value) || fxState.ratePer100 || 4.85);

  const res = computeTaxScenario(amount, priceType, taxRate, couponPct, feeMode, feePct, extraPct, fixedFee);

  // Refund currency spread if refunded into HKD credit card (e.g. HSBC Red ~1.5% of the refunded tax amount)
  const payoutCfg = TAX_PAYOUT_PRESETS[activePayoutKey] || TAX_PAYOUT_PRESETS.hsbc_debit_jpy;
  const refundSpreadJpy = res.eligible && payoutCfg.refundSpreadPct
    ? res.netRefund * (payoutCfg.refundSpreadPct / 100)
    : 0;
  const effectiveNetRefund = Math.max(0, res.netRefund - refundSpreadJpy);
  const effectiveFinalJpy = res.inclPrice - effectiveNetRefund;

  // Payment method fee & rebate:
  // - HSBC Debit: 0% FX fee (deducted from JPY account), 0.4% cash rebate
  // - Cash: 0% fee, 0% rebate
  // - HSBC Red: +1.95% FX fee on full upfront tax-inclusive spend, 0.4% RewardCash on net spend
  const isHsbcDebit = activePayMethod === 'hsbc_debit';
  const isHsbcRed = activePayMethod === 'hsbc_red';
  const hsbcFxFeeJpy = isHsbcRed ? res.inclPrice * 0.0195 : 0;
  const hsbcRebateJpy = (isHsbcDebit || isHsbcRed) ? effectiveFinalJpy * 0.004 : 0;
  const trueNetJpyEquiv = effectiveFinalJpy + hsbcFxFeeJpy - hsbcRebateJpy;

  if (res.exclPrice > 0 && !res.eligible) {
    const gap = Math.ceil(5000 - res.exclPrice);
    els.taxThresholdAlert.textContent = `⚠️ 折後未稅金額為 ${fmtJpy(res.exclPrice)}，還差約 ${fmtJpy(gap)}（未稅）先達到日本 ¥5,000 免稅門檻！`;
    els.taxThresholdAlert.classList.remove('hidden');
  } else {
    els.taxThresholdAlert.classList.add('hidden');
  }

  els.resFinalJpy.textContent = fmtJpy(effectiveFinalJpy);
  if (isHsbcDebit) {
    els.resFinalHkd.textContent = `≈ ${fmtHkd(trueNetJpyEquiv, fxPer100)}（HSBC Debit 0%費 − 0.4%現金回贈）`;
  } else if (isHsbcRed) {
    els.resFinalHkd.textContent = `≈ ${fmtHkd(trueNetJpyEquiv, fxPer100)}（HSBC Red +1.95%費 − 0.4%回贈）`;
  } else {
    els.resFinalHkd.textContent = `≈ ${fmtHkd(effectiveFinalJpy, fxPer100)}（日圓現金價）`;
  }

  const effectiveRefundRate = res.exclPrice > 0 ? (effectiveNetRefund / res.exclPrice) * 100 : 0;
  els.resNetRefundJpy.textContent = fmtJpy(effectiveNetRefund);
  els.resNetRefundSub.textContent = res.eligible
    ? `實退未稅價 ${effectiveRefundRate.toFixed(2)}% · 省 ${fmtHkd(effectiveNetRefund, fxPer100)}${refundSpreadJpy > 0 ? '（已扣轉港幣匯差）' : ''}`
    : '未達 ¥5,000 免稅門檻（不退稅）';

  const totalFeeDisplay = res.fee + refundSpreadJpy;
  els.resPaidJpy.textContent = `${fmtJpy(res.inclPrice)} (${fmtHkd(res.inclPrice, fxPer100)})`;
  els.resExclJpy.textContent = fmtJpy(res.exclPrice);
  els.resGrossTaxJpy.textContent = fmtJpy(res.grossTax);
  els.resFeeJpy.textContent = totalFeeDisplay > 0
    ? `-${fmtJpy(totalFeeDisplay)} (${fmtHkd(totalFeeDisplay, fxPer100)})`
    : '¥0（免手續費）';

  els.rowHsbcFee.classList.toggle('hidden', !isHsbcRed);
  els.rowHsbcRebate.classList.toggle('hidden', !(isHsbcDebit || isHsbcRed));
  if (isHsbcRed) {
    els.resHsbcFee.textContent = `+${fmtHkd(hsbcFxFeeJpy, fxPer100)} (${fmtJpy(hsbcFxFeeJpy)})`;
  }
  if (isHsbcDebit || isHsbcRed) {
    if (els.labelHsbcRebate) {
      els.labelHsbcRebate.textContent = isHsbcDebit ? 'HSBC Debit 現金回贈 (0.4%)' : 'HSBC Red 獎賞錢回贈 (0.4%)';
    }
    els.resHsbcRebate.textContent = `-${fmtHkd(hsbcRebateJpy, fxPer100)} (${fmtJpy(hsbcRebateJpy)})`;
  }
}

function applyCompanyAndPayout() {
  const company = TAX_COMPANY_PRESETS[els.taxCompanySelect.value] || TAX_COMPANY_PRESETS.zero;
  const payout = TAX_PAYOUT_PRESETS[activePayoutKey] || TAX_PAYOUT_PRESETS.hsbc_debit_jpy;

  els.taxFeeMode.value = company.feeMode;
  els.taxFeePct.value = String(company.feePct);
  els.taxExtraPct.value = String(payout.extraPct);
  els.taxFixedFee.value = String(company.fixedFee + payout.extraFixed);

  els.taxPayoutGroup.querySelectorAll('.payout-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.payout === activePayoutKey);
  });
  renderTaxCalculator();
}

function openTaxModal() {
  applyFxToUi();
  applyCompanyAndPayout();
  els.taxModal.classList.remove('hidden');
  void fetchLiveJpyHkdRate(false);
  setTimeout(() => els.taxAmount.select(), 50);
}

function openKeyModal() {
  els.keyError.classList.add('hidden');
  els.apiKeyInput.value = localStorage.getItem(STORAGE_APIKEY_KEY) || '';
  els.keyModal.classList.remove('hidden');
  setTimeout(() => els.apiKeyInput.focus(), 50);
}

function showKeyError(msg) {
  els.keyError.textContent = msg;
  els.keyError.classList.remove('hidden');
}

function switchMobileView(view) {
  document.querySelectorAll('.mobile-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  els.panelList.classList.toggle('active-mobile', view === 'list');
  els.panelMap.classList.toggle('active-mobile', view === 'map');
  document.body.classList.toggle('mobile-map-active', view === 'map');
  if (view === 'list') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

let filtersCollapsed = false;
let lastWindowScrollY = 0;
let userManualExpandLockUntil = 0;

function setFiltersCollapsed(collapsed) {
  if (filtersCollapsed === collapsed) return;
  filtersCollapsed = collapsed;
  if (els.filtersSticky) {
    els.filtersSticky.classList.toggle('is-collapsed', collapsed);
  }
  if (els.btnToggleFilters) {
    els.btnToggleFilters.textContent = collapsed ? '▾ 展開篩選' : '▴ 收起篩選';
  }
}

// ---------- Event Bindings ----------

function bindEvents() {
  els.regionChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const picked = btn.dataset.region;
    state.region = state.region === picked ? '全部' : picked;
    state.building = null;
    renderFilterChips();
    renderPlacesList();
    if (state.mapReady && map) {
      const cam = REGION_CAMERA[state.region] || REGION_CAMERA['全部'];
      map.panTo(cam.center);
      map.setZoom(cam.zoom);
    }
  });

  els.categoryChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    const picked = btn.dataset.category;
    state.category = state.category === picked ? '全部' : picked;
    renderFilterChips();
    renderPlacesList();
  });

  els.activeBuildingPill.addEventListener('click', () => {
    state.building = null;
    state.flagFilter = null;
    state.sortByRating = false;
    renderFilterChips();
    renderPlacesList();
  });

  els.statusFilter.addEventListener('change', () => {
    state.statusFilter = els.statusFilter.value;
    renderPlacesList();
  });

  let searchDebounce = null;
  els.searchInput.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.search = els.searchInput.value;
      renderPlacesList();
    }, 180);
  });

  els.btnResetFilters.addEventListener('click', () => {
    state.region = '全部';
    state.category = '全部';
    state.building = null;
    state.flagFilter = null;
    state.sortByRating = false;
    state.statusFilter = 'all';
    state.search = '';
    els.searchInput.value = '';
    els.statusFilter.value = 'all';
    els.regionChips.scrollLeft = 0;
    els.categoryChips.scrollLeft = 0;
    renderFilterChips();
    renderPlacesList();
  });

  els.placesContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'filter-building') {
      const b = btn.dataset.building;
      state.building = state.building === b ? null : b;
      if (state.building) {
        state.region = '全部';
        state.category = '全部';
        showToast(`🏢 只顯示「${state.building}」同棟地點`);
      } else {
        showToast('已取消商場篩選');
      }
      renderFilterChips();
      renderPlacesList();
      return;
    }
    if (action === 'filter-category') {
      const cat = btn.dataset.category;
      state.category = state.category === cat ? '全部' : cat;
      renderFilterChips();
      renderPlacesList();
      showToast(state.category === '全部' ? '已取消類別篩選' : `篩選類別：${state.category}`);
      return;
    }
    if (action === 'filter-region') {
      const reg = btn.dataset.region;
      state.region = state.region === reg ? '全部' : reg;
      state.building = null;
      renderFilterChips();
      renderPlacesList();
      if (state.mapReady && map) {
        const cam = REGION_CAMERA[state.region] || REGION_CAMERA['全部'];
        map.panTo(cam.center);
        map.setZoom(cam.zoom);
      }
      showToast(state.region === '全部' ? '已取消區域篩選' : `篩選區域：${state.region}`);
      return;
    }
    if (action === 'filter-flag') {
      const fl = btn.dataset.flag;
      state.flagFilter = state.flagFilter === fl ? null : fl;
      renderFilterChips();
      renderPlacesList();
      const labels = { winter: '❄️ 冬季留意', popup: '⚠️ POP-UP 待確認', closed: '⚠️ 永久停業' };
      showToast(state.flagFilter ? `只顯示：${labels[fl] || fl}` : '已取消標籤篩選');
      return;
    }
    if (action === 'filter-custom') {
      state.statusFilter = state.statusFilter === 'custom' ? 'all' : 'custom';
      els.statusFilter.value = state.statusFilter;
      renderFilterChips();
      renderPlacesList();
      showToast(state.statusFilter === 'custom' ? '🆕 只顯示新增地點' : '顯示全部地點');
      return;
    }
    if (action === 'toggle-sort-rating') {
      state.sortByRating = !state.sortByRating;
      renderFilterChips();
      renderPlacesList();
      showToast(state.sortByRating ? '★ 已按 Google 評分由高至低排序' : '已恢復原本順序');
      return;
    }
    const id = Number(btn.dataset.id);
    if (action === 'toggle-visit') {
      toggleVisited(id);
    } else if (action === 'locate-one') {
      void focusPlaceOnMap(id);
    } else if (action === 'remove-place') {
      removePlace(id);
    } else if (action === 'restore-place') {
      restorePlace(id);
    }
  });

  els.placesContainer.addEventListener('input', (e) => {
    const input = e.target.closest('[data-action="note"]');
    if (!input) return;
    const id = Number(input.dataset.id);
    const val = input.value;
    if (val.trim()) {
      state.notes[id] = val;
    } else {
      delete state.notes[id];
    }
    saveJsonStorage(STORAGE_NOTES_KEY, state.notes);
  });

  els.placesContainer.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-action="edit-custom-region"], [data-action="edit-custom-category"]');
    if (!sel) return;
    const id = Number(sel.dataset.id);
    const target = state.customPlaces.find((p) => p.id === id);
    if (!target) return;
    if (sel.dataset.action === 'edit-custom-region') {
      target.region = sel.value;
    } else {
      target.category = sel.value;
    }
    saveJsonStorage(STORAGE_CUSTOM_KEY, state.customPlaces);
    refreshMarkerAppearance(id);
    renderFilterChips();
    renderPlacesList();
    showToast(`已更新「${target.name}」分類`);
  });

  // Modals open/close
  els.btnTaxCalc.addEventListener('click', openTaxModal);
  els.btnApiKey.addEventListener('click', openKeyModal);
  els.btnOpenKeyModal2.addEventListener('click', openKeyModal);
  els.btnAddPlace.addEventListener('click', openAddModal);

  // Tax Calculator live events
  els.taxCompanySelect.addEventListener('change', applyCompanyAndPayout);

  els.taxPayoutGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.payout-btn');
    if (!btn) return;
    activePayoutKey = btn.dataset.payout;
    applyCompanyAndPayout();
  });

  els.taxCouponGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-mini[data-coupon]');
    if (!btn) return;
    els.taxCouponPct.value = btn.dataset.coupon;
    els.taxCouponGroup.querySelectorAll('.chip-mini').forEach((b) => b.classList.toggle('active', b === btn));
    renderTaxCalculator();
  });

  els.taxPayMethodGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip-mini[data-paymethod]');
    if (!btn) return;
    activePayMethod = btn.dataset.paymethod;
    els.taxPayMethodGroup.querySelectorAll('.chip-mini').forEach((b) => b.classList.toggle('active', b === btn));
    renderTaxCalculator();
  });

  els.btnRefreshFx.addEventListener('click', () => {
    fxState.isManual = false;
    void fetchLiveJpyHkdRate(true);
  });

  [
    els.taxAmount,
    els.taxPriceType,
    els.taxRate,
    els.taxFeeMode,
    els.taxFeePct,
    els.taxExtraPct,
    els.taxFixedFee,
    els.taxCouponPct,
  ].forEach((inputEl) => {
    inputEl.addEventListener('input', renderTaxCalculator);
    inputEl.addEventListener('change', renderTaxCalculator);
  });

  els.taxFxRate.addEventListener('input', () => {
    const v = Number(els.taxFxRate.value);
    if (v > 0) {
      fxState.ratePer100 = v;
      fxState.isManual = true;
      saveJsonStorage(STORAGE_FX_KEY, fxState);
      applyFxToUi();
      renderTaxCalculator();
    }
  });

  els.btnTaxReset.addEventListener('click', () => {
    els.taxAmount.value = '55000';
    els.taxPriceType.value = 'inclusive';
    els.taxRate.value = '10';
    els.taxCompanySelect.value = 'zero';
    activePayMethod = 'hsbc_debit';
    activePayoutKey = 'hsbc_debit_jpy';
    els.taxCouponPct.value = '0';
    els.taxPayMethodGroup.querySelectorAll('.chip-mini').forEach((b) => b.classList.toggle('active', b.dataset.paymethod === 'hsbc_debit'));
    els.taxCouponGroup.querySelectorAll('.chip-mini').forEach((b) => b.classList.toggle('active', b.dataset.coupon === '0'));
    fxState.isManual = false;
    applyCompanyAndPayout();
    void fetchLiveJpyHkdRate(true);
  });

  document.querySelectorAll('.modal-close, .modal-backdrop').forEach((el) => {
    el.addEventListener('click', closeAllModals);
  });

  // API Key modal actions
  els.btnSaveKey.addEventListener('click', async () => {
    const key = els.apiKeyInput.value.trim();
    if (!key) {
      showKeyError('請貼上有效嘅 Google Maps API Key 或 Demo Key。');
      return;
    }
    if (els.rememberKeyCheckbox.checked) {
      localStorage.setItem(STORAGE_APIKEY_KEY, key);
    } else {
      localStorage.removeItem(STORAGE_APIKEY_KEY);
    }
    closeAllModals();
    if (state.mapReady) {
      showToast('已更新金鑰，請重新整理頁面以套用新金鑰');
    } else {
      await initGoogleMap(key);
    }
  });

  els.btnClearKey.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_APIKEY_KEY);
    els.apiKeyInput.value = '';
    showToast('已清除已儲存嘅 API Key');
  });

  // Smart Add Place modal actions (auto-resolve on paste!)
  els.btnConfirmAdd.addEventListener('click', confirmAddPlace);
  els.btnSmartResolve.addEventListener('click', () => void handleSmartResolveInput());
  els.addSmartInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSmartResolveInput();
    }
  });
  els.addSmartInput.addEventListener('paste', () => {
    setTimeout(() => {
      if (/https?:\/\//i.test(els.addSmartInput.value)) {
        void handleSmartResolveInput();
      }
    }, 30);
  });

  // Map toolbar actions
  els.btnResolveFiltered.addEventListener('click', () => void resolveFilteredPlaces());
  els.btnToggleTransit.addEventListener('click', () => {
    if (!state.mapReady || !transitLayer) return;
    state.transitVisible = !state.transitVisible;
    transitLayer.setMap(state.transitVisible ? map : null);
    els.btnToggleTransit.classList.toggle('active', state.transitVisible);
    showToast(state.transitVisible ? '🚇 已開啟鐵路與地鐵路線圖層' : '已關閉鐵路路線圖層');
  });
  els.btnFitBounds.addEventListener('click', fitVisibleMarkers);

  document.querySelectorAll('.mobile-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchMobileView(tab.dataset.view));
  });

  // Mobile manual toggle + auto-hide filters when scrolling down the list
  if (els.btnToggleFilters) {
    els.btnToggleFilters.addEventListener('click', () => {
      const next = !filtersCollapsed;
      if (!next) {
        userManualExpandLockUntil = Date.now() + 900;
      }
      setFiltersCollapsed(next);
    });
  }

  window.addEventListener('scroll', () => {
    if (window.innerWidth > 900) return;
    if (document.body.classList.contains('mobile-map-active')) return;
    if (Date.now() < userManualExpandLockUntil) return;

    const y = window.scrollY || window.pageYOffset || 0;
    const delta = y - lastWindowScrollY;

    if (y <= 24) {
      setFiltersCollapsed(false);
    } else if (delta > 16 && y > 80) {
      setFiltersCollapsed(true);
    } else if (delta < -32) {
      setFiltersCollapsed(false);
    }
    lastWindowScrollY = y;
  }, { passive: true });
}

// ---------- Boot ----------

function boot() {
  populateAddModalSelects();
  renderFilterChips();
  updateProgress();
  renderPlacesList();
  bindEvents();
  void fetchLiveJpyHkdRate(false);

  const savedKey = localStorage.getItem(STORAGE_APIKEY_KEY);
  if (savedKey) {
    void initGoogleMap(savedKey);
  }
}

boot();
