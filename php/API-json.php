<?php
// Conexão com o banco de dados
$servername = "localhost";
$username = "sanema75_Elieston";
$password = "200769Lua?";
$dbname = "sanema75_SMU1";

// Criar conexão
$conn = new mysqli($servername, $username, $password, $database);

// Verificar conexão
if ($conn->connect_error) {
    die("Falha na conexão com o banco de dados: " . $conn->connect_error);
}

// Consulta SQL para obter os marcadores
$sql = "SELECT *, lat(WKT) AS longitude, lon(WKT) AS latitude FROM points";
$result = $conn->query($sql);

// Verificar se há resultados e formatar os dados em JSON
if ($result->num_rows > 0) {
    $markers = array();
    while ($row = $result->fetch_assoc()) {
        $marker = array(
            "endereco" => $row["endereço"],
            "rede" => $row["rede(tipo)"],
            "profundidade" => $row["profundidade"],
            "lado" => $row["lado"],
            "observacoes" => $row["observações"],
            "distancia" => $row["distância"],
            "data_de_inclusao" => $row["data de inclusão"],
            "identificador" => $row["identificador"],
            "longitude" => $row["lon"],
            "latitude" => $row["lat"]
            // Adicione mais campos conforme necessário
        );
        $markers[] = $marker;
    }
    echo json_encode($markers);
} else {
    echo "0 resultados";
}

// Fechar conexão com o banco de dados
$conn->close();
?>
