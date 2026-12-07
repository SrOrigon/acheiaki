<?php
require_once __DIR__ . '/tenant_init.php';
require_once __DIR__ . '/funil_lib.php';

header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$body = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($body)) {
    $body = [];
}

$acao = strtolower(trim((string) ($_GET['action'] ?? $body['action'] ?? 'registrar')));

if ($acao === 'registrar') {
    require_once __DIR__ . '/saas_lib.php';
    if (function_exists('pedidozap_limite_requisicao') && !pedidozap_limite_requisicao('funil_registrar', 60, 60)) {
        http_response_code(429);
        echo json_encode(['success' => false, 'message' => 'Muitas requisições.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $evento = trim((string) ($body['evento'] ?? $_GET['evento'] ?? ''));
    $tenant = strtolower(trim((string) ($body['tenant'] ?? '')));
    if (!in_array($evento, pz_funil_eventos_validos(), true)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Evento de funil inválido.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $ok = pz_funil_registrar_evento($evento, $tenant);
    echo json_encode(['success' => $ok], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'relatorio') {
    require_once __DIR__ . '/auth_lib.php';
    $user = $body['auth']['user'] ?? $_GET['user'] ?? '';
    $pass = $body['auth']['pass'] ?? $_GET['pass'] ?? '';
    if (pedidozap_autorizado($user, $pass) !== 'master') {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Acesso restrito ao relatório Master.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode([
        'success' => true,
        'relatorio' => pz_funil_resumo_semanal(),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'message' => 'Ação desconhecida.'], JSON_UNESCAPED_UNICODE);
