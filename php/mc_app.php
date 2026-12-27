<?php
// Recebe as informações enviadas via HTTP POST
if ($_SERVER["REQUEST_METHOD"] == "POST") {
  $lat = $_POST['lat'];
  $lon = $_POST['lon'];
  $endereco = $_POST['endereco'];
  $rede = $_POST['rede'];
  $profundidade = $_POST['profundidade'];
  $lado = $_POST['lado'];
  $observacoes = $_POST['observacoes'];
  $distancia = $_POST['distancia'];
  $data_inclusao = date('Y-m-d H:i:s'); // data de inclusão será a data atual

  // Estrutura do objeto Feature
  $feature = array(
    "type" => "Feature",
    "properties" => array(
      "endereço" => $endereco,
      "rede(tipo)" => $rede,
      "profundidade" => $profundidade,
      "lado" => $lado,
      "observações" => $observacoes,
      "distância" => $distancia,
      "data de inclusão" => $data_inclusao
    ),
    "geometry" => array(
      "type" => "Point",
      "coordinates" => array((float)$lon, (float)$lat)
    )
  );

  // Abre o arquivo GeoJSON existente
  $filename = '../data/map.geojson';
  $geojson_content = file_get_contents($filename);
  $geojson = json_decode($geojson_content, true);

  // Adiciona a nova feature ao GeoJSON
  $geojson["features"][] = $feature;

  // Converte novamente em JSON, sem codificar os caracteres especiais
  $new_geojson_content = json_encode($geojson, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

  // Salva o conteúdo atualizado no arquivo GeoJSON
  file_put_contents($filename, $new_geojson_content);

  // Retorna uma resposta de sucesso
  http_response_code(200);
  echo "Informações adicionadas com sucesso ao arquivo GeoJSON.";
} else {
  // Retorna um erro de método não permitido
  http_response_code(405);
  echo "Método não permitido. Utilize o método POST para enviar as informações.";
}
?>
