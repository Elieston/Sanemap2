var map = L.map('map');
var customIcon = L.icon({
  iconUrl: '../img/icon.png',
  iconSize: [36, 44],
  iconAnchor: [16, 32]
});

var layers = {}; // Objeto para armazenar as camadas
var routeLayer = L.layerGroup(); // Camada para exibir a rota do caixeiro viajante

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

  fetch("../data/maplixo.geojson")
    .then(response => response.json())
    .then(data => {
      var markers = data.features;
      var selectedMarkers = []; // Array para armazenar os marcadores selecionados para o cálculo da rota

      markers.forEach(marker => {
        var coordinates = marker.geometry.coordinates;
        var latlng = L.latLng(coordinates[1], coordinates[0]);

        var markerPopupContent = "Endereço: " + marker.properties.endereço + "<br>" +
                             "Tipo de Serviço: " + marker.properties["Tipo de serviço"] + "<br>" +
                             "Observações: " + marker.properties.observações + "<br>" +
                             "Data de Inclusão: " + marker.properties["data de inclusão"] + "<br>" +
                             "Data de execução: " + marker.properties["data de execução"] + "<br>" +
                             '<button class="botao-executado" onclick="marcadorExecutado(' + latlng.lat + ', ' + latlng.lng + ')">Executado</button>'


        var markerOptions = {
          icon: verificarDataExecucao(marker.properties['data de execução']) || selecionarIconePorIdade(marker.properties['data de inclusão']),
          title: marker.properties.endereço,
          riseOnHover: true
        };

        var tipoServico = marker.properties["Tipo de serviço"];
        var markerLayer = layers[tipoServico] || L.layerGroup();

        var marker = L.marker(latlng, markerOptions).addTo(markerLayer);
        marker.bindPopup(markerPopupContent);

        layers[tipoServico] = markerLayer;

        // Verifica se a camada correspondente está ativada
        if (map.hasLayer(markerLayer)) {
          selectedMarkers.push(latlng);
        }
      });

      // Adiciona as camadas ao controle de camadas
      for (var layer in layers) {
        layers[layer].addTo(map);
      }
      
      // Adiciona controle de camadas ao mapa
      L.control.layers(null, layers).addTo(map);

      // Calcula a rota do caixeiro viajante apenas com os marcadores selecionados
      calcularRota(userLatLng, selectedMarkers);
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

function calcularRota(userLatLng, selectedMarkers) {
  var tspData = {
    userLatLng: userLatLng,
    selectedMarkers: selectedMarkers
  };

  // Envia os dados para o backend para calcular a rota do caixeiro viajante
  fetch('backend/calcular_rota.php', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(tspData)
  })
  .then(response => response.json())
  .then(data => {
    // Desenhar a rota no mapa
    var route = data.route;
    var routeCoordinates = route.map(coord => L.latLng(coord.lat, coord.lng));
    L.polyline(routeCoordinates, {color: 'red'}).addTo(routeLayer);
    routeLayer.addTo(map);
  })
  .catch(error => {
    console.error('Erro ao calcular a rota do caixeiro viajante:', error);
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


function marcadorExecutado(lat, lon) {
  var confirmation = confirm("Tem certeza de que deseja marcar esta marcação como executada?");
  if (confirmation) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', '../php/executada.php?lat=' + lat + '&lon=' + lon + '&data_execucao=' + encodeURIComponent(new Date().toISOString()), true);
    xhr.onload = function() {
      if (xhr.status === 200) {
        var response = JSON.parse(xhr.responseText);
        if (response.success) {
          alert(response.message); // Exibir mensagem de sucesso
          // Atualizar o mapa, remover a marcação, etc.
        } else {
          alert(response.message); // Exibir mensagem de erro
        }
      } else {
        alert('Erro ao marcar a marcação como executada. Por favor, tente novamente mais tarde.');
      }
    };
    xhr.send();
  }
}

document.addEventListener('DOMContentLoaded', function() {
  requestLocation();

  L.control.locate({
    position: 'topleft',
    drawCircle: false,
    follow: false,
    setView: 'once',
    strings: {
      title: "Mostrar minha localização"
    }
  }).addTo(map);
  
var insertTrab = document.createElement('a');
insertTrab.href = "../html/controlixo.html";
insertTrab.className = "insert-button";
insertTrab.textContent = "Inserir nova marcação";
document.body.appendChild(insertTrab);

});
