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
$nome = $_POST['nome'];
$matricula = $_POST['matricula'];
$telefone = $_POST['telefone'];
$codigo = $_POST['codigo'];
$codigo = $codigo . "60";

// Verifica se a matrícula já existe na tabela funcionarios
$sql_verifica_matricula = "SELECT * FROM funcionarios WHERE matricula = '$matricula'";
$result_verifica_matricula = mysqli_query($conn, $sql_verifica_matricula);

if (mysqli_num_rows($result_verifica_matricula) > 0) {
    // Verifica se a matrícula já existe na tabela informacoes
    $sql_verifica_matricula_info = "SELECT * FROM informacoes WHERE matricula = '$matricula'";
    $result_verifica_matricula_info = mysqli_query($conn, $sql_verifica_matricula_info);

    if (mysqli_num_rows($result_verifica_matricula_info) > 0) {
        // Se a matrícula já existe na tabela informacoes, atualiza o código
        $sql_atualiza_info = "UPDATE informacoes SET codigo = '$codigo' WHERE matricula = '$matricula'";

        if (mysqli_query($conn, $sql_atualiza_info)) {
            echo "Informações atualizadas com sucesso";
        } else {
            echo "Erro ao atualizar informações: " . mysqli_error($conn);
        }
    } else {
        // Insere as informações na tabela informacoes
        $sql_insere_info = "INSERT INTO informacoes (nome, matricula, telefone, codigo) VALUES ('$nome', '$matricula', '$telefone', '$codigo')";

        if (mysqli_query($conn, $sql_insere_info)) {
            echo "Informações inseridas com sucesso no banco de dados";
        } else {
            echo "Erro ao inserir informações: " . mysqli_error($conn);
        }
    }
} else {
    echo "Essa matrícula não corresponde a nenhum funcionário da Saneago.";
}

// Fecha a conexão com o banco de dados
mysqli_close($conn);
?>