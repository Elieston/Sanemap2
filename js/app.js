// Import Leaflet
import 'leaflet/dist/leaflet.css';
import * as L from 'leaflet';

// Inicializa mapa
const map = L.map('map').setView([-16.6869, -49.2648], 16);

// Camada de tiles
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// Ícone do marcador
const icon = L.icon({
    iconUrl: '/img/mar2.png',
    iconSize: [36, 44],
    iconAnchor: [16, 32]
});
const geojsonIcon = L.icon({
  iconUrl: '/img/mar2.png',
  iconSize: [25, 37],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
});

// Marcador inicial
const marker = L.marker([-16.6869, -49.2648], {icon}).addTo(map);

// Localização do usuário
const locateControl = L.control.locate().addTo(map);

// Função para erro na localização
function onLocationError(err) {
  console.log(err.message);
}

// Obter localização
locateControl.on('locate', e => {
  if(e.accuracy <= 100) {
    const lat = e.latitude;
    const lng = e.longitude;
  } else {
    onLocationError(e);
  }
});

// Carregar dados do GeoJSON
function loadData() {

  fetch('/data/map.geojson')
    .then(response => response.json())
    .then(data => {
      
      // Adicionar marcadores
      
      // ...
      
    });

}

// Adicionar listener de DOM carregado  
document.addEventListener('DOMContentLoaded', () => {
  loadData();
});