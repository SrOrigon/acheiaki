<?php
header('Content-Type: application/json; charset=utf-8');
require_once 'tenant_init.php';
require_once 'pedido_acesso.php';
require_once 'realtime_lib.php';

$data = json_decode(file_get_contents('php://input'), true);
pedidozap_bootstrap_tenant(is_array($data) ? $data : null);

if (!is_array($data)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Dados inválidos.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$id = (string) ($data['id'] ?? '');
$lat = $data['lat'] ?? null;
$lng = $data['lng'] ?? null;

if ($id === '' || !is_numeric($lat) || !is_numeric($lng)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Parâmetros ausentes.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$latF = (float) $lat;
$lngF = (float) $lng;
if ($latF < -90.0 || $latF > 90.0 || $lngF < -180.0 || $lngF > 180.0) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'Coordenadas inválidas.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$chaveEnt = (string) ($data['k'] ?? ($_GET['k'] ?? ''));
if (!pz_entregador_ok($chaveEnt) && !pz_admin_ok()) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'Apenas o entregador autenticado ou o painel da loja pode atualizar o GPS.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$pedido = null;
foreach (Database::read('pedidos.json') as $order) {
    if (is_array($order) && (string) ($order['id'] ?? '') === $id) {
        $pedido = $order;
        break;
    }
}

if (!$pedido) {
    http_response_code(404);
    echo json_encode(['success' => false, 'message' => 'Pedido não encontrado.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (Database::updateOrderLocation($id, $latF, $lngF)) {
    pz_realtime_publicar(Database::getTenant(), 'pedido_gps', [
        'id' => $id,
        'lat' => $latF,
        'lng' => $lngF,
    ]);
    echo json_encode(['success' => true]);
} else {
    echo json_encode(['success' => false, 'message' => 'Não foi possível atualizar a localização.'], JSON_UNESCAPED_UNICODE);
}
