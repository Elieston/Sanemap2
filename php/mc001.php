<?php
// Conexão com o banco de dados MySQL
$servername = "localhost";
$username = "id20681757_elieston";
$password = "mxoVP)v1SemFL]V~";
$dbname = "id20681757_sanapp";

$conn = mysqli_connect($servername, $username, $password, $dbname);

// Verificação da conexão
if (!$conn) {
    die("Conexão falhou: " . mysqli_connect_error());
}
// Recebe as informações enviadas via HTTP POST
$dados = $_POST['dados'];

// Substitui a barra "/" por quebra de linha "\n"
$dados = str_replace("/", "\n", $dados);

// Salva as informações em um arquivo CSV
$filename = 'dados_' . date('Y-m-d') . '.csv'; // nome do arquivo será dados_YYYY-MM-DD.csv
$header = array('lat', 'lon', 'endereço', 'rede(tipo)', 'profundidade', 'lado', 'observações', 'distância', 'data de inclusão');

// abre o arquivo para escrita
$file = fopen($filename, 'a');

// adiciona o cabeçalho do arquivo CSV
if(filesize($filename) == 0) { // verifica se o arquivo está vazio
    fwrite($file, implode(',', $header) . "\n");
}

// adiciona as informações recebidas no arquivo CSV
$row = explode(',', $dados);
array_walk($row, function(&$value, $key) { $value = str_replace('"', '', $value); }); // remove as aspas de cada valor
fwrite($file, implode(',', $row) . "\n");

// fecha o arquivo
fclose($file);
?>