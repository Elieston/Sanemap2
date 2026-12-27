(() => {
  'use strict';

  const SECTORS_URL = './data/regset.geojson';
  const DEFAULT_CENTER = [-18.44997, -50.44665];
  const PALETTE = [
    '#0284c7',
    '#0d9488',
    '#7c3aed',
    '#db2777',
    '#ea580c',
    '#16a34a',
    '#2563eb',
    '#0891b2',
    '#9333ea',
    '#ca8a04'
  ];

  const els = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    sidebarCloseBtn: document.getElementById('sidebarCloseBtn'),
    sidebarOpenBtn: document.getElementById('sidebarOpenBtn'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    mobileSearchBtn: document.getElementById('mobileSearchBtn'),
    statSectors: document.getElementById('statSectors'),
    statValves: document.getElementById('statValves'),
    searchInput: document.getElementById('searchInput'),
    resultsLabel: document.getElementById('resultsLabel'),
    sectorsList: document.getElementById('sectorsList'),
    showAllValvesBtn: document.getElementById('showAllValvesBtn'),
    fitBoundsBtn: document.getElementById('fitBoundsBtn'),
    locateBtn: document.getElementById('locateBtn'),
    statusBanner: document.getElementById('statusBanner'),
    statusBannerText: document.getElementById('statusBannerText'),
    toast: document.getElementById('toast')
  };

  const state = {
    sectors: [],
    selectedId: null,
    showingAllValves: false,
    searchQuery: ''
  };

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

  let toastTimer = null;
  function showToast(msg, duration = 2800) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.add('hidden'), duration);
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

  // Mapa
  const map = L.map('map', {
    center: DEFAULT_CENTER,
    zoom: 13,
    zoomControl: false
  });

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 20,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  }).addTo(map);

  const lightLayer = L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 20,
    attribution: '© OSM © CARTO'
  });

  const satelliteLayer = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 19, attribution: 'Tiles © Esri' }
  );

  L.control.layers(
    {
      'Mapa (Ruas)': streetLayer,
      'Mapa Claro': lightLayer,
      'Satélite': satelliteLayer
    },
    null,
    { position: 'topright', collapsed: true }
  ).addTo(map);

  const polygonsGroup = L.layerGroup().addTo(map);
  const valvesGroup = L.layerGroup().addTo(map);
  let userMarker = null;

  function makeValveIcon(tipo) {
    const t = normalizeText(tipo);
    let bg = '#7c3aed';
    let label = 'V';
    if (t === 'in') {
      bg = '#16a34a';
      label = 'IN';
    } else if (t === 'out') {
      bg = '#dc2626';
      label = 'OUT';
    }
    return L.divIcon({
      className: '',
      html: `<div class="valve-pin" style="background:${bg}">${label}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
      popupAnchor: [0, -14]
    });
  }

  function renderValveMarkers(sector) {
    sector.valves.forEach((v) => {
      const coords = v?.geometry?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return;
      const lat = Number(coords[1]);
      const lng = Number(coords[0]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const props = v.properties || {};
      const tipo = cleanText(props.tipo || 'outro');
      const endereco = cleanText(props['endereço'] || props.endereco) || 'Registro';
      const obs = cleanText(props['observações'] || props.observacoes);
      const tipoLabel =
        normalizeText(tipo) === 'in'
          ? 'Entrada (IN)'
          : normalizeText(tipo) === 'out'
            ? 'Saída (OUT)'
            : 'VRP / Registro';
      const badgeClass =
        normalizeText(tipo) === 'in'
          ? 'badge-in'
          : normalizeText(tipo) === 'out'
            ? 'badge-out'
            : '';

      const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
      const wazeUrl = `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;

      const marker = L.marker([lat, lng], {
        icon: makeValveIcon(tipo),
        title: `${sector.nome} — ${endereco}`,
        riseOnHover: true
      }).addTo(valvesGroup);

      marker.bindPopup(`
        <div class="popup-card">
          <div class="popup-header">
            <h3 class="popup-title">${escapeHtml(endereco)}</h3>
            <div class="popup-badges">
              <span class="badge ${badgeClass}">${escapeHtml(tipoLabel)}</span>
              <span class="badge" style="background:${sector.color}">${escapeHtml(sector.nome)}</span>
            </div>
          </div>
          ${obs ? `<div class="popup-note">${escapeHtml(obs)}</div>` : ''}
          <div class="popup-meta"><span>${lat.toFixed(6)}, ${lng.toFixed(6)}</span></div>
          <div class="popup-actions">
            <a class="popup-btn primary" href="${gmapsUrl}" target="_blank" rel="noopener">Google Maps</a>
            <a class="popup-btn" href="${wazeUrl}" target="_blank" rel="noopener">Waze</a>
          </div>
        </div>
      `);
    });
  }

  function updatePolygonStyles() {
    state.sectors.forEach((sector) => {
      const selected = sector.id === state.selectedId;
      sector.layer.setStyle({
        color: selected ? '#0f172a' : '#ffffff',
        weight: selected ? 3.5 : 2,
        opacity: 1,
        fillColor: sector.color,
        fillOpacity: selected ? 0.5 : 0.3
      });
      if (selected) sector.layer.bringToFront();
    });
  }

  function selectSector(sectorId, flyTo = true) {
    const sector = state.sectors.find((s) => s.id === sectorId);
    if (!sector) return;

    state.selectedId = sectorId;
    state.showingAllValves = false;
    els.showAllValvesBtn.textContent = 'Mostrar todos registros';

    updatePolygonStyles();
    valvesGroup.clearLayers();
    renderValveMarkers(sector);
    renderSectorsList();

    if (flyTo) {
      closeMobileSidebar();
      const desktopSidebarOpen =
        window.innerWidth >= 900 && !els.sidebar.classList.contains('collapsed');
      map.fitBounds(sector.layer.getBounds(), {
        paddingTopLeft: [desktopSidebarOpen ? 396 : 36, 36],
        paddingBottomRight: [36, 36],
        maxZoom: 17
      });
    }

    showToast(`${sector.nome}: ${sector.valves.length} registro(s) exibido(s).`);
  }

  function fitAllQuirinopolisSectors() {
    const boundsList = state.sectors
      .map((s) => ({ sector: s, center: s.layer.getBounds().getCenter() }))
      .filter((x) => Math.abs(x.center.lat - DEFAULT_CENTER[0]) < 0.3 && Math.abs(x.center.lng - DEFAULT_CENTER[1]) < 0.3);

    const target = boundsList.length ? boundsList.map((x) => x.sector) : state.sectors;
    if (!target.length) {
      map.setView(DEFAULT_CENTER, 13);
      return;
    }

    const group = L.featureGroup(target.map((s) => s.layer));
    const desktopSidebarOpen =
      window.innerWidth >= 900 && !els.sidebar.classList.contains('collapsed');
    map.fitBounds(group.getBounds(), {
      paddingTopLeft: [desktopSidebarOpen ? 396 : 24, 24],
      paddingBottomRight: [24, 24],
      maxZoom: 15
    });
  }

  function renderSectorsList() {
    const q = normalizeText(state.searchQuery);
    const filtered = q
      ? state.sectors.filter((s) => s.searchIndex.includes(q))
      : state.sectors;

    els.resultsLabel.textContent = `Perímetros (${filtered.length})`;

    if (!filtered.length) {
      els.sectorsList.innerHTML = '<div class="empty-state">Nenhum setor encontrado.</div>';
      return;
    }

    els.sectorsList.innerHTML = filtered
      .map((s) => {
        const inCount = s.valves.filter((v) => normalizeText(v?.properties?.tipo) === 'in').length;
        const outCount = s.valves.filter((v) => normalizeText(v?.properties?.tipo) === 'out').length;
        return `
          <button type="button" class="result-item${s.id === state.selectedId ? ' active' : ''}" data-id="${escapeHtml(s.id)}" role="listitem">
            <div class="result-item-top">
              <span class="result-title">${escapeHtml(s.nome)}</span>
              <span class="badge" style="background:${s.color}">${s.valves.length} reg.</span>
            </div>
            <div class="result-meta">
              ${s.obs ? `<span>${escapeHtml(s.obs)}</span>` : ''}
              <span>IN: ${inCount} · OUT: ${outCount}</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  async function loadSectors() {
    setStatus('Carregando setores de data/regset.geojson...');
    try {
      const response = await fetch(SECTORS_URL, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const features = Array.isArray(data?.features) ? data.features : [];

      let totalValves = 0;
      state.sectors = features.map((feature, index) => {
        const props = feature.properties || {};
        const nome = cleanText(props['endereço'] || props.endereco) || `Setor ${index + 1}`;
        const obs = cleanText(props['observações'] || props.observacoes);
        const valves = Array.isArray(props.markerCoordinates) ? props.markerCoordinates : [];
        totalValves += valves.length;
        const color = PALETTE[index % PALETTE.length];
        const id = `sector_${index}`;

        const geoLayer = L.geoJSON(feature, {
          style: {
            color: '#ffffff',
            weight: 2,
            opacity: 1,
            fillColor: color,
            fillOpacity: 0.3
          }
        }).addTo(polygonsGroup);

        const layer = geoLayer.getLayers()[0];
        layer.bindTooltip(escapeHtml(nome), { sticky: true });
        layer.on('click', () => {
          selectSector(id, false);
        });

        return {
          id,
          nome,
          obs,
          color,
          valves,
          layer,
          searchIndex: normalizeText(`${nome} ${obs}`)
        };
      });

      els.statSectors.textContent = String(state.sectors.length);
      els.statValves.textContent = String(totalValves);
      renderSectorsList();
      fitAllQuirinopolisSectors();
      setStatus('', false, false);
    } catch (err) {
      console.error('Erro ao carregar regset.geojson:', err);
      const isFile = window.location.protocol === 'file:';
      const msg = isFile
        ? 'Abra via servidor HTTP ou GitHub Pages (file:// bloqueia fetch de regset.geojson).'
        : 'Não foi possível carregar data/regset.geojson.';
      setStatus(msg, true, true);
      els.sectorsList.innerHTML = `<div class="empty-state">${escapeHtml(msg)}</div>`;
    }
  }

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

  els.searchInput.addEventListener('input', () => {
    state.searchQuery = els.searchInput.value;
    renderSectorsList();
  });

  els.sectorsList.addEventListener('click', (e) => {
    const item = e.target.closest('.result-item');
    if (!item) return;
    selectSector(item.dataset.id, true);
  });

  els.showAllValvesBtn.addEventListener('click', () => {
    state.showingAllValves = !state.showingAllValves;
    valvesGroup.clearLayers();
    if (state.showingAllValves) {
      state.selectedId = null;
      updatePolygonStyles();
      state.sectors.forEach(renderValveMarkers);
      els.showAllValvesBtn.textContent = 'Ocultar registros';
      showToast('Todos os registros de entrada e saída estão visíveis.');
    } else {
      els.showAllValvesBtn.textContent = 'Mostrar todos registros';
    }
    renderSectorsList();
  });

  els.fitBoundsBtn.addEventListener('click', fitAllQuirinopolisSectors);

  els.locateBtn.addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      showToast('Navegador sem suporte a geolocalização.');
      return;
    }
    els.locateBtn.classList.add('active');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        els.locateBtn.classList.remove('active');
        const ll = [pos.coords.latitude, pos.coords.longitude];
        if (userMarker) userMarker.setLatLng(ll);
        else {
          userMarker = L.marker(ll, {
            icon: L.divIcon({
              className: '',
              html: '<div class="user-gps-dot"></div>',
              iconSize: [18, 18],
              iconAnchor: [9, 9]
            }),
            title: 'Sua localização'
          }).addTo(map);
        }
        map.flyTo(ll, 16, { duration: 0.6 });
      },
      () => {
        els.locateBtn.classList.remove('active');
        showToast('Não foi possível obter sua localização.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  loadSectors();
})();
