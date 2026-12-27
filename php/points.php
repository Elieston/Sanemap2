<?php
// Verifica se o formulário foi enviado
if ($_SERVER["REQUEST_METHOD"] == "POST") {
    // Conexão com o banco de dados
$host = "localhost";
$user = "sanema75_Elieston";
$password = "200769Lua?";
$db = "sanema75_SMU1";

// Cria a conexão
    $conn = new mysqli($servername, $username, $password, $dbname);

    // Verifica se a conexão foi estabelecida com sucesso
    if ($conn->connect_error) {
        die("Falha na conexão com o banco de dados: " . $conn->connect_error);
    }

    // Prepara as variáveis para inserção no banco de dados
    $lat = $_POST['lat'];
    $lon = $_POST['lon'];
    $endereco = $_POST['endereco'];
    $rede = $_POST['rede'];
    $profundidade = $_POST['profundidade'];
    $distancia = $_POST['distancia'];
    $lado = $_POST['lado'];
    $observacoes = $_POST['observacoes'];

    // Query SQL para inserir os dados no banco de dados
    $sql = "INSERT INTO points (latitude, longitude, endereco, rede, profundidade, distancia, lado, observacoes) VALUES ('$lat', '$lon', '$endereco', '$rede', '$profundidade', '$distancia', '$lado', '$observacoes')";

    // Executa a query
    if ($conn->query($sql) === TRUE) {
        echo "Registro inserido com sucesso!";
    } else {
        echo "Erro ao inserir o registro: " . $conn->error;
    }

    // Fecha a conexão com o banco de dados
    $conn->close();
}
?>