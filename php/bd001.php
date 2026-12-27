<?php
// Dados da conexão com o banco de dados
$servername = "localhost";
$username = "sanema75_Elieston";
$password = "200769Lua?";
$dbname = "sanema75_SMU1";

// Verifica se os dados do formulário de cadastro foram enviados
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['nome']) && isset($_POST['matricula']) && isset($_POST['telefone']) && isset($_POST['senha']) && isset($_POST['email'])) {
  // Obtém os valores dos campos do formulário de cadastro
  $nome = $_POST["nome"];
  $matricula = $_POST["matricula"];
  $telefone = $_POST["telefone"];
  $senha = $_POST["senha"];
  $email = $_POST["email"];

  // Cria a conexão com o banco de dados
  $conn = new mysqli($servername, $username, $password, $dbname);

  // Verifica se houve algum erro na conexão
  if ($conn->connect_error) {
    die("Erro na conexão com o banco de dados: " . $conn->connect_error);
  }

  // Prepara a consulta SQL para inserir os dados na tabela de usuários
  $sql = "INSERT INTO usuarios (nome, matricula, telefone, senha, email)
          VALUES ('$nome', '$matricula', '$telefone', '$senha', '$email')";

  // Executa a consulta SQL
  if ($conn->query($sql) === TRUE) {
    echo "Usuário cadastrado com sucesso!";
  } else {
    echo "Erro ao cadastrar o usuário: " . $conn->error;
  }

  // Fecha a conexão com o banco de dados
  $conn->close();
}

// Verifica se os dados do formulário de login foram enviados
if ($_SERVER["REQUEST_METHOD"] == "POST" && isset($_POST['matricula']) && isset($_POST['senha'])) {
  // Obtém os valores dos campos do formulário de login
  $matricula = $_POST["matricula"];
  $senha = $_POST["senha"];

  // Cria a conexão com o banco de dados
  $conn = new mysqli($servername, $username, $password, $dbname);

  // Verifica se houve algum erro na conexão
  if ($conn->connect_error) {
    die("Erro na conexão com o banco de dados: " . $conn->connect_error);
  }

  // Prepara a consulta SQL para verificar as credenciais de login
  $sql = "SELECT * FROM usuarios WHERE matricula = '$matricula' AND senha = '$senha'";

  // Executa a consulta SQL
  $result = $conn->query($sql);

  // Verifica se foram encontradas linhas correspondentes no banco de dados
  if ($result->num_rows > 0) {
    echo "Login realizado com sucesso!";
    
    // Obtém o ID do usuário logado
    $row = $result->fetch_assoc();
    $user_id = $row['id'];
    
    // Gera um token aleatório
    $token = bin2hex(random_bytes(32));

    // Define a data de expiração para 7 dias a partir de agora
    $expiration_date = date('Y-m-d H:i:s', strtotime('+7 days'));

    // Insere os dados do cookie no banco de dados
    $sql = "INSERT INTO cookies (user_id, token, expiration_date)
            VALUES ('$user_id', '$token', '$expiration_date')";

    if ($conn->query($sql) === TRUE) {
      // Define o cookie no navegador do usuário
      setcookie('token', $token, strtotime($expiration_date), '/');

      // Realiza as ações necessárias após o login
      // Redirecionar o usuário, exibir conteúdo restrito, etc.
    } else {
      echo "Erro ao inserir o cookie: " . $conn->error;
    }
  } else {
    echo "Credenciais inválidas. Tente novamente.";
  }

  // Fecha a conexão com o banco de dados
  $conn->close();
}
