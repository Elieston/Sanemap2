var map = L.map('map');
var customIcon = L.icon({
  iconUrl: '../img/icon.png',
  iconSize: [36, 44],
  iconAnchor: [16, 32]
});
function calcularIdadeDoMarcador(dataString) {
  var dataMarcador = new Date(dataString);
  var dataAtual = new Date();
  var diferencaEmMilissegundos = dataAtual - dataMarcador;
  var diferencaEmDias = diferencaEmMilissegundos / (1000 * 60 * 60 * 24);
  return diferencaEmDias;
}

function selecionarIconePorIdade(dataString) {
  var idadeDoMarcador = calcularIdadeDoMarcador(dataString);
  if (idadeDoMarcador <= 7) {
    return L.icon({ iconUrl: '../img/7.png', iconSize: [25, 37], iconAnchor: [12, 41], popupAnchor: [1, -34], tooltipAnchor: [16, -28] });
  } else {
    return L.icon({ iconUrl: '../img/8.png', iconSize: [25, 37], iconAnchor: [12, 41], popupAnchor: [1, -34], tooltipAnchor: [16, -28] });
  }
}

function verificarDataExecucao(dataString) {
  if (dataString) {
    return L.icon({ iconUrl: '../img/9.png', iconSize: [25, 37], iconAnchor: [12, 41], popupAnchor: [1, -34], tooltipAnchor: [16, -28] });
  } else {
    return null;
  }
}

function initializeMap(userLatLng) {
  map.setView(userLatLng, 16);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: 'Map data © OpenStreetMap contributors'
  }).addTo(map);

  var marker = L.marker(userLatLng, { icon: customIcon }).addTo(map);

  fetch("../data/mappop.geojson")
    .then(response => response.json())
    .then(data => {
      var markersLayer = L.layerGroup().addTo(map);
          var markers = data.features;

          markers.forEach(marker => {
            var coordinates = marker.geometry.coordinates;
            var latlng = L.latLng(coordinates[1], coordinates[0]);

            var markerPopupContent = "Endereço: " + marker.properties.endereço + "<br>" +
                                 "Tipo de Serviço: " + marker.properties["Tipo de serviço"] + "<br>" +
                                 "Observações: " + marker.properties.observações + "<br>" +
                                 "Data de Inclusão: " + marker.properties["data de inclusão"] + "<br>" +
                                 "Data de execução: " + marker.properties["data de execução"] + "<br>";
                                     

            var markerOptions = {
              icon: verificarDataExecucao(marker.properties['data de execução']) || selecionarIconePorIdade(marker.properties['data de inclusão']),
              title: marker.properties.endereço,
              riseOnHover: true
            };

            var marker = L.marker(latlng, markerOptions).addTo(markersLayer);
            marker.bindPopup(markerPopupContent);
          });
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
      var redirectUrl = "../html/controlixo.html" + queryString;
      window.location.href = redirectUrl;
    });
  });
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

document.addEventListener('DOMContentLoaded', function() {
  requestLocation();
});

L.control.locate({
  position: 'topleft',
  drawCircle: false,
  follow: false,
  setView: 'once',
  strings: {
    title: "Mostrar minha localização"
  }
}).addTo(map);

var insertButton = document.createElement('a');
insertButton.href = "../html/controlixo.html";
insertButton.className = "insert-button";
insertButton.textContent = "Inserir nova marcação";

document.body.appendChild(insertButton);

// Defina o ícone para o botão de navegação para outra página
var nextPageIcon = L.icon({
  iconUrl: 'img/in.png', // Substitua pelo caminho do seu ícone
  iconSize: [36, 44], // Tamanho do ícone
  iconAnchor: [16, 32] // Âncora do ícone
});

// Crie um botão de controle para navegar para outra página
/*var nextPageControl = L.Control.extend({
  options: {
    position: 'topleft' // Posição do botão no mapa
  },

  onAdd: function(map) {
    var container = L.DomUtil.create('div', 'leaflet-bar leaflet-control'); // Cria o contêiner do botão
    var button = L.DomUtil.create('a', '', container); // Cria o botão dentro do contêiner
    button.style.background = ""; // Cor do botão
    button.href = "regset.html"; // URL da página para onde você deseja navegar
    button.title = "ver setores e seu registros"; // Título do botão (opcional)
    button.innerHTML = '<img src="../img/per.png" width="30" height="30">'; //25, 37 Define o ícone do botão

    // Adicione um evento de clique para o botão
    L.DomEvent.on(button, 'click', L.DomEvent.stop)
              .on(button, 'click', function() {
                window.location.href = button.href; // Navega para a página quando o botão é clicado
              });

    return container; // Retorna o contêiner do botão
  }
});*/

// Adicione o botão de controle ao mapa
map.addControl(new nextPageControl());
