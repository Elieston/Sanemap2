<?php
// Ler o conteúdo do arquivo map.geojson
$geojsonFilePath = '../data/maplixo.geojson';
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

// Verificar se as coordenadas foram fornecidas
if (!isset($_GET['lat']) || !isset($_GET['lon'])) {
    echo json_encode(['success' => false, 'message' => 'Coordenadas não fornecidas.']);
    exit;
}

$lat = $_GET['lat'];
$lon = $_GET['lon'];

// Percorrer as features do GeoJSON e encontrar a marcação com as coordenadas correspondentes
$markerIndex = null;
foreach ($geojson['features'] as $index => $feature) {
    if (isset($feature['geometry']['coordinates']) && $feature['geometry']['coordinates'][1] == $lat && $feature['geometry']['coordinates'][0] == $lon) {
        $markerIndex = $index;
        break;
    }
}

// Remover a marcação do array de features
if ($markerIndex !== null) {
    // Verificar se o parâmetro "data de execução" está presente nos dados enviados
    $dataExecucao = isset($_GET['data_execucao']) ? $_GET['data_execucao'] : '';

    // Se "data de execução" não estiver vazio, atualize-o com a data atual
    if (!empty($dataExecucao)) {
        $geojson['features'][$markerIndex]['properties']['data de execução'] = date('Y-m-d');
    }

    // Codificar o array de volta para JSON
    //$updatedGeojsonContent = json_encode($geojson);
    $updatedGeojsonContent = json_encode($geojson, JSON_UNESCAPED_UNICODE);

    // Escrever o conteúdo JSON de volta para o arquivo map.geojson
    $writeResult = file_put_contents($geojsonFilePath, $updatedGeojsonContent);
    if ($writeResult === false) {
        echo json_encode(['success' => false, 'message' => 'Erro ao escrever o conteúdo atualizado no arquivo map.geojson.']);
        exit;
    }

    echo json_encode(['success' => true, 'message' => 'Marcação atualizada com sucesso.']);
} else {
    echo json_encode(['success' => false, 'message' => 'Nenhuma marcação encontrada com as coordenadas fornecidas.']);
}

$geojsonFilePath = __DIR__ . '/../data/mappop.geojson';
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

// Verificar se as coordenadas foram fornecidas
if (!isset($_GET['lat']) || !isset($_GET['lon'])) {
    echo json_encode(['success' => false, 'message' => 'Coordenadas não fornecidas.']);
    exit;
}

$lat = $_GET['lat'];
$lon = $_GET['lon'];

// Percorrer as features do GeoJSON e encontrar a marcação com as coordenadas correspondentes
$markerIndex = null;
foreach ($geojson['features'] as $index => $feature) {
    if (isset($feature['geometry']['coordinates']) && $feature['geometry']['coordinates'][1] == $lat && $feature['geometry']['coordinates'][0] == $lon) {
        $markerIndex = $index;
        break;
    }
}

// Remover a marcação do array de features
if ($markerIndex !== null) {
    array_splice($geojson['features'], $markerIndex, 1);

    // Codificar o array de volta para JSON
    $updatedGeojsonContent = json_encode($geojson);

    // Escrever o conteúdo JSON de volta para o arquivo map.geojson
    $writeResult = file_put_contents($geojsonFilePath, $updatedGeojsonContent);
    if ($writeResult === false) {
        echo json_encode(['success' => false, 'message' => 'Erro ao escrever o conteúdo atualizado no arquivo map.geojson.']);
        exit;
    }

    echo json_encode(['success' => true, 'message' => 'Marcação excluída com sucesso.']);
} else {
    echo json_encode(['success' => false, 'message' => 'Nenhuma marcação encontrada com as coordenadas fornecidas.']);
}
?>