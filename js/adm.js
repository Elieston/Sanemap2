(() => {
  'use strict';

  const DATA_URL = '../data/map.geojson';
  const SECTORS_URL = '../data/regset.geojson';
  const PHP_DELETE_URL = '../php/delete_marker.php';
  const PHP_EDIT_URL = '../php/edit_marker.php';
  const STORAGE_KEY = 'sanemap_adm_changes_v1';
  const MODE_STORAGE_KEY = 'sanemap_adm_mode_v1';
  const DEFAULT_CENTER = [-18.44997, -50.44665];
  const DEFAULT_ZOOM = 14;
  const MAX_LIST_ITEMS = 120;

  const DIAMETER_COLORS = {
    '60': '#0284c7',
    '75': '#0d9488',
    '100': '#7c3aed',
    '150': '#ea580c',
    '200': '#dc2626',
    other: '#475569',
    draft: '#f59e0b'
  };

  // Estado da aplicação
  const state = {
    rawBaseFeatures: [],
    baseRecords: [],
    // Alterações locais persistidas
    createdFeatures: [], // [{ id, feature }]
    editedMap: {},       // { [baseId]: updatedFeature }
    deletedSet: new Set(), // Set<baseId>
    // Registros derivados ativos (base + edições - exclusões + criados)
    activeRecords: [],
    filteredRecords: [],
    sectorsLoaded: false,
    sectorsVisible: false,
    activeDiameter: 'all',
    activeLocation: 'all',
    activeStatus: 'all',
    searchQuery: '',
    selectedId: null,
    mapMode: 'none', // 'none' | 'pick' | 'coords'
    syncMode: 'local', // 'local' | 'php'
    editingTarget: null, // { id, isCreated, feature, wkt } | null
    pendingConfirm: null, // function
    markerById: new Map()
  };

  // Elementos DOM
  const els = {
    map: document.getElementById('map'),
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    sidebarCloseBtn: document.getElementById('sidebarCloseBtn'),
    sidebarOpenBtn: document.getElementById('sidebarOpenBtn'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    mobileSearchBtn: document.getElementById('mobileSearchBtn'),
    statVisible: document.getElementById('statVisible'),
    statTotal: document.getElementById('statTotal'),
    statPending: document.getElementById('statPending'),
    modeDot: document.getElementById('modeDot'),
    syncModeSelect: document.getElementById('syncModeSelect'),
    pendingBar: document.getElementById('pendingBar'),
    pendingBarText: document.getElementById('pendingBarText'),
    discardChangesBtn: document.getElementById('discardChangesBtn'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    diameterFilters: document.getElementById('diameterFilters'),
    locationFilter: document.getElementById('locationFilter'),
    statusFilter: document.getElementById('statusFilter'),
    toggleSectors: document.getElementById('toggleSectors'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    resultsLabel: document.getElementById('resultsLabel'),
    lastUpdatedLabel: document.getElementById('lastUpdatedLabel'),
    resultsList: document.getElementById('resultsList'),
    openNewMarkerBtn: document.getElementById('openNewMarkerBtn'),
    exportGeojsonBtn: document.getElementById('exportGeojsonBtn'),
    fitBoundsBtn: document.getElementById('fitBoundsBtn'),
    locateBtn: document.getElementById('locateBtn'),
    pickModeBtn: document.getElementById('pickModeBtn'),
    coordModeBtn: document.getElementById('coordModeBtn'),
    mapModeBanner: document.getElementById('mapModeBanner'),
    mapModeBannerText: document.getElementById('mapModeBannerText'),
    cancelMapModeBtn: document.getElementById('cancelMapModeBtn'),
    statusBanner: document.getElementById('statusBanner'),
    statusBannerText: document.getElementById('statusBannerText'),
    toast: document.getElementById('toast'),
    markerModal: document.getElementById('markerModal'),
    modalTitle: document.getElementById('modalTitle'),
    modalSubtitle: document.getElementById('modalSubtitle'),
    modalModeNote: document.getElementById('modalModeNote'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    markerForm: document.getElementById('markerForm'),
    inputLat: document.getElementById('inputLat'),
    inputLng: document.getElementById('inputLng'),
    inputEndereco: document.getElementById('inputEndereco'),
    inputRede: document.getElementById('inputRede'),
    inputProfundidade: document.getElementById('inputProfundidade'),
    inputDistancia: document.getElementById('inputDistancia'),
    inputLado: document.getElementById('inputLado'),
    inputObservacoes: document.getElementById('inputObservacoes'),
    useGpsBtn: document.getElementById('useGpsBtn'),
    pickOnMapBtn: document.getElementById('pickOnMapBtn'),
    copyFeatureBtn: document.getElementById('copyFeatureBtn'),
    submitMarkerBtn: document.getElementById('submitMarkerBtn'),
    confirmModal: document.getElementById('confirmModal'),
    confirmTitle: document.getElementById('confirmTitle'),
    confirmSubtitle: document.getElementById('confirmSubtitle'),
    confirmBody: document.getElementById('confirmBody'),
    closeConfirmBtn: document.getElementById('closeConfirmBtn'),
    cancelConfirmBtn: document.getElementById('cancelConfirmBtn'),
    executeConfirmBtn: document.getElementById('executeConfirmBtn')
  };

  // Utilitários
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanText(value) {
    return String(value ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function normalizeText(value) {
    return cleanText(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function classifyDiameter(redeText) {
    const norm = normalizeText(redeText);
    const match = norm.match(/\b(\d{2,3})\s*(?:mm)?\b/);
    if (!match) return 'other';
    const num = Number(match[1]);
    if (num === 60) return '60';
    if (num === 75) return '75';
    if (num === 100) return '100';
    if (num === 150) return '150';
    if (num >= 200) return '200';
    return 'other';
  }

  function classifyLocation(redeText, distanciaText, obsText) {
    const combined = normalizeText(`${redeText} ${distanciaText} ${obsText}`);
    const hasRua = /\brua\b|\basfalto\b|\bpavimento\b/.test(combined);
    const hasCalcada = /\bcalcada\b|\bpasseio\b/.test(combined);
    if (hasCalcada && !hasRua) return 'calcada';
    if (hasRua && !hasCalcada) return 'rua';
    if (hasCalcada) return 'calcada';
    if (hasRua) return 'rua';
    return 'unspecified';
  }

  function formatDateBR(rawDate) {
    const cleaned = cleanText(rawDate);
    if (!cleaned) return '';
    const m = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/);
    if (!m) return cleaned;
    return `${m[3]}/${m[2]}/${m[1]}${m[4] ? ' ' + m[4] : ''}`;
  }

  function getProp(props, ...keys) {
    if (!props || typeof props !== 'object') return '';
    for (const key of keys) {
      if (props[key] !== undefined && props[key] !== null) {
        const cleaned = cleanText(props[key]);
        if (cleaned) return cleaned;
      }
    }
    return '';
  }

  function buildBaseId(feature, seenCounts) {
    const props = feature?.properties || {};
    const wkt = getProp(props, 'WKT');
    const coords = feature?.geometry?.coordinates || [];
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    const endereco = normalizeText(getProp(props, 'endereço', 'endereco'));
    const baseKey = wkt
      ? `wkt:${wkt}`
      : `pos:${Number.isFinite(lat) ? lat.toFixed(6) : 'x'},${Number.isFinite(lng) ? lng.toFixed(6) : 'x'}|${endereco}`;
    const count = (seenCounts.get(baseKey) || 0) + 1;
    seenCounts.set(baseKey, count);
    return count === 1 ? baseKey : `${baseKey}#${count}`;
  }

  function parseFeature(feature, id, status = 'base', rawIndex = -1) {
    const coords = feature?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

    const props = feature.properties || {};
    const endereco = getProp(props, 'endereço', 'endereco') || 'Sem endereço informado';
    const rede = getProp(props, 'rede(tipo)', 'rede', 'tipo') || 'Não informado';
    const profundidade = getProp(props, 'profundidade');
    const distancia = getProp(props, 'distância', 'distancia');
    const lado = getProp(props, 'lado');
    const observacoes = getProp(props, 'observações', 'observacoes');
    const dataInclusao = getProp(props, 'data de inclusão', 'data');
    const wkt = getProp(props, 'WKT');

    const diameterKey = classifyDiameter(rede);
    const locationKey = classifyLocation(rede, distancia, observacoes);

    return {
      id,
      rawIndex,
      status, // 'base' | 'created' | 'edited'
      lat,
      lng,
      rawLat: coords[1],
      rawLng: coords[0],
      endereco,
      rede,
      profundidade,
      distancia,
      lado,
      observacoes,
      dataInclusao,
      dataBR: formatDateBR(dataInclusao),
      wkt,
      diameterKey,
      locationKey,
      color: status === 'created' ? DIAMETER_COLORS.draft : DIAMETER_COLORS[diameterKey],
      searchIndex: normalizeText(
        `${endereco} ${rede} ${profundidade} ${distancia} ${lado} ${observacoes} ${dataInclusao} ${lat.toFixed(6)} ${lng.toFixed(6)}`
      ),
      feature
    };
  }

  let toastTimer = null;
  function showToast(message, duration = 3200) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, duration);
  }

  function setStatus(message, isError = false, visible = true) {
    if (!visible) {
      els.statusBanner.classList.add('hidden');
      return;
    }
    els.statusBanner.classList.remove('hidden');
    els.statusBanner.classList.toggle('error', isError);
    els.statusBannerText.textContent = message;
    const spinner = els.statusBanner.querySelector('.spinner');
    if (spinner) spinner.classList.toggle('hidden', isError);
  }

  // Persistência local (localStorage)
  function loadLocalChanges() {
    try {
      const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
      if (savedMode === 'php' || savedMode === 'local') {
        state.syncMode = savedMode;
        els.syncModeSelect.value = savedMode;
      }

      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      state.createdFeatures = Array.isArray(raw.created) ? raw.created : [];
      state.editedMap = raw.edited && typeof raw.edited === 'object' ? raw.edited : {};
      state.deletedSet = new Set(Array.isArray(raw.deleted) ? raw.deleted : []);
    } catch {
      state.createdFeatures = [];
      state.editedMap = {};
      state.deletedSet = new Set();
    }
    updateModeUI();
  }

  function saveLocalChanges() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          created: state.createdFeatures,
          edited: state.editedMap,
          deleted: [...state.deletedSet]
        })
      );
    } catch {
      showToast('Não foi possível salvar no armazenamento local do navegador.');
    }
  }

  function updateModeUI() {
    const isPhp = state.syncMode === 'php';
    els.modeDot.classList.toggle('php', isPhp);
    if (isPhp) {
      els.modalModeNote.innerHTML =
        '<strong>Modo Servidor PHP:</strong> edições (registros com <code>WKT</code>) e exclusões tentam atualizar <code>data/map.geojson</code> via <code>php/</code>. Novas marcações ficam locais para exportação (não há endpoint de inclusão ativo).';
    } else {
      els.modalModeNote.innerHTML =
        '<strong>Modo Local (GeoJSON):</strong> inclusões, edições e exclusões ficam salvas neste navegador. Clique em <strong>Exportar</strong> para baixar o <code>map.geojson</code> atualizado.';
    }
  }

  // Inicialização do mapa
  const map = L.map('map', {
    center: DEFAULT_CENTER,
    zoom: DEFAULT_ZOOM,
    zoomControl: false,
    preferCanvas: true
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 20,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  });

  const lightLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OSM</a> © <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>'
  });

  const satelliteLayer = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      attribution: 'Tiles © Esri'
    }
  );

  streetLayer.addTo(map);

  L.control.layers(
    {
      'Mapa (Ruas)': streetLayer,
      'Mapa Claro': lightLayer,
      'Satélite': satelliteLayer
    },
    null,
    { position: 'topright', collapsed: true }
  ).addTo(map);

  const clusterGroup = L.markerClusterGroup({
    chunkedLoading: true,
    maxClusterRadius: 46,
    disableClusteringAtZoom: 18,
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true
  }).addTo(map);

  const sectorsOverlayLayer = L.layerGroup();
  let userLocationMarker = null;
  let userAccuracyCircle = null;

  // Ícones
  const iconCache = new Map();
  function getPinIcon(color, status = 'base') {
    const key = `${color}_${status}`;
    if (iconCache.has(key)) return iconCache.get(key);
    const modClass =
      status === 'created' ? ' draft' : status === 'edited' ? ' edited' : '';
    const icon = L.divIcon({
      className: 'sanemap-pin',
      html: `<div class="pin-body${modClass}" style="background:${color}"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 24],
      popupAnchor: [0, -24]
    });
    iconCache.set(key, icon);
    return icon;
  }

  // Recompõe a lista ativa a partir do GeoJSON base + alterações locais
  function rebuildActiveRecords() {
    const records = [];

    for (const item of state.createdFeatures) {
      const parsed = parseFeature(item.feature, item.id, 'created');
      if (parsed) records.push(parsed);
    }

    for (const base of state.baseRecords) {
      if (state.deletedSet.has(base.id)) continue;
      const editedFeature = state.editedMap[base.id];
      if (editedFeature) {
        const parsed = parseFeature(editedFeature, base.id, 'edited', base.rawIndex);
        if (parsed) records.push(parsed);
      } else {
        records.push(base);
      }
    }

    state.activeRecords = records;
  }

  // Popup HTML seguro com ações administrativas
  function buildPopupHtml(record) {
    const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${record.lat},${record.lng}`;
    const wazeUrl = `https://waze.com/ul?ll=${record.lat},${record.lng}&navigate=yes`;
    const coordsText = `${record.lat.toFixed(6)}, ${record.lng.toFixed(6)}`;

    const metrics = [];
    if (record.profundidade) {
      metrics.push(`
        <div class="popup-metric">
          <span class="popup-metric-label">Profundidade</span>
          <span class="popup-metric-value">${escapeHtml(record.profundidade)}</span>
        </div>
      `);
    }
    if (record.distancia) {
      metrics.push(`
        <div class="popup-metric">
          <span class="popup-metric-label">Distância</span>
          <span class="popup-metric-value">${escapeHtml(record.distancia)}</span>
        </div>
      `);
    }
    if (record.lado) {
      metrics.push(`
        <div class="popup-metric">
          <span class="popup-metric-label">Lado</span>
          <span class="popup-metric-value">${escapeHtml(record.lado)}</span>
        </div>
      `);
    }
    if (record.dataBR) {
      metrics.push(`
        <div class="popup-metric">
          <span class="popup-metric-label">Inclusão</span>
          <span class="popup-metric-value">${escapeHtml(record.dataBR)}</span>
        </div>
      `);
    }

    const statusBadge =
      record.status === 'created'
        ? '<span class="badge badge-draft">Nova (local)</span>'
        : record.status === 'edited'
          ? '<span class="badge badge-edited">Editada (local)</span>'
          : '';

    return `
      <div class="popup-card">
        <div class="popup-header">
          <h3 class="popup-title">${escapeHtml(record.endereco)}</h3>
          <div class="popup-badges">
            <span class="badge" style="background:${record.color}">${escapeHtml(record.rede)}</span>
            ${statusBadge}
          </div>
        </div>
        ${metrics.length ? `<div class="popup-grid">${metrics.join('')}</div>` : ''}
        ${record.observacoes ? `<div class="popup-note">${escapeHtml(record.observacoes)}</div>` : ''}
        <div class="popup-meta">
          <span>${coordsText}</span>
          <button type="button" class="text-btn js-copy-coords" data-coords="${coordsText}">Copiar</button>
        </div>
        <div class="popup-actions">
          <a class="popup-btn primary" href="${gmapsUrl}" target="_blank" rel="noopener">Google Maps</a>
          <a class="popup-btn" href="${wazeUrl}" target="_blank" rel="noopener">Waze</a>
        </div>
        <div class="popup-actions">
          <button type="button" class="popup-btn edit js-edit-marker" data-id="${escapeHtml(record.id)}">Editar</button>
          <button type="button" class="popup-btn danger js-delete-marker" data-id="${escapeHtml(record.id)}">Excluir</button>
        </div>
      </div>
    `;
  }

  // Enquadramento inteligente
  function computeSmartBounds(records) {
    if (!records.length) return null;
    if (records.length <= 5) {
      return L.latLngBounds(records.map((r) => [r.lat, r.lng]));
    }
    const sortedLats = records.map((r) => r.lat).sort((a, b) => a - b);
    const sortedLngs = records.map((r) => r.lng).sort((a, b) => a - b);
    const medianLat = sortedLats[Math.floor(sortedLats.length / 2)];
    const medianLng = sortedLngs[Math.floor(sortedLngs.length / 2)];

    const core = records.filter(
      (r) => Math.abs(r.lat - medianLat) < 0.25 && Math.abs(r.lng - medianLng) < 0.25
    );
    const target = core.length >= 10 ? core : records;
    return L.latLngBounds(target.map((r) => [r.lat, r.lng]));
  }

  function fitToRecords(records, smart = false) {
    const bounds = smart
      ? computeSmartBounds(records)
      : records.length
        ? L.latLngBounds(records.map((r) => [r.lat, r.lng]))
        : null;

    if (!bounds || !bounds.isValid()) {
      map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
      return;
    }

    const desktopSidebarOpen =
      window.innerWidth >= 900 && !els.sidebar.classList.contains('collapsed');

    map.fitBounds(bounds, {
      paddingTopLeft: [desktopSidebarOpen ? 396 : 24, 24],
      paddingBottomRight: [24, 24],
      maxZoom: 17
    });
  }

  // Filtros e renderização
  function getPendingCounts() {
    const created = state.createdFeatures.length;
    const edited = Object.keys(state.editedMap).length;
    const deleted = state.deletedSet.size;
    return { created, edited, deleted, total: created + edited + deleted };
  }

  function applyFilters() {
    const queryTokens = normalizeText(state.searchQuery).split(' ').filter(Boolean);

    state.filteredRecords = state.activeRecords.filter((r) => {
      if (state.activeDiameter !== 'all' && r.diameterKey !== state.activeDiameter) return false;
      if (state.activeLocation !== 'all' && r.locationKey !== state.activeLocation) return false;
      if (state.activeStatus === 'pending' && r.status === 'base') return false;
      if (state.activeStatus === 'no-date' && r.dataInclusao) return false;
      if (state.activeStatus === 'with-wkt' && !r.wkt) return false;
      if (queryTokens.length) {
        return queryTokens.every((token) => r.searchIndex.includes(token));
      }
      return true;
    });

    const hasActiveFilters =
      state.activeDiameter !== 'all' ||
      state.activeLocation !== 'all' ||
      state.activeStatus !== 'all' ||
      Boolean(state.searchQuery.trim());
    els.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilters);
    els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);

    renderMarkers();
    renderStats();
    renderResultsList();
  }

  function renderStats() {
    const pending = getPendingCounts();
    els.statVisible.textContent = state.filteredRecords.length.toLocaleString('pt-BR');
    els.statTotal.textContent = state.activeRecords.length.toLocaleString('pt-BR');
    els.statPending.textContent = pending.total.toLocaleString('pt-BR');

    els.pendingBar.classList.toggle('hidden', pending.total === 0);
    if (pending.total > 0) {
      const parts = [];
      if (pending.created) parts.push(`+${pending.created} nova(s)`);
      if (pending.edited) parts.push(`~${pending.edited} edit.`);
      if (pending.deleted) parts.push(`-${pending.deleted} excl.`);
      els.pendingBarText.textContent = `Local: ${parts.join(' · ')}`;
    }
  }

  function renderMarkers() {
    clusterGroup.clearLayers();
    state.markerById.clear();

    const markers = [];
    for (const record of state.filteredRecords) {
      const marker = L.marker([record.lat, record.lng], {
        icon: getPinIcon(record.color, record.status),
        title: record.endereco,
        riseOnHover: true
      });
      marker.bindPopup(() => buildPopupHtml(record), { maxWidth: 320 });
      marker.on('click', () => {
        state.selectedId = record.id;
        highlightSelectedListItem();
      });
      state.markerById.set(record.id, marker);
      markers.push(marker);
    }

    clusterGroup.addLayers(markers);
  }

  function highlightSelectedListItem() {
    const items = els.resultsList.querySelectorAll('.result-item');
    items.forEach((el) => {
      el.classList.toggle('active', el.dataset.id === state.selectedId);
    });
  }

  function renderResultsList() {
    const total = state.filteredRecords.length;
    els.resultsLabel.textContent = `Resultados (${total.toLocaleString('pt-BR')})`;

    if (!total) {
      els.resultsList.innerHTML =
        '<div class="empty-state">Nenhuma marcação encontrada com os filtros atuais.</div>';
      return;
    }

    const statusOrder = { created: 0, edited: 1, base: 2 };
    const sorted = [...state.filteredRecords].sort((a, b) => {
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }
      if (a.dataInclusao && b.dataInclusao) return b.dataInclusao.localeCompare(a.dataInclusao);
      if (a.dataInclusao) return -1;
      if (b.dataInclusao) return 1;
      return 0;
    });

    const visible = sorted.slice(0, MAX_LIST_ITEMS);
    const html = visible
      .map((r) => {
        const metaParts = [];
        if (r.profundidade) metaParts.push(`Prof.: ${escapeHtml(r.profundidade)}`);
        if (r.lado) metaParts.push(`Lado: ${escapeHtml(r.lado)}`);
        if (r.dataBR) metaParts.push(escapeHtml(r.dataBR.split(' ')[0]));

        const badgeClass =
          r.status === 'created'
            ? 'badge-draft'
            : r.status === 'edited'
              ? 'badge-edited'
              : '';
        const badgeText =
          r.status === 'created' ? 'Nova' : r.status === 'edited' ? 'Editada' : r.rede;
        const badgeStyle =
          r.status === 'base' ? `background:${r.color}` : '';

        return `
          <button type="button" class="result-item${r.id === state.selectedId ? ' active' : ''}" data-id="${escapeHtml(r.id)}" role="listitem">
            <div class="result-item-top">
              <span class="result-title">${escapeHtml(r.endereco)}</span>
              <span class="badge ${badgeClass}" style="${badgeStyle}">${escapeHtml(badgeText)}</span>
            </div>
            ${metaParts.length ? `<div class="result-meta">${metaParts.map((m) => `<span>${m}</span>`).join('')}</div>` : ''}
          </button>
        `;
      })
      .join('');

    const moreHint =
      total > MAX_LIST_ITEMS
        ? `<div class="results-more-hint">Exibindo os ${MAX_LIST_ITEMS} registros mais recentes de ${total.toLocaleString('pt-BR')}. Use a busca para filtrar.</div>`
        : '';

    els.resultsList.innerHTML = html + moreHint;
  }

  function focusRecord(id) {
    const record = state.filteredRecords.find((r) => r.id === id);
    const marker = state.markerById.get(id);
    if (!record || !marker) return;

    state.selectedId = id;
    highlightSelectedListItem();
    closeMobileSidebar();

    clusterGroup.zoomToShowLayer(marker, () => {
      map.flyTo([record.lat, record.lng], Math.max(map.getZoom(), 18), { duration: 0.45 });
      setTimeout(() => marker.openPopup(), 250);
    });
  }

  // Carregamento do GeoJSON
  async function loadMapData() {
    setStatus('Carregando marcações de data/map.geojson...');
    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ao carregar ${DATA_URL}`);
      }
      const data = await response.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      const seenCounts = new Map();

      state.rawBaseFeatures = features;
      state.baseRecords = features
        .map((feature, index) => {
          const id = buildBaseId(feature, seenCounts);
          return parseFeature(feature, id, 'base', index);
        })
        .filter(Boolean);

      rebuildActiveRecords();

      const dates = state.baseRecords
        .map((r) => r.dataInclusao)
        .filter(Boolean)
        .sort();
      if (dates.length) {
        const latest = formatDateBR(dates[dates.length - 1]).split(' ')[0];
        els.lastUpdatedLabel.textContent = `Atualizado: ${latest}`;
      }

      applyFilters();
      fitToRecords(state.activeRecords, true);
      setStatus('', false, false);
      showToast(`${state.activeRecords.length.toLocaleString('pt-BR')} marcações carregadas.`);
    } catch (err) {
      console.error('Erro ao carregar map.geojson:', err);
      const isFileProtocol = window.location.protocol === 'file:';
      const msg = isFileProtocol
        ? 'Abra via servidor HTTP ou GitHub Pages (file:// bloqueia fetch de map.geojson).'
        : 'Não foi possível carregar data/map.geojson. Verifique se o arquivo existe no repositório.';
      setStatus(msg, true, true);
      els.resultsList.innerHTML = `<div class="empty-state">${escapeHtml(msg)}</div>`;
      renderStats();
    }
  }

  // Sobreposição opcional dos setores (regset.geojson)
  async function toggleSectorsOverlay(enabled) {
    state.sectorsVisible = enabled;
    if (!enabled) {
      map.removeLayer(sectorsOverlayLayer);
      return;
    }

    if (!state.sectorsLoaded) {
      try {
        const response = await fetch(SECTORS_URL, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();

        const palette = ['#0284c7', '#0d9488', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#2563eb'];
        L.geoJSON(data, {
          style: (feature) => {
            const name = getProp(feature?.properties, 'endereço', 'endereco');
            let hash = 0;
            for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
            const color = palette[hash % palette.length];
            return {
              color,
              weight: 2,
              opacity: 0.9,
              fillColor: color,
              fillOpacity: 0.14
            };
          },
          onEachFeature: (feature, layer) => {
            const nome = getProp(feature?.properties, 'endereço', 'endereco') || 'Setor';
            const obs = getProp(feature?.properties, 'observações', 'observacoes');
            layer.bindTooltip(escapeHtml(nome), { sticky: true });
            layer.bindPopup(`
              <div class="popup-card">
                <div class="popup-header">
                  <h3 class="popup-title">${escapeHtml(nome)}</h3>
                  <div class="popup-badges"><span class="badge" style="background:#0d9488">Setor / Registro</span></div>
                </div>
                ${obs ? `<div class="popup-note">${escapeHtml(obs)}</div>` : ''}
                <div class="popup-actions">
                  <a class="popup-btn primary" href="../regset.html">Abrir tela de setores</a>
                </div>
              </div>
            `);
          }
        }).addTo(sectorsOverlayLayer);

        state.sectorsLoaded = true;
      } catch (err) {
        console.error('Erro ao carregar setores:', err);
        els.toggleSectors.checked = false;
        showToast('Não foi possível carregar os setores (regset.geojson).');
        return;
      }
    }

    sectorsOverlayLayer.addTo(map);
  }

  // Geolocalização
  function requestUserLocation(flyToUser = true) {
    if (!('geolocation' in navigator)) {
      showToast('Seu navegador não suporta geolocalização.');
      return;
    }

    els.locateBtn.classList.add('active');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        els.locateBtn.classList.remove('active');
        const { latitude, longitude, accuracy } = pos.coords;
        const latlng = [latitude, longitude];

        if (userLocationMarker) {
          userLocationMarker.setLatLng(latlng);
          userAccuracyCircle.setLatLng(latlng).setRadius(accuracy || 20);
        } else {
          userAccuracyCircle = L.circle(latlng, {
            radius: accuracy || 20,
            color: '#2563eb',
            weight: 1,
            fillColor: '#3b82f6',
            fillOpacity: 0.12
          }).addTo(map);

          userLocationMarker = L.marker(latlng, {
            icon: L.divIcon({
              className: '',
              html: '<div class="user-gps-dot"></div>',
              iconSize: [18, 18],
              iconAnchor: [9, 9]
            }),
            title: 'Sua localização'
          }).addTo(map);
        }

        if (flyToUser) {
          map.flyTo(latlng, Math.max(map.getZoom(), 16), { duration: 0.6 });
        }
      },
      (err) => {
        els.locateBtn.classList.remove('active');
        if (flyToUser) {
          const msg =
            err.code === 1
              ? 'Permissão de localização negada.'
              : 'Não foi possível obter sua localização agora.';
          showToast(msg);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  // Modos do mapa ('none' | 'pick' | 'coords')
  function setMapMode(mode) {
    state.mapMode = mode;
    const isPick = mode === 'pick';
    const isCoords = mode === 'coords';

    els.pickModeBtn.classList.toggle('active', isPick);
    els.pickModeBtn.setAttribute('aria-pressed', String(isPick));
    els.coordModeBtn.classList.toggle('active', isCoords);
    els.coordModeBtn.setAttribute('aria-pressed', String(isCoords));

    els.map.classList.toggle('pick-cursor', mode !== 'none');
    els.mapModeBanner.classList.toggle('hidden', mode === 'none');

    if (isPick) {
      els.mapModeBannerText.textContent =
        state.editingTarget
          ? 'Clique no mapa para definir a nova posição da marcação em edição'
          : 'Clique em qualquer ponto do mapa para inserir uma marcação';
    } else if (isCoords) {
      els.mapModeBannerText.textContent =
        'Clique no mapa para consultar e copiar coordenadas';
    }
  }

  // Modal Criar / Editar
  function openCreateModal(lat = null, lng = null) {
    state.editingTarget = null;
    setMapMode('none');
    closeMobileSidebar();

    els.modalTitle.textContent = 'Nova marcação';
    els.modalSubtitle.textContent = 'Adicione um novo ponto de rede ao painel administrativo.';
    els.submitMarkerBtn.textContent = 'Salvar marcação';
    els.markerForm.reset();

    if (lat !== null && lng !== null) {
      els.inputLat.value = Number(lat).toFixed(6);
      els.inputLng.value = Number(lng).toFixed(6);
    }

    updateModeUI();
    els.markerModal.classList.remove('hidden');
    setTimeout(() => {
      if (els.inputLat.value && els.inputLng.value) els.inputEndereco.focus();
      else els.inputLat.focus();
    }, 50);
  }

  function openEditModal(record) {
    state.editingTarget = {
      id: record.id,
      isCreated: record.status === 'created',
      feature: record.feature,
      wkt: record.wkt,
      enderecoOriginal: record.endereco
    };
    setMapMode('none');
    closeMobileSidebar();
    map.closePopup();

    els.modalTitle.textContent = 'Editar marcação';
    els.modalSubtitle.textContent = record.wkt
      ? 'Compatível com edição direta via PHP ou exportação GeoJSON.'
      : 'Registro sem campo WKT: a edição é salva localmente para exportação.';
    els.submitMarkerBtn.textContent = 'Salvar alterações';

    els.inputLat.value = record.lat.toFixed(6);
    els.inputLng.value = record.lng.toFixed(6);
    els.inputEndereco.value = record.endereco === 'Sem endereço informado' ? '' : record.endereco;
    els.inputRede.value = record.rede === 'Não informado' ? '' : record.rede;
    els.inputProfundidade.value = record.profundidade || '';
    els.inputDistancia.value = record.distancia || '';
    els.inputLado.value = record.lado || '';
    els.inputObservacoes.value = record.observacoes || '';

    updateModeUI();
    els.markerModal.classList.remove('hidden');
    setTimeout(() => els.inputEndereco.focus(), 50);
  }

  function closeMarkerModal() {
    els.markerModal.classList.add('hidden');
  }

  // Modal de confirmação
  function openConfirmModal({ title, subtitle, bodyHtml, confirmLabel, onConfirm }) {
    els.confirmTitle.textContent = title;
    els.confirmSubtitle.textContent = subtitle;
    els.confirmBody.innerHTML = bodyHtml;
    els.executeConfirmBtn.textContent = confirmLabel;
    state.pendingConfirm = onConfirm;
    els.confirmModal.classList.remove('hidden');
  }

  function closeConfirmModal() {
    els.confirmModal.classList.add('hidden');
    state.pendingConfirm = null;
  }

  function buildFeatureFromForm(existingFeature = null) {
    const lat = Number(els.inputLat.value);
    const lng = Number(els.inputLng.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const baseProps = existingFeature?.properties
      ? { ...existingFeature.properties }
      : {
          'data de inclusão': timestamp,
          identificador: ''
        };

    baseProps['endereço'] = cleanText(els.inputEndereco.value);
    baseProps['rede(tipo)'] = cleanText(els.inputRede.value) || '60mm';
    baseProps.profundidade = cleanText(els.inputProfundidade.value);
    baseProps['distância'] = cleanText(els.inputDistancia.value);
    baseProps.lado = cleanText(els.inputLado.value);
    baseProps['observações'] = cleanText(els.inputObservacoes.value);

    return {
      type: 'Feature',
      properties: baseProps,
      geometry: {
        type: 'Point',
        coordinates: [lng, lat]
      }
    };
  }

  // Persistência remota opcional (PHP)
  async function editMarkerPhp(feature, wkt) {
    const props = feature.properties;
    const body = new URLSearchParams({
      endereco: props['endereço'] || '',
      rede: props['rede(tipo)'] || '',
      profundidade: props.profundidade || '',
      distancia: props['distância'] || '',
      lado: props.lado || '',
      observacoes: props['observações'] || '',
      wkt
    });

    const response = await fetch(PHP_EDIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Servidor não executou PHP (resposta inválida). Use o modo Local.');
    }
    if (!json.success) {
      throw new Error(json.message || 'Falha ao editar marcação no servidor.');
    }
    return json;
  }

  async function deleteMarkerPhp(lat, lon) {
    const url = `${PHP_DELETE_URL}?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
    const response = await fetch(url, { method: 'GET', cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Servidor não executou PHP (resposta inválida). Use o modo Local.');
    }
    if (!json.success) {
      throw new Error(json.message || 'Falha ao excluir marcação no servidor.');
    }
    return json;
  }

  // Ações CRUD
  async function handleFormSubmit(e) {
    e.preventDefault();
    const editing = state.editingTarget;
    const feature = buildFeatureFromForm(editing?.feature || null);
    if (!feature) {
      showToast('Informe latitude e longitude válidas.');
      return;
    }

    // Criação de novo registro
    if (!editing) {
      const id = `created_${Date.now()}`;
      state.createdFeatures.unshift({ id, feature });
      saveLocalChanges();
      state.editingTarget = null;
      els.markerForm.reset();
      closeMarkerModal();
      rebuildActiveRecords();
      applyFilters();
      focusRecord(id);
      showToast('Marcação adicionada localmente! Use "Exportar" para atualizar o map.geojson.');
      return;
    }

    // Edição de registro criado localmente
    if (editing.isCreated) {
      const idx = state.createdFeatures.findIndex((item) => item.id === editing.id);
      if (idx !== -1) state.createdFeatures[idx].feature = feature;
      saveLocalChanges();
      state.editingTarget = null;
      closeMarkerModal();
      rebuildActiveRecords();
      applyFilters();
      focusRecord(editing.id);
      showToast('Marcação atualizada.');
      return;
    }

    // Edição de registro existente do map.geojson
    if (state.syncMode === 'php' && editing.wkt) {
      els.submitMarkerBtn.disabled = true;
      els.submitMarkerBtn.textContent = 'Salvando...';
      try {
        const res = await editMarkerPhp(feature, editing.wkt);
        const baseRec = state.baseRecords.find((r) => r.id === editing.id);
        if (baseRec && baseRec.rawIndex >= 0) {
          state.rawBaseFeatures[baseRec.rawIndex] = feature;
          const updated = parseFeature(feature, baseRec.id, 'base', baseRec.rawIndex);
          if (updated) Object.assign(baseRec, updated);
        }
        delete state.editedMap[editing.id];
        saveLocalChanges();
        state.editingTarget = null;
        closeMarkerModal();
        rebuildActiveRecords();
        applyFilters();
        focusRecord(editing.id);
        showToast(res.message || 'Marcação editada no servidor PHP!');
      } catch (err) {
        console.error('Erro PHP ao editar:', err);
        showToast(err.message || 'Erro ao salvar no servidor PHP.', 4500);
      } finally {
        els.submitMarkerBtn.disabled = false;
        els.submitMarkerBtn.textContent = 'Salvar alterações';
      }
      return;
    }

    state.editedMap[editing.id] = feature;
    saveLocalChanges();
    const id = editing.id;
    state.editingTarget = null;
    closeMarkerModal();
    rebuildActiveRecords();
    applyFilters();
    focusRecord(id);
    if (state.syncMode === 'php' && !editing.wkt) {
      showToast('Sem campo WKT: edição salva localmente. Exporte o map.geojson.', 4200);
    } else {
      showToast('Edição salva localmente! Use "Exportar" para gerar o map.geojson.');
    }
  }

  function requestDeleteMarker(record) {
    const isCreated = record.status === 'created';
    const usePhp = state.syncMode === 'php' && !isCreated;
    const subtitle = isCreated
      ? 'Este registro foi adicionado localmente e será removido.'
      : usePhp
        ? 'Esta exclusão será enviada para ../php/delete_marker.php no servidor.'
        : 'O registro será removido localmente e omitido ao exportar o map.geojson.';

    openConfirmModal({
      title: 'Excluir marcação?',
      subtitle,
      bodyHtml: `<strong>${escapeHtml(record.endereco)}</strong><span>${escapeHtml(record.rede)} · ${record.lat.toFixed(6)}, ${record.lng.toFixed(6)}</span>`,
      confirmLabel: 'Excluir',
      onConfirm: async () => {
        if (isCreated) {
          state.createdFeatures = state.createdFeatures.filter((item) => item.id !== record.id);
          saveLocalChanges();
          map.closePopup();
          closeConfirmModal();
          rebuildActiveRecords();
          applyFilters();
          showToast('Marcação local excluída.');
          return;
        }

        if (usePhp) {
          els.executeConfirmBtn.disabled = true;
          els.executeConfirmBtn.textContent = 'Excluindo...';
          try {
            const res = await deleteMarkerPhp(record.rawLat, record.rawLng);
            state.deletedSet.add(record.id);
            delete state.editedMap[record.id];
            saveLocalChanges();
            map.closePopup();
            closeConfirmModal();
            rebuildActiveRecords();
            applyFilters();
            showToast(res.message || 'Marcação excluída do servidor!');
          } catch (err) {
            console.error('Erro PHP ao excluir:', err);
            showToast(err.message || 'Erro ao excluir no servidor PHP.', 4500);
          } finally {
            els.executeConfirmBtn.disabled = false;
            els.executeConfirmBtn.textContent = 'Excluir';
          }
          return;
        }

        state.deletedSet.add(record.id);
        delete state.editedMap[record.id];
        saveLocalChanges();
        map.closePopup();
        closeConfirmModal();
        rebuildActiveRecords();
        applyFilters();
        showToast('Marcação marcada para exclusão. Use "Exportar" para salvar o map.geojson.');
      }
    });
  }

  // Exportação GeoJSON consolidada
  function exportGeoJson() {
    const mergedFeatures = [];

    for (const item of state.createdFeatures) {
      mergedFeatures.push(item.feature);
    }

    for (const base of state.baseRecords) {
      if (state.deletedSet.has(base.id)) continue;
      const edited = state.editedMap[base.id];
      mergedFeatures.push(edited || state.rawBaseFeatures[base.rawIndex]);
    }

    const collection = {
      type: 'FeatureCollection',
      features: mergedFeatures
    };

    const blob = new Blob([JSON.stringify(collection, null, 2)], {
      type: 'application/geo+json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'map.geojson';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    const pending = getPendingCounts();
    const info = pending.total ? ` (${pending.total} alteração(ões) aplicada(s))` : '';
    showToast(`Arquivo map.geojson baixado${info}!`);
  }

  // Sidebar responsiva
  function openMobileSidebar() {
    els.sidebar.classList.add('mobile-open');
    els.sidebarBackdrop.classList.add('open');
    els.mobileMenuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove('mobile-open');
    els.sidebarBackdrop.classList.remove('open');
    els.mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  // Listeners
  els.sidebarCloseBtn.addEventListener('click', () => {
    if (window.innerWidth < 900) closeMobileSidebar();
    else {
      els.sidebar.classList.add('collapsed');
      els.sidebarOpenBtn.classList.remove('hidden');
    }
  });

  els.sidebarOpenBtn.addEventListener('click', () => {
    els.sidebar.classList.remove('collapsed');
    els.sidebarOpenBtn.classList.add('hidden');
  });

  els.mobileMenuBtn.addEventListener('click', openMobileSidebar);
  els.sidebarBackdrop.addEventListener('click', closeMobileSidebar);
  els.mobileSearchBtn.addEventListener('click', () => {
    openMobileSidebar();
    setTimeout(() => els.searchInput.focus(), 180);
  });

  els.syncModeSelect.addEventListener('change', () => {
    state.syncMode = els.syncModeSelect.value;
    try {
      localStorage.setItem(MODE_STORAGE_KEY, state.syncMode);
    } catch {
      // ignora erro de storage
    }
    updateModeUI();
    showToast(
      state.syncMode === 'php'
        ? 'Modo Servidor PHP ativado.'
        : 'Modo Local (Exportar GeoJSON) ativado.'
    );
  });

  els.discardChangesBtn.addEventListener('click', () => {
    const pending = getPendingCounts();
    if (!pending.total) return;
    openConfirmModal({
      title: 'Descartar alterações locais?',
      subtitle: 'O mapa voltará exatamente ao conteúdo atual de data/map.geojson.',
      bodyHtml: `<strong>${pending.total} alteração(ões) pendente(s)</strong><span>+${pending.created} nova(s) · ~${pending.edited} editada(s) · -${pending.deleted} excluída(s)</span>`,
      confirmLabel: 'Descartar tudo',
      onConfirm: () => {
        state.createdFeatures = [];
        state.editedMap = {};
        state.deletedSet = new Set();
        saveLocalChanges();
        closeConfirmModal();
        rebuildActiveRecords();
        applyFilters();
        showToast('Alterações locais descartadas.');
      }
    });
  });

  let searchDebounce = null;
  els.searchInput.addEventListener('input', () => {
    state.searchQuery = els.searchInput.value;
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(applyFilters, 140);
  });

  els.clearSearchBtn.addEventListener('click', () => {
    els.searchInput.value = '';
    state.searchQuery = '';
    applyFilters();
    els.searchInput.focus();
  });

  els.diameterFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.activeDiameter = btn.dataset.diameter;
    els.diameterFilters.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c === btn);
    });
    applyFilters();
  });

  els.locationFilter.addEventListener('change', () => {
    state.activeLocation = els.locationFilter.value;
    applyFilters();
  });

  els.statusFilter.addEventListener('change', () => {
    state.activeStatus = els.statusFilter.value;
    applyFilters();
  });

  els.toggleSectors.addEventListener('change', () => {
    toggleSectorsOverlay(els.toggleSectors.checked);
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.searchQuery = '';
    state.activeDiameter = 'all';
    state.activeLocation = 'all';
    state.activeStatus = 'all';
    els.searchInput.value = '';
    els.locationFilter.value = 'all';
    els.statusFilter.value = 'all';
    els.diameterFilters.querySelectorAll('.chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.diameter === 'all');
    });
    applyFilters();
  });

  els.resultsList.addEventListener('click', (e) => {
    const item = e.target.closest('.result-item');
    if (!item) return;
    focusRecord(item.dataset.id);
  });

  els.fitBoundsBtn.addEventListener('click', () => {
    const target = state.filteredRecords.length ? state.filteredRecords : state.activeRecords;
    const isFiltering =
      state.activeDiameter !== 'all' ||
      state.activeLocation !== 'all' ||
      state.activeStatus !== 'all' ||
      Boolean(state.searchQuery.trim());
    fitToRecords(target, !isFiltering);
  });

  els.locateBtn.addEventListener('click', () => requestUserLocation(true));

  els.pickModeBtn.addEventListener('click', () => {
    state.editingTarget = null;
    setMapMode(state.mapMode === 'pick' ? 'none' : 'pick');
  });

  els.coordModeBtn.addEventListener('click', () => {
    setMapMode(state.mapMode === 'coords' ? 'none' : 'coords');
  });

  els.cancelMapModeBtn.addEventListener('click', () => {
    if (state.editingTarget && state.mapMode === 'pick') {
      setMapMode('none');
      els.markerModal.classList.remove('hidden');
      return;
    }
    setMapMode('none');
  });

  map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    if (state.mapMode === 'pick') {
      if (state.editingTarget) {
        els.inputLat.value = lat.toFixed(6);
        els.inputLng.value = lng.toFixed(6);
        setMapMode('none');
        els.markerModal.classList.remove('hidden');
        showToast('Nova posição definida no formulário.');
      } else {
        openCreateModal(lat, lng);
      }
      return;
    }

    if (state.mapMode === 'coords') {
      const coordsText = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      L.popup({ maxWidth: 260 })
        .setLatLng(e.latlng)
        .setContent(`
          <div class="coord-popup">
            <p class="coord-popup-title">Coordenadas do ponto</p>
            <p class="coord-popup-value">${coordsText}</p>
            <div class="popup-actions">
              <button type="button" class="popup-btn js-copy-coords" data-coords="${coordsText}">Copiar</button>
              <button type="button" class="popup-btn primary js-new-at-coords" data-lat="${lat}" data-lng="${lng}">Nova marcação</button>
            </div>
          </div>
        `)
        .openOn(map);
    }
  });

  map.on('contextmenu', (e) => {
    openCreateModal(e.latlng.lat, e.latlng.lng);
  });

  els.openNewMarkerBtn.addEventListener('click', () => {
    const c = map.getCenter();
    openCreateModal(c.lat, c.lng);
  });

  els.closeModalBtn.addEventListener('click', () => {
    state.editingTarget = null;
    closeMarkerModal();
  });
  els.markerModal.addEventListener('click', (e) => {
    if (e.target === els.markerModal) {
      state.editingTarget = null;
      closeMarkerModal();
    }
  });

  els.closeConfirmBtn.addEventListener('click', closeConfirmModal);
  els.cancelConfirmBtn.addEventListener('click', closeConfirmModal);
  els.confirmModal.addEventListener('click', (e) => {
    if (e.target === els.confirmModal) closeConfirmModal();
  });
  els.executeConfirmBtn.addEventListener('click', () => {
    if (typeof state.pendingConfirm === 'function') state.pendingConfirm();
  });

  els.useGpsBtn.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      showToast('Navegador sem suporte a GPS.');
      return;
    }
    els.useGpsBtn.textContent = 'Obtendo GPS...';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        els.useGpsBtn.textContent = 'Usar meu GPS';
        els.inputLat.value = pos.coords.latitude.toFixed(6);
        els.inputLng.value = pos.coords.longitude.toFixed(6);
        showToast('Coordenadas GPS preenchidas!');
      },
      () => {
        els.useGpsBtn.textContent = 'Usar meu GPS';
        showToast('Não foi possível obter a localização GPS.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  els.pickOnMapBtn.addEventListener('click', () => {
    closeMarkerModal();
    setMapMode('pick');
  });

  els.copyFeatureBtn.addEventListener('click', async () => {
    const feature = buildFeatureFromForm(state.editingTarget?.feature || null);
    if (!feature) {
      showToast('Informe latitude e longitude válidas.');
      return;
    }
    try {
      await navigator.clipboard.writeText(JSON.stringify(feature, null, 2));
      showToast('Feature GeoJSON copiada para a área de transferência!');
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  });

  els.markerForm.addEventListener('submit', handleFormSubmit);
  els.exportGeojsonBtn.addEventListener('click', exportGeoJson);

  // Eventos delegados em popups
  document.addEventListener('click', async (e) => {
    const copyBtn = e.target.closest('.js-copy-coords');
    if (copyBtn) {
      try {
        await navigator.clipboard.writeText(copyBtn.dataset.coords);
        showToast('Coordenadas copiadas!');
      } catch {
        showToast('Erro ao copiar coordenadas.');
      }
      return;
    }

    const newAtBtn = e.target.closest('.js-new-at-coords');
    if (newAtBtn) {
      map.closePopup();
      openCreateModal(Number(newAtBtn.dataset.lat), Number(newAtBtn.dataset.lng));
      return;
    }

    const editBtn = e.target.closest('.js-edit-marker');
    if (editBtn) {
      const record = state.activeRecords.find((r) => r.id === editBtn.dataset.id);
      if (record) openEditModal(record);
      return;
    }

    const delBtn = e.target.closest('.js-delete-marker');
    if (delBtn) {
      const record = state.activeRecords.find((r) => r.id === delBtn.dataset.id);
      if (record) requestDeleteMarker(record);
    }
  });

  // Atalhos de teclado
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.confirmModal.classList.contains('hidden')) closeConfirmModal();
      else if (!els.markerModal.classList.contains('hidden')) {
        state.editingTarget = null;
        closeMarkerModal();
      } else if (state.mapMode !== 'none') setMapMode('none');
      else closeMobileSidebar();
    } else if (
      e.key === '/' &&
      document.activeElement !== els.searchInput &&
      els.markerModal.classList.contains('hidden') &&
      els.confirmModal.classList.contains('hidden') &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      if (window.innerWidth < 900) openMobileSidebar();
      els.searchInput.focus();
    }
  });

  // Inicialização imediata (não bloqueia esperando GPS)
  loadLocalChanges();
  renderStats();
  loadMapData();
})();
