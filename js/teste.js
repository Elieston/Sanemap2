var map = L.map('map');
var customIcon = L.icon({
  iconUrl: 'img/icon.png',
  iconSize: [36, 44],
  iconAnchor: [16, 32]
});
var geojsonIcon = L.icon({
  iconUrl: 'img/mar2.png',
  iconSize: [25, 37],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
});

var markersLayer;
var markerClusters; // Agrupamento de marcadores

function initializeMap(userLatLng) {
  map.setView(userLatLng, 17);
  

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: 'Map data © OpenStreetMap contributors'
  }).addTo(map);

  var marker = L.marker(userLatLng, { icon: customIcon }).addTo(map);

  markersLayer = L.layerGroup().addTo(map); // Inicializando a camada de marcadores
  markerClusters = L.markerClusterGroup(); // Inicializando o agrupamento de marcadores

  fetch("php/API-json.php")
    .then(response => response.json())
    .then(data => {
      var markers = data; // Supondo que os dados retornados pela API sejam um array de marcadores no mesmo formato que seu arquivo GeoJSON

      markers.forEach(marker => {
        var coordinates = marker.geometry.coordinates;
        var latlng = L.latLng(coordinates[1], coordinates[0]);

        var markerPopupContent = "Endereço: " + marker.properties.endereço + "<br>" +
                                 "Rede: " + marker.properties["rede(tipo)"] + "<br>" +
                                 "Profundidade: " + marker.properties.profundidade + "<br>" +
                                 "Distância: " + marker.properties.distância + "<br>" +
                                 "Lado: " + marker.properties.lado + "<br>" +
                                 "Observações: " + marker.properties.observações;

        var markerOptions = {
          icon: geojsonIcon,
          title: marker.properties.endereço,
          riseOnHover: true
        };

        var newMarker = L.marker(latlng, markerOptions);
        newMarker.bindPopup(markerPopupContent);

        markersLayer.addLayer(newMarker);
        markerClusters.addLayer(newMarker);
      });
    })
    .catch(error => {
      console.error("Erro ao buscar marcadores do banco de dados:", error);
    });

  map.on('click', function(e) {
    var latlng = e.latlng;
    var popupContent = "<div class='popup-content'>Latitude: " + latlng.lat.toFixed(6) + "<br>" +
                       "Longitude: " + latlng.lng.toFixed(6) +
                       "<br><button class='create-marker-button' id='createMarkerButton'>Marcar aqui</button></div>";

    var popup = L.popup()
      .setLatLng(latlng)
      .setContent(popupContent)
      .openOn(map);

    document.getElementById("createMarkerButton").addEventListener("click", function() {
      var queryString = "?lat=" + latlng.lat + "&lng=" + latlng.lng;
      var redirectUrl = "html/teste.html" + queryString;
      window.location.href = redirectUrl;
    });
  });

  map.on('zoomend', function() {
    var currentZoom = map.getZoom();
    // Defina a lógica para mostrar ou ocultar os agrupamentos de marcadores com base no nível de zoom atual
    if (currentZoom < 02 || currentZoom > 17) {
      map.removeLayer(markerClusters); // Remova os agrupamentos de marcadores se o zoom for inferior a 14
      map.addLayer(markersLayer); // Adicione a camada de marcadores individuais
    }  else {
      map.removeLayer(markersLayer); // Remova a camada de marcadores individuais se o zoom for maior ou igual a 14
      map.addLayer(markerClusters); // Adicione os agrupamentos de marcadores
    }
  });

  // Adicionando o controle de localização
  L.control.locate({
    position: 'topleft',
    drawCircle: false,
    follow: false,
    setView: 'once',
    strings: {
      title: "Mostrar minha localização"
    }
  }).addTo(map);

  // Adicionando o botão de navegação para outra página
  var nextPageControl = L.Control.extend({
    options: {
      position: 'topleft'
    },

    onAdd: function(map) {
      var container = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
      var button = L.DomUtil.create('a', '', container);
      button.style.background = "";
      button.href = "regset.html";
      button.title = "Ver setores e seus registros";
      button.innerHTML = '<img src="img/per.png" width="30" height="30">';

      L.DomEvent.on(button, 'click', L.DomEvent.stop)
        .on(button, 'click', function() {
          window.location.href = button.href;
        });

      return container;
    }
  });

  // Adicionando o botão de controle ao mapa
  map.addControl(new nextPageControl());
}

function requestLocation() {
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(function(position) {
      var userLatLng = L.latLng(position.coords.latitude, position.coords.longitude);
      initializeMap(userLatLng);
    }, function(error) {
      console.error("Erro ao obter a localização:", error);
      // Utiliza a localização padrão (Goiânia)
      var defaultLatLng = L.latLng(-16.6869, -49.2648);
      initializeMap(defaultLatLng);
    });
  } else {
    console.error("Navegador não suporta geolocalização");
    // Utiliza a localização padrão (Goiânia)
    var defaultLatLng = L.latLng(-16.6869, -49.2648);
    initializeMap(defaultLatLng);
  }
}
var insertTrab = document.createElement('a');
insertTrab.href = "html/teste.html";
insertTrab.className = "insert-button";
insertTrab.textContent = "Inserir nova marcação";
document.body.appendChild(insertTrab);

document.addEventListener('DOMContentLoaded', function() {
  requestLocation();
});
