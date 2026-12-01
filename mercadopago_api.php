<?php

/**
 * API Unificada Mercado Pago (Checkout PIX, Checkout Pro, Checkout Transparente, OAuth, Pós-venda/Estorno e Admin).
 */
require_once __DIR__ . '/tenant_init.php';
require_once __DIR__ . '/auth_lib.php';
require_once __DIR__ . '/saas_lib.php';
require_once __DIR__ . '/mercadopago_lib.php';

$acao = trim((string) ($_GET['action'] ?? $_GET['acao'] ?? ''));

if ($acao === 'oauth_callback') {
    header('Content-Type: text/html; charset=utf-8');
    $code = trim((string) ($_GET['code'] ?? ''));
    $state = trim((string) ($_GET['state'] ?? ''));
    $erro = trim((string) ($_GET['error'] ?? ''));
    $slugState = pz_mp_oauth_validar_state($state);

    if ($erro !== '' || $code === '' || !$slugState) {
        http_response_code(400);
        echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Autorização Mercado Pago</title></head>'
            . '<body style="font-family:Inter,system-ui,sans-serif;background:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">'
            . '<div style="max-width:420px;background:#fff;padding:24px;border-radius:16px;border:1px solid #fecaca;text-align:center;">'
            . '<h2 style="margin:0 0 8px;color:#b91c1c;">Autorização não concluída</h2>'
            . '<p style="color:#475569;">Não foi possível validar o retorno OAuth do Mercado Pago.</p>'
            . '<a href="admin.html" style="display:inline-block;margin-top:10px;background:#4F46E5;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700;">Voltar ao painel</a>'
            . '</div></body></html>';
        exit;
    }

    $resOauth = pz_mp_oauth_trocar_codigo($slugState, $code);
    if (!empty($resOauth['success'])) {
        header('Location: admin.html?tenant=' . rawurlencode($slugState) . '&mp_oauth=ok#pagamentos');
        exit;
    }
    http_response_code(502);
    echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Erro OAuth</title></head>'
        . '<body style="font-family:Inter,system-ui,sans-serif;background:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">'
        . '<div style="max-width:420px;background:#fff;padding:24px;border-radius:16px;border:1px solid #fecaca;text-align:center;">'
        . '<h2 style="margin:0 0 8px;color:#b91c1c;">Falha ao conectar conta</h2>'
        . '<p style="color:#475569;">' . htmlspecialchars((string) ($resOauth['message'] ?? 'Tente novamente.'), ENT_QUOTES, 'UTF-8') . '</p>'
        . '<a href="admin.html?tenant=' . rawurlencode($slugState) . '" style="display:inline-block;margin-top:10px;background:#4F46E5;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:700;">Voltar ao painel</a>'
        . '</div></body></html>';
    exit;
}

header('Content-Type: application/json; charset=utf-8');
pz_cors_same_origin('GET, POST, OPTIONS', 'Content-Type');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$raw = file_get_contents('php://input');
$body = json_decode($raw ?: '', true);
if (!is_array($body)) {
    $body = [];
}

if ($acao === '') {
    $acao = trim((string) ($body['action'] ?? $body['acao'] ?? 'public_config'));
}

pedidozap_bootstrap_tenant($body);
$slug = pz_mp_normalizar_slug(Database::getTenant());

