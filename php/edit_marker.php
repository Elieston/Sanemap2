<?php
// Ler o conteúdo do arquivo map.geojson
$geojsonFilePath = __DIR__ . '/../data/map.geojson';
$geojsonContent = file_get_contents($geojsonFilePath);
if ($geojsonContent === false) {
  echo json_encode(['success' => false, 'message' => 'Erro ao ler o arquivo map.geojson.']);
  exit;
}

// Decodificar o conteúdo JSON em um array associativo
$geojson = json_decode($geojsonContent, true);
if ($geojson === null) {
  echo json_encode(['success' => false, 'message' => 'Erro ao decodificar o conteúdo do arquivo map.geojson.']);
  exit;
}

// Verificar se os dados de edição foram fornecidos
if (!isset($_POST['endereco']) || !isset($_POST['rede']) || !isset($_POST['profundidade']) || !isset($_POST['distancia']) || !isset($_POST['lado']) || !isset($_POST['observacoes']) || !isset($_POST['wkt'])) {
  echo json_encode(['success' => false, 'message' => 'Dados de edição não fornecidos.']);
  exit;
}

$endereco = $_POST['endereco'];
$rede = $_POST['rede'];
$profundidade = $_POST['profundidade'];
$distancia = $_POST['distancia'];
$lado = $_POST['lado'];
$observacoes = $_POST['observacoes'];
$wkt = $_POST['wkt'];

// Percorrer as features do GeoJSON e encontrar a marcação com o WKT correspondente
$markerIndex = null;
foreach ($geojson['features'] as $index => $feature) {
  if (isset($feature['properties']['WKT']) && $feature['properties']['WKT'] === $wkt) {
    $markerIndex = $index;
    break;
  }
}

// Atualizar as informações da marcação no array de features
if ($markerIndex !== null) {
  $geojson['features'][$markerIndex]['properties']['endereço'] = $endereco;
  $geojson['features'][$markerIndex]['properties']['rede(tipo)'] = $rede;
  $geojson['features'][$markerIndex]['properties']['profundidade'] = $profundidade;
  $geojson['features'][$markerIndex]['properties']['distância'] = $distancia;
  $geojson['features'][$markerIndex]['properties']['lado'] = $lado;
  $geojson['features'][$markerIndex]['properties']['observações'] = $observacoes;

  // Codificar o array de volta para JSON
  $updatedGeojsonContent = json_encode($geojson);

  // Escrever o conteúdo JSON de volta para o arquivo map.geojson
  $writeResult = file_put_contents($geojsonFilePath, $updatedGeojsonContent);
  if ($writeResult === false) {
    echo json_encode(['success' => false, 'message' => 'Erro ao escrever o conteúdo atualizado no arquivo map.geojson.']);
    exit;
  }

  echo json_encode(['success' => true, 'message' => 'Marcação editada com sucesso.']);
} else {
  echo json_encode(['success' => false, 'message' => 'Nenhuma marcação encontrada com o WKT fornecido.']);
}
?>
