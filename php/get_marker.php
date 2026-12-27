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

// Verificar se o WKT foi fornecido
if (!isset($_GET['wkt'])) {
    echo json_encode(['success' => false, 'message' => 'WKT não fornecido.']);
    exit;
}

$wkt = $_GET['wkt'];

// Percorrer as features do GeoJSON e encontrar a marcação com o WKT correspondente
$marker = null;
foreach ($geojson['features'] as $feature) {
    if (isset($feature['properties']['WKT']) && $feature['properties']['WKT'] === $wkt) {
        $marker = $feature;
        break;
    }
}

if ($marker !== null) {
    echo json_encode(['success' => true, 'marker' => $marker]);
} else {
    echo json_encode(['success' => false, 'message' => 'Nenhuma marcação encontrada com o WKT fornecido.']);
}
?>
