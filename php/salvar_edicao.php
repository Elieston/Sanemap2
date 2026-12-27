<?php
// Verifica se os dados do formulário foram enviados
if ($_SERVER["REQUEST_METHOD"] == "POST") {
  // Obtém os valores dos campos do formulário
  $userId = $_POST["id"];
  $nome = $_POST["nome"];
  $matricula = $_POST["matricula"];
  $telefone = $_POST["telefone"];
  $senha = $_POST["senha"];
  $validade = $_POST["validade"];

  // Dados da conexão com o banco de dados
  $servername = "localhost";
  $username = "id20681757_elieston";
  $password = "mxoVP)v1SemFL]V~";
  $dbname = "id20681757_sanapp";

  // Cria a conexão com o banco de dados
  $conn = new mysqli($servername, $username, $password, $dbname);

  // Verifica se houve algum erro na conexão
  if ($conn->connect_error) {
    die("Erro na conexão com o banco de dados: " . $conn->connect_error);
  }

  // Prepara a consulta SQL para atualizar os dados do usuário
  $sql = "UPDATE usuarios SET nome='$nome', matricula='$matricula', telefone='$telefone', senha='$senha', validade='$validade' WHERE id='$userId'";

  if ($conn->query($sql) === TRUE) {
    echo "Usuário atualizado com sucesso.";
  } else {
    echo "Erro ao atualizar o usuário: " . $conn->error;
  }

  // Fecha a conexão com o banco de dados
  $conn->close();
}
?>
