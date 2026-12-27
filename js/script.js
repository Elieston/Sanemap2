(() => {
  'use strict';

  const DATA_URL = './data/map.geojson';
  const SECTORS_URL = './data/regset.geojson';
  const DRAFTS_STORAGE_KEY = 'sanemap_draft_markers_v1';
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
    draftRecords: [],
    filteredRecords: [],
    sectorsLoaded: false,
    sectorsVisible: false,
    activeDiameter: 'all',
    activeLocation: 'all',
    searchQuery: '',
    selectedId: null,
    pickMode: false,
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
    statDrafts: document.getElementById('statDrafts'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    diameterFilters: document.getElementById('diameterFilters'),
    locationFilter: document.getElementById('locationFilter'),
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
    pickModeBanner: document.getElementById('pickModeBanner'),
    cancelPickModeBtn: document.getElementById('cancelPickModeBtn'),
    statusBanner: document.getElementById('statusBanner'),
    statusBannerText: document.getElementById('statusBannerText'),
    toast: document.getElementById('toast'),
    markerModal: document.getElementById('markerModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    newMarkerForm: document.getElementById('newMarkerForm'),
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
    copyFeatureBtn: document.getElementById('copyFeatureBtn')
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

  function parseFeature(feature, id, isDraft = false) {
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

    const diameterKey = classifyDiameter(rede);
    const locationKey = classifyLocation(rede, distancia, observacoes);

    return {
      id,
      isDraft,
      lat,
      lng,
      endereco,
      rede,
      profundidade,
      distancia,
      lado,
      observacoes,
      dataInclusao,
      dataBR: formatDateBR(dataInclusao),
      diameterKey,
      locationKey,
      color: isDraft ? DIAMETER_COLORS.draft : DIAMETER_COLORS[diameterKey],
      searchIndex: normalizeText(
        `${endereco} ${rede} ${profundidade} ${distancia} ${lado} ${observacoes} ${dataInclusao}`
      ),
      feature
    };
  }

  let toastTimer = null;
  function showToast(message, duration = 3000) {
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

  // Inicialização do mapa
  const map = L.map('map', {
    center: DEFAULT_CENTER,
    zoom: DEFAULT_ZOOM,
    zoomControl: false,
    preferCanvas: true
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  // Camadas base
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

  // Grupo de clusters (substitui a lógica antiga quebrada de zoomend)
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
  function getPinIcon(color, isDraft = false) {
    const key = `${color}_${isDraft ? 'd' : 'b'}`;
    if (iconCache.has(key)) return iconCache.get(key);
    const icon = L.divIcon({
      className: 'sanemap-pin',
      html: `<div class="pin-body${isDraft ? ' draft' : ''}" style="background:${color}"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 24],
      popupAnchor: [0, -24]
    });
    iconCache.set(key, icon);
    return icon;
  }

  // Popup HTML seguro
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

    return `
      <div class="popup-card">
        <div class="popup-header">
          <h3 class="popup-title">${escapeHtml(record.endereco)}</h3>
          <div class="popup-badges">
            <span class="badge" style="background:${record.color}">${escapeHtml(record.rede)}</span>
            ${record.isDraft ? '<span class="badge badge-draft">Rascunho local</span>' : ''}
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
          ${record.isDraft ? `<button type="button" class="popup-btn danger js-delete-draft" data-id="${escapeHtml(record.id)}">Excluir</button>` : ''}
        </div>
      </div>
    `;
  }

  // Rascunhos locais (localStorage)
  function loadDrafts() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFTS_STORAGE_KEY) || '[]');
      if (!Array.isArray(saved)) return [];
      return saved
        .map((item, idx) => parseFeature(item.feature, item.id || `draft_${idx}_${Date.now()}`, true))
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  function saveDrafts() {
    try {
      const payload = state.draftRecords.map((r) => ({ id: r.id, feature: r.feature }));
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      showToast('Não foi possível salvar no armazenamento local do navegador.');
    }
  }

  // Enquadramento inteligente (ignora outliers muito distantes no enquadramento inicial)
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

  // Aplicação de filtros e renderização
  function getAllRecords() {
    return [...state.draftRecords, ...state.baseRecords];
  }

  function applyFilters() {
    const queryTokens = normalizeText(state.searchQuery).split(' ').filter(Boolean);
    const all = getAllRecords();

    state.filteredRecords = all.filter((r) => {
      if (state.activeDiameter !== 'all' && r.diameterKey !== state.activeDiameter) return false;
      if (state.activeLocation !== 'all' && r.locationKey !== state.activeLocation) return false;
      if (queryTokens.length) {
        return queryTokens.every((token) => r.searchIndex.includes(token));
      }
      return true;
    });

    const hasActiveFilters =
      state.activeDiameter !== 'all' ||
      state.activeLocation !== 'all' ||
      Boolean(state.searchQuery.trim());
    els.resetFiltersBtn.classList.toggle('hidden', !hasActiveFilters);
    els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);

    renderMarkers();
    renderStats();
    renderResultsList();
  }

  function renderStats() {
    els.statVisible.textContent = state.filteredRecords.length.toLocaleString('pt-BR');
    els.statTotal.textContent = state.baseRecords.length.toLocaleString('pt-BR');
    els.statDrafts.textContent = state.draftRecords.length.toLocaleString('pt-BR');
  }

  function renderMarkers() {
    clusterGroup.clearLayers();
    state.markerById.clear();

    const markers = [];
    for (const record of state.filteredRecords) {
      const marker = L.marker([record.lat, record.lng], {
        icon: getPinIcon(record.color, record.isDraft),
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

    // Ordena rascunhos primeiro, depois mais recentes
    const sorted = [...state.filteredRecords].sort((a, b) => {
      if (a.isDraft !== b.isDraft) return a.isDraft ? -1 : 1;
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

        return `
          <button type="button" class="result-item${r.id === state.selectedId ? ' active' : ''}" data-id="${escapeHtml(r.id)}" role="listitem">
            <div class="result-item-top">
              <span class="result-title">${escapeHtml(r.endereco)}</span>
              <span class="badge${r.isDraft ? ' badge-draft' : ''}" style="${r.isDraft ? '' : `background:${r.color}`}">${escapeHtml(r.isDraft ? 'Rascunho' : r.rede)}</span>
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
    const record =
      state.filteredRecords.find((r) => r.id === id) ||
      getAllRecords().find((r) => r.id === id);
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

  // Carregamento dos dados GeoJSON
  async function loadMapData() {
    setStatus('Carregando marcações de data/map.geojson...');
    try {
      const response = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ao carregar ${DATA_URL}`);
      }
      const data = await response.json();
      const features = Array.isArray(data?.features) ? data.features : [];

      state.rawBaseFeatures = features;
      state.baseRecords = features
        .map((feature, index) => parseFeature(feature, `base_${index}`, false))
        .filter(Boolean);

      // Data mais recente para exibição no painel
      const dates = state.baseRecords
        .map((r) => r.dataInclusao)
        .filter(Boolean)
        .sort();
      if (dates.length) {
        const latest = formatDateBR(dates[dates.length - 1]).split(' ')[0];
        els.lastUpdatedLabel.textContent = `Atualizado: ${latest}`;
      }

      applyFilters();
      fitToRecords(state.baseRecords, true);
      setStatus('', false, false);
      showToast(`${state.baseRecords.length.toLocaleString('pt-BR')} marcações carregadas.`);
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
                  <a class="popup-btn primary" href="./regset.html">Abrir tela de setores</a>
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

  // Modo escolher ponto no mapa
  function setPickMode(enabled) {
    state.pickMode = enabled;
    els.pickModeBtn.classList.toggle('active', enabled);
    els.pickModeBtn.setAttribute('aria-pressed', String(enabled));
    els.pickModeBanner.classList.toggle('hidden', !enabled);
    els.map.classList.toggle('pick-cursor', enabled);
  }

  // Modal de nova marcação
  function openModal(lat = null, lng = null) {
    setPickMode(false);
    closeMobileSidebar();
    if (lat !== null && lng !== null) {
      els.inputLat.value = Number(lat).toFixed(6);
      els.inputLng.value = Number(lng).toFixed(6);
    }
    els.markerModal.classList.remove('hidden');
    setTimeout(() => {
      if (els.inputLat.value && els.inputLng.value) {
        els.inputEndereco.focus();
      } else {
        els.inputLat.focus();
      }
    }, 50);
  }

  function closeModal() {
    els.markerModal.classList.add('hidden');
  }

  function buildFeatureFromForm() {
    const lat = Number(els.inputLat.value);
    const lng = Number(els.inputLng.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    return {
      type: 'Feature',
      properties: {
        'endereço': cleanText(els.inputEndereco.value),
        'rede(tipo)': cleanText(els.inputRede.value) || '60mm',
        profundidade: cleanText(els.inputProfundidade.value),
        lado: cleanText(els.inputLado.value),
        'observações': cleanText(els.inputObservacoes.value),
        'distância': cleanText(els.inputDistancia.value),
        'data de inclusão': timestamp,
        identificador: ''
      },
      geometry: {
        type: 'Point',
        coordinates: [lng, lat]
      }
    };
  }

  // Exportação GeoJSON (compatível com atualização do repositório no GitHub)
  function exportGeoJson() {
    const mergedFeatures = [
      ...state.rawBaseFeatures,
      ...state.draftRecords.map((r) => r.feature)
    ];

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

    const draftsInfo = state.draftRecords.length
      ? ` (incluindo ${state.draftRecords.length} rascunho(s) local(is))`
      : '';
    showToast(`Arquivo map.geojson baixado${draftsInfo}!`);
  }

  // Controle de sidebar responsiva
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
    if (window.innerWidth < 900) {
      closeMobileSidebar();
    } else {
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

  els.toggleSectors.addEventListener('change', () => {
    toggleSectorsOverlay(els.toggleSectors.checked);
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.searchQuery = '';
    state.activeDiameter = 'all';
    state.activeLocation = 'all';
    els.searchInput.value = '';
    els.locationFilter.value = 'all';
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
    const target = state.filteredRecords.length ? state.filteredRecords : getAllRecords();
    const isFiltering =
      state.activeDiameter !== 'all' ||
      state.activeLocation !== 'all' ||
      Boolean(state.searchQuery.trim());
    fitToRecords(target, !isFiltering);
  });

  els.locateBtn.addEventListener('click', () => requestUserLocation(true));

  els.pickModeBtn.addEventListener('click', () => setPickMode(!state.pickMode));
  els.cancelPickModeBtn.addEventListener('click', () => setPickMode(false));

  map.on('click', (e) => {
    if (state.pickMode) {
      openModal(e.latlng.lat, e.latlng.lng);
    }
  });

  map.on('contextmenu', (e) => {
    openModal(e.latlng.lat, e.latlng.lng);
  });

  els.openNewMarkerBtn.addEventListener('click', () => {
    const c = map.getCenter();
    openModal(c.lat, c.lng);
  });

  els.closeModalBtn.addEventListener('click', closeModal);
  els.markerModal.addEventListener('click', (e) => {
    if (e.target === els.markerModal) closeModal();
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
    closeModal();
    setPickMode(true);
  });

  els.copyFeatureBtn.addEventListener('click', async () => {
    const feature = buildFeatureFromForm();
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

  els.newMarkerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const feature = buildFeatureFromForm();
    if (!feature) {
      showToast('Informe latitude e longitude válidas.');
      return;
    }

    const id = `draft_${Date.now()}`;
    const record = parseFeature(feature, id, true);
    if (!record) {
      showToast('Coordenadas fora da faixa válida.');
      return;
    }

    state.draftRecords.unshift(record);
    saveDrafts();
    els.newMarkerForm.reset();
    closeModal();
    applyFilters();
    focusRecord(id);
    showToast('Rascunho salvo localmente! Use "Exportar" para atualizar o map.geojson.');
  });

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

    const delBtn = e.target.closest('.js-delete-draft');
    if (delBtn) {
      const id = delBtn.dataset.id;
      state.draftRecords = state.draftRecords.filter((r) => r.id !== id);
      saveDrafts();
      map.closePopup();
      applyFilters();
      showToast('Rascunho excluído.');
    }
  });

  // Atalhos de teclado
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.markerModal.classList.contains('hidden')) closeModal();
      else if (state.pickMode) setPickMode(false);
      else closeMobileSidebar();
    } else if (
      e.key === '/' &&
      document.activeElement !== els.searchInput &&
      els.markerModal.classList.contains('hidden') &&
      !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
    ) {
      e.preventDefault();
      if (window.innerWidth < 900) openMobileSidebar();
      els.searchInput.focus();
    }
  });

  // Inicialização imediata (não trava esperando GPS!)
  state.draftRecords = loadDrafts();
  renderStats();
  loadMapData();
})();
