<?php
// Dados da conexão com o banco de dados
$servername = "localhost";
$username = "sanema75_Elieston";
$password = "200769Lua?";
$dbname = "sanema75_SMU1";

// Inicia a sessão
session_start();

// Verifica se os dados do formulário foram enviados
if ($_SERVER["REQUEST_METHOD"] == "POST") {
  // Obtém os valores dos campos do formulário
  $matricula = $_POST["matricula"];
  $senha = $_POST["senha"];

  // Cria a conexão com o banco de dados
  $conn = new mysqli($servername, $username, $password, $dbname);

  // Verifica se houve algum erro na conexão
  if ($conn->connect_error) {
    die("Erro na conexão com o banco de dados: " . $conn->connect_error);
  }

  // Prepara a consulta SQL para verificar as credenciais de login
  $sql = "SELECT * FROM usuarios WHERE matricula = '$matricula' AND senha = '$senha' AND validade != '' AND validade < 31";

  // Executa a consulta SQL
  $result = $conn->query($sql);

  // Verifica se foram encontradas linhas correspondentes no banco de dados
  if ($result->num_rows > 0) {
    // Define as variáveis de sessão
    $_SESSION["username"] = $matricula;
    $_SESSION["senha"] = $senha;
    
    // Redireciona para a página "teste.html"
    header("Location: /sanemap/index.html");
    exit;
  } else {
    // Redireciona de volta para a página de login com a mensagem de erro
    header("Location: /sanemap/log.html");
    exit;
  }

  // Fecha a conexão com o banco de dados
  $conn->close();
}