// -------------------------------------------------------------------------
// 1. ENDPOINTS PÚBLICOS DO CHECKOUT E RASTREIO (sem credenciais privadas)
// -------------------------------------------------------------------------
if ($acao === 'public_config') {
    echo json_encode([
        'success' => true,
        'tenant' => $slug,
        'mp' => pz_mp_config_publica($slug),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if (in_array($acao, ['criar_pix_pedido', 'criar_preferencia_pedido', 'pagar_cartao_pedido', 'consultar_status_pedido'], true)) {
    if (!pedidozap_limite_requisicao('mp_pub_' . $acao, 40, 60)) {
        http_response_code(429);
        echo json_encode(['success' => false, 'message' => 'Muitas tentativas seguidas. Aguarde um instante.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $orderId = trim((string) ($body['order_id'] ?? $body['id'] ?? $_GET['order_id'] ?? $_GET['id'] ?? ''));
    $codigo = trim((string) ($body['codigo'] ?? $body['c'] ?? $_GET['codigo'] ?? $_GET['c'] ?? ''));
    if ($orderId === '' || $codigo === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Identificador e código secreto do pedido são obrigatórios.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($acao === 'consultar_status_pedido') {
        $res = pz_mp_consultar_status_pedido($slug, $orderId, $codigo);
        if (empty($res['success'])) {
            http_response_code(404);
        }
        echo json_encode($res, JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($acao === 'criar_pix_pedido') {
        $payer = is_array($body['payer'] ?? null) ? $body['payer'] : [];
        $res = pz_mp_criar_pix_pedido($slug, $orderId, $codigo, $payer);
        if (empty($res['success'])) {
            http_response_code(400);
        }
        echo json_encode($res, JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($acao === 'criar_preferencia_pedido') {
        $res = pz_mp_criar_preferencia_pedido($slug, $orderId, $codigo);
        if (empty($res['success'])) {
            http_response_code(400);
        }
        echo json_encode($res, JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($acao === 'pagar_cartao_pedido') {
        $res = pz_mp_pagar_cartao_pedido($slug, $orderId, $codigo, $body);
        if (empty($res['success'])) {
            http_response_code(400);
        }
        echo json_encode($res, JSON_UNESCAPED_UNICODE);
        exit;
    }
}

if ($acao === 'criar_preferencia') {
    $orderIdPref = trim((string) ($body['order_id'] ?? $body['id'] ?? ''));
    $codigoPref = trim((string) ($body['codigo'] ?? $body['c'] ?? ''));
    if ($orderIdPref !== '' && $codigoPref !== '') {
        $res = pz_mp_criar_preferencia_pedido($slug, $orderIdPref, $codigoPref);
        if (empty($res['success'])) {
            http_response_code(400);
        }
        echo json_encode($res, JSON_UNESCAPED_UNICODE);
        exit;
    }
}

// -------------------------------------------------------------------------
// 2. ENDPOINTS PROTEGIDOS DO LOJISTA / SUPERADMIN (Auth + Tenant Isolation)
// -------------------------------------------------------------------------
$user = (string) ($body['auth']['user'] ?? $_GET['user'] ?? '');
$pass = (string) ($body['auth']['pass'] ?? $_GET['pass'] ?? '');
$papel = pedidozap_autorizado($user, $pass);

if (!$papel) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'Sessão expirada ou acesso não autorizado.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'testar_conexao_plataforma') {
    if ($papel !== 'master') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Acesso exclusivo do painel master.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $tokTest = trim((string) ($body['access_token'] ?? ''));
    if ($tokTest === '') {
        $saas = pedidozap_saas_config();
        $tokTest = trim((string) ($saas['mp_access_token'] ?? ''));
    }
    echo json_encode(pz_mp_testar_conexao($tokTest), JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'obter_config') {
    echo json_encode([
        'success' => true,
        'config' => pz_mp_config_admin($slug),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'salvar_config') {
    $cfgReq = is_array($body['config'] ?? null) ? $body['config'] : $body;
    $patch = [];
    foreach (['modo_credencial', 'ativo', 'aceita_pix_online', 'aceita_checkout_pro', 'aceita_cartao_transparente', 'parcelas_max', 'public_key', 'access_token', 'webhook_secret', 'remover_webhook_secret'] as $k) {
        if (array_key_exists($k, $cfgReq)) {
            $patch[$k] = $cfgReq[$k];
        }
    }
    $ok = pz_mp_salvar_config_loja($slug, $patch);
    echo json_encode([
        'success' => (bool) $ok,
        'config' => pz_mp_config_admin($slug),
        'message' => $ok ? 'Configurações do Mercado Pago salvas com segurança.' : 'Erro ao salvar configurações.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'remover_credenciais') {
    $ok = pz_mp_salvar_config_loja($slug, ['remover_credenciais' => true]);
    echo json_encode([
        'success' => (bool) $ok,
        'config' => pz_mp_config_admin($slug),
        'message' => 'Credenciais Mercado Pago removidas desta loja.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'testar_conexao') {
    $tok = trim((string) ($body['access_token'] ?? ''));
    if ($tok === '') {
        $cred = pz_mp_resolver_credenciais($slug);
        $tok = trim((string) ($cred['access_token'] ?? ''));
    }
    echo json_encode(pz_mp_testar_conexao($tok), JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'oauth_url') {
    echo json_encode(pz_mp_oauth_authorize_url($slug), JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'verificar_pagamento_pedido') {
    $orderId = trim((string) ($body['order_id'] ?? $body['id'] ?? ''));
    $res = pz_mp_consultar_status_pedido($slug, $orderId, '');
    echo json_encode($res, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'estornar_pagamento_pedido') {
    $orderId = trim((string) ($body['order_id'] ?? $body['id'] ?? ''));
    $valorParcial = isset($body['valor']) && is_numeric($body['valor']) ? (float) $body['valor'] : null;
    $res = pz_mp_estornar_pagamento_pedido($slug, $orderId, $valorParcial);
    echo json_encode($res, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'listar_pagamentos') {
    $limite = (int) ($body['limite'] ?? $_GET['limite'] ?? 20);
    echo json_encode(pz_mp_listar_pagamentos_loja($slug, $limite), JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'criar_preferencia') {
    $cred = pz_mp_resolver_credenciais($slug);
    $tok = trim((string) ($cred['access_token'] ?? ''));
    if ($tok === '') {
        $tok = trim((string) (pedidozap_saas_config()['mp_access_token'] ?? ''));
    }
    if ($tok === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Access Token do Mercado Pago não configurado.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $itensReq = is_array($body['items'] ?? null) ? $body['items'] : [];
    if (empty($itensReq)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Informe items ou order_id + codigo para criar a preferência.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $itensMp = [];
    foreach (array_slice($itensReq, 0, 20) as $it) {
        if (!is_array($it)) {
            continue;
        }
        $titulo = trim((string) ($it['title'] ?? 'Item'));
        $qtd = max(1, (int) ($it['quantity'] ?? 1));
        $preco = round((float) ($it['unit_price'] ?? 0), 2);
        if ($titulo !== '' && $preco > 0) {
            $itensMp[] = [
                'title' => substr($titulo, 0, 120),
                'quantity' => $qtd,
                'currency_id' => 'BRL',
                'unit_price' => $preco,
            ];
        }
    }
    if (empty($itensMp)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Nenhum item válido com unit_price > 0 informado.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $baseUrl = function_exists('pedidozap_base_url') ? rtrim(pedidozap_base_url(), '/') : '';
    $extRef = trim((string) ($body['external_reference'] ?? ('adm|' . $slug . '|' . bin2hex(random_bytes(4)))));
    $pref = [
        'items' => $itensMp,
        'external_reference' => $extRef,
    ];
    if ($baseUrl !== '') {
        $pref['back_urls'] = [
            'success' => $baseUrl . '/admin.html?mp_status=approved',
            'pending' => $baseUrl . '/admin.html?mp_status=pending',
            'failure' => $baseUrl . '/admin.html?mp_status=failure',
        ];
        if (strpos($baseUrl, 'https://') === 0) {
            $pref['auto_return'] = 'approved';
            $pref['notification_url'] = $baseUrl . '/mp_webhook.php?tenant=' . rawurlencode($slug);
        }
    }
    [$hc, $resp] = pz_mp_sdk_criar_preferencia($pref, $tok);
    if (!in_array($hc, [200, 201], true) || empty($resp['id'])) {
        http_response_code(502);
        echo json_encode(['success' => false, 'http_code' => $hc, 'message' => (string) ($resp['message'] ?? 'Falha ao criar preferência Checkout Pro.')], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode([
        'success' => true,
        'preference_id' => (string) $resp['id'],
        'init_point' => (string) ($resp['init_point'] ?? ''),
        'sandbox_init_point' => (string) ($resp['sandbox_init_point'] ?? ''),
        'sdk_instalado' => pz_mp_sdk_instalado(),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'message' => 'Ação desconhecida na API Mercado Pago.'], JSON_UNESCAPED_UNICODE);
