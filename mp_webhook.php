<?php

/**
 * Notificações do Mercado Pago (assinaturas). O corpo recebido serve só como aviso:
 * o status real é sempre consultado de novo na API com o token do servidor.
 */
require_once __DIR__ . '/tenant_init.php';
require_once __DIR__ . '/saas_lib.php';
require_once __DIR__ . '/mercadopago_lib.php';
require_once __DIR__ . '/queue_lib.php';

header('Content-Type: application/json; charset=utf-8');

if (!pedidozap_limite_requisicao('mp_webhook', 120, 60)) {
    http_response_code(429);
    echo json_encode(['success' => false, 'message' => 'Limite de requisições excedido.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$rawBody = file_get_contents('php://input') ?: '';
$body = json_decode($rawBody, true);
if (!is_array($body)) {
    $body = [];
}

$tenantHint = preg_replace('/[^a-z0-9_-]/i', '', (string) ($_GET['tenant'] ?? ''));
$tipo = (string) ($body['type'] ?? $body['topic'] ?? $_GET['type'] ?? $_GET['topic'] ?? '');
$id = (string) ($body['data']['id'] ?? $_GET['data_id'] ?? $_GET['id'] ?? '');
$id = preg_replace('/[^A-Za-z0-9_-]/', '', $id);
$idLower = strtolower($id);

$saasCfg = pedidozap_saas_config();
$secrets = [];
$platSec = trim((string) ($saasCfg['mp_webhook_secret'] ?? ''));
if ($platSec !== '') {
    $secrets[] = $platSec;
}
if ($tenantHint !== '') {
    $credLoja = pz_mp_resolver_credenciais($tenantHint);
    $lojaSec = trim((string) ($credLoja['webhook_secret'] ?? ''));
    if ($lojaSec !== '' && !in_array($lojaSec, $secrets, true)) {
        $secrets[] = $lojaSec;
    }
}

if (!empty($secrets)) {
    $sigHeader = trim((string) ($_SERVER['HTTP_X_SIGNATURE'] ?? ''));
    $reqIdHeader = trim((string) ($_SERVER['HTTP_X_REQUEST_ID'] ?? ''));
    $sigOk = false;
    if ($sigHeader !== '') {
        $ts = '';
        $v1 = '';
        foreach (explode(',', $sigHeader) as $parte) {
            $kv = explode('=', trim($parte), 2);
            if (count($kv) === 2) {
                if (strtolower($kv[0]) === 'ts') {
                    $ts = trim($kv[1]);
                } elseif (strtolower($kv[0]) === 'v1') {
                    $v1 = strtolower(trim($kv[1]));
                }
            }
        }
        foreach ($secrets as $secItem) {
            if ($ts !== '' && $v1 !== '') {
                $manifestLower = "id:{$idLower};request-id:{$reqIdHeader};ts:{$ts};";
                $manifestOrig = "id:{$id};request-id:{$reqIdHeader};ts:{$ts};";
                if (hash_equals(hash_hmac('sha256', $manifestLower, $secItem), $v1)
                    || hash_equals(hash_hmac('sha256', $manifestOrig, $secItem), $v1)) {
                    $sigOk = true;
                    break;
                }
            } elseif (preg_match('/^[a-f0-9]{64}$/i', $sigHeader)) {
                if (hash_equals(hash_hmac('sha256', $rawBody, $secItem), strtolower($sigHeader))) {
                    $sigOk = true;
                    break;
                }
            }
        }
    }
    if (!$sigOk) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Assinatura de webhook inválida.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

Database::setTenant('default');
$resultado = ['success' => true, 'ignorado' => true];

if ($id !== '') {
    if ($tipo === 'subscription_preapproval' || $tipo === 'preapproval') {
        $syncSub = pedidozap_mp_sincronizar_assinatura($id);
        if (!empty($syncSub['success'])) {
            $resultado = $syncSub;
        } else {
            $jobId = pz_queue_push('mp.sync_subscription', ['kind' => 'preapproval', 'id' => $id], 'default');
            $resultado = ['success' => true, 'queued' => true, 'job_id' => $jobId];
        }
    } elseif ($tipo === 'subscription_authorized_payment' || $tipo === 'authorized_payment') {
        $syncAuth = null;
        [$codAuth, $pagAuth] = pedidozap_mp_request('GET', '/authorized_payments/' . $id);
        if ($codAuth === 200 && !empty($pagAuth['preapproval_id'])) {
            $syncAuth = pedidozap_mp_sincronizar_assinatura($pagAuth['preapproval_id']);
        }
        if (is_array($syncAuth) && !empty($syncAuth['success'])) {
            $resultado = $syncAuth;
        } else {
            $jobId = pz_queue_push('mp.sync_subscription', ['kind' => 'authorized_payment', 'id' => $id], 'default');
            $resultado = ['success' => true, 'queued' => true, 'job_id' => $jobId];
        }
    } elseif ($tipo === 'payment' || strpos($tipo, 'payment') !== false) {
        $syncDireto = $tenantHint !== ''
            ? pz_mp_sincronizar_pagamento_pedido($id, $tenantHint)
            : pedidozap_mp_sincronizar_pagamento($id);
        if (!empty($syncDireto['pago']) || !empty($syncDireto['success'])) {
            $resultado = $syncDireto;
        } else {
            if ($tenantHint !== '') {
                $jobId = pz_queue_push('mp.sync_order_payment', ['id' => $id, 'tenant' => $tenantHint], $tenantHint);
            } else {
                $jobId = pz_queue_push('mp.sync_payment', ['id' => $id], 'default');
            }
            $resultado = ['success' => true, 'queued' => true, 'job_id' => $jobId];
        }
    }
}

$logDir = __DIR__ . '/data/logs';
if (!is_dir($logDir)) {
    @mkdir($logDir, 0755, true);
}
@file_put_contents(
    $logDir . '/mp_webhook.log',
    date('c') . ' ' . $tipo . ' ' . $id . ' ' . json_encode($resultado, JSON_UNESCAPED_UNICODE) . "\n",
    FILE_APPEND | LOCK_EX
);

http_response_code(200);
echo json_encode(['success' => true], JSON_UNESCAPED_UNICODE);
