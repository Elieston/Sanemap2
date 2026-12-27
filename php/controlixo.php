<?php
// Recebe as informações enviadas via HTTP POST
if ($_SERVER["REQUEST_METHOD"] == "POST") {
  $lat = $_POST['lat'];
  $lon = $_POST['lon'];
  $endereco = $_POST['endereco'];
  $servico = $_POST['servico']; // Modificado para corresponder ao nome do campo no formulário HTML
  $observacoes = $_POST['observacoes'];
  $data_inclusao = date('Y-m-d H:i:s'); // data de inclusão será a data atual
  $data_execuçao = "";

  // Preparar o array para o GeoJSON
  $feature = array(
    "type" => "Feature",
    "properties" => array(
      "endereço" => $endereco,
      "Tipo de serviço" => $servico, // Modificado para corresponder ao nome do campo no GeoJSON
      "observações" => $observacoes,
      "data de inclusão" => $data_inclusao,
      "data de execução" => $data_execuçao
    ),
    "geometry" => array(
      "type" => "Point",
      "coordinates" => array((float) $lon, (float) $lat)
    )
  );

  // Caminho para o arquivo GeoJSON
  $filename = '../data/maplixo.geojson';

  // Lê o conteúdo atual do GeoJSON
  $geojson_content = file_get_contents($filename);
  $geojson = json_decode($geojson_content, true);

  // Adiciona o novo marcador ao GeoJSON
  $geojson["features"][] = $feature;

  // Converte o GeoJSON de volta para uma string e escreve no arquivo
  $new_geojson_content = json_encode($geojson, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
  file_put_contents($filename, $new_geojson_content);

  // Retorna uma resposta de sucesso
  http_response_code(200);
  //echo "Informações adicionadas com sucesso ao arquivo GeoJSON.";
  //a artir daqui o php trabalha com outro arquivo geojson
  // Caminho para o arquivo GeoJSON
  $filename = '../data/mappop.geojson';

  // Lê o conteúdo atual do GeoJSON
  $geojson_content = file_get_contents($filename);
  $geojson = json_decode($geojson_content, true);

  // Adiciona o novo marcador ao GeoJSON
  $geojson["features"][] = $feature;

  // Converte o GeoJSON de volta para uma string e escreve no arquivo
  $new_geojson_content = json_encode($geojson, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
  file_put_contents($filename, $new_geojson_content);

  // Retorna uma resposta de sucesso
  http_response_code(200);
  //echo "Informações adicionadas com sucesso ao arquivo GeoJSON.";
  echo "Tipo de serviço recebido: " . $servico;

} else {

  // Retorna um erro de método não permitido
  http_response_code(405);
  echo "Método não permitido. Utilize o método POST para enviar as informações.";
}
?>
