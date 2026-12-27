<?php
if ($_SERVER["REQUEST_METHOD"] == "POST") {
    // Leitura do arquivo .geojson
    $arquivo = 'regset2.geojson';
    $dados = file_get_contents($arquivo);
    $geojson = json_decode($dados, true);

    // Recebe os dados do formulário
    $enderecos = $_POST['enderecos'];
    $observacoes = $_POST['observacoes'];
    $coordenadas = $_POST['coordenadas'];

    // Adiciona as informações para cada marcador
    foreach ($enderecos as $key => $endereco) {
        $novoMarcador = array(
            "type" => "Feature",
            "properties" => array(
                "markerCoordinates" => array(
                    array(
                        "type" => "Feature",
                        "properties" => array(
                            "tipo" => "in",
                            "endereço" => $endereco,
                            "observações" => $observacoes[$key]
                        ),
                        "geometry" => array(
                            "coordinates" => explode(",", $coordenadas[$key]),
                            "type" => "Point"
                        )
                    )
                ),
                "endereço" => $endereco,
                "observações" => $observacoes[$key]
            ),
            "geometry" => array(
                "coordinates" => array(), // coordenadas vazias para manter a estrutura
                "type" => "Polygon"
            )
        );

        // Adiciona o novo marcador à lista de features
        $geojson["features"][] = $novoMarcador;
    }

    // Converte de volta para JSON
    $novo_geojson = json_encode($geojson, JSON_PRETTY_PRINT);

    // Escreve de volta no arquivo .geojson
    file_put_contents($arquivo, $novo_geojson);

    echo "Informações inseridas com sucesso no arquivo .geojson!";
}
?>
