<?php
// Conecte-se ao banco de dados
$servername = "localhost";
$username = "sanema75_Elieston";
$password = "200769Lua?";
$dbname = "sanema75_SMU1";

try {
    $conn = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8", $username, $password);
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die("Erro ao conectar ao banco de dados: " . $e->getMessage());
}

// Atualize o campo "validade" para todos os usuários
$sql = "UPDATE usuarios SET validade = validade + 1";
$conn->exec($sql);

echo "A atualização foi realizada com sucesso!";
?>