<?php

/**
 * Biblioteca Unificada e Segura da API Mercado Pago (AcheIAki)
 * Base URL oficial: https://api.mercadopago.com
 *
 * Regras de segurança:
 * - Access Token, Webhook Secret e Client Secret NUNCA são enviados ao navegador ou APIs públicas.
 * - Credenciais privadas salvas pelo painel são criptografadas em repouso (AES-256-GCM + ACHEIAKI_APP_SECRET).
 * - Toda chamada à API do Mercado Pago sai exclusivamente do servidor em HTTPS com Authorization Bearer + X-Idempotency-Key.
 * - Valores de pedidos são sempre calculados e validados no servidor antes de cobrar ou aprovar.
 */
require_once __DIR__ . '/tenant_init.php';
require_once __DIR__ . '/auth_lib.php';
require_once __DIR__ . '/saas_lib.php';
require_once __DIR__ . '/store_schema.php';
require_once __DIR__ . '/gestao_lib.php';
require_once __DIR__ . '/realtime_lib.php';
require_once __DIR__ . '/pdv_lib.php';
require_once __DIR__ . '/push_lib.php';
require_once __DIR__ . '/whatsapp_lib.php';
require_once __DIR__ . '/cache_lib.php';

if (is_file(__DIR__ . '/vendor/autoload.php')) {
    require_once __DIR__ . '/vendor/autoload.php';
}

function pz_mp_sdk_instalado()
{
    return class_exists('\\MercadoPago\\MercadoPagoConfig')
        && class_exists('\\MercadoPago\\Client\\Preference\\PreferenceClient')
        && class_exists('\\MercadoPago\\Client\\Payment\\PaymentClient');
}

function pz_mp_normalizar_slug($slug)
{
    $s = preg_replace('/[^a-z0-9_-]/i', '', (string) $slug);
    return $s !== '' ? strtolower($s) : 'default';
}

function pz_mp_chave_cripto()
{
    $segredo = function_exists('pedidozap_app_secret') ? (string) pedidozap_app_secret() : '';
    if ($segredo === '') {
        $segredo = (string) (function_exists('pz_db_env_val') ? pz_db_env_val('ACHEIAKI_APP_SECRET') : getenv('ACHEIAKI_APP_SECRET'));
    }
    if ($segredo === '') {
        $segredo = __DIR__ . '|acheiaki_mp_fallback_key';
    }
    return hash('sha256', 'mp-aes256:' . $segredo, true);
}

function pz_mp_criptografar($valor)
{
    $limpo = trim((string) $valor);
    if ($limpo === '') {
        return '';
    }
    if (strpos($limpo, 'enc:v1:') === 0) {
        return $limpo;
    }
    if (function_exists('openssl_encrypt') && function_exists('random_bytes')) {
        $iv = random_bytes(12);
        $tag = '';
        $cifrado = @openssl_encrypt($limpo, 'aes-256-gcm', pz_mp_chave_cripto(), OPENSSL_RAW_DATA, $iv, $tag);
        if ($cifrado !== false && $tag !== '') {
            return 'enc:v1:' . base64_encode($iv . $tag . $cifrado);
        }
    }
    return $limpo;
}

function pz_mp_descriptografar($valor)
{
    $txt = trim((string) $valor);
    if ($txt === '') {
        return '';
    }
    if (strpos($txt, 'enc:v1:') !== 0) {
        return $txt;
    }
    if (!function_exists('openssl_decrypt')) {
        return '';
    }
    $raw = base64_decode(substr($txt, 7), true);
    if ($raw === false || strlen($raw) <= 28) {
        return '';
    }
    $iv = substr($raw, 0, 12);
    $tag = substr($raw, 12, 16);
    $cifrado = substr($raw, 28);
    $dec = @openssl_decrypt($cifrado, 'aes-256-gcm', pz_mp_chave_cripto(), OPENSSL_RAW_DATA, $iv, $tag);
    return $dec === false ? '' : trim((string) $dec);
}

function pz_mp_mascarar_final($token)
{
    $t = trim((string) $token);
    if ($t === '') {
        return '';
    }
    return strlen($t) > 4 ? substr($t, -4) : str_repeat('*', strlen($t));
}

function pz_mp_eh_token_teste($token)
{
    return strpos(trim((string) $token), 'TEST-') === 0;
}

function pz_mp_ler_config_loja($slug = null)
{
    $slug = pz_mp_normalizar_slug($slug ?: Database::getTenant());
    $anterior = Database::getTenant();
    Database::setTenant($slug);
    $salvo = Database::readStrict('mp_config.json');
    Database::setTenant($anterior);
    if (!is_array($salvo)) {
        $salvo = [];
    }

    $token = pz_mp_descriptografar(!empty($salvo['access_token_enc']) ? $salvo['access_token_enc'] : ($salvo['access_token'] ?? ''));
    $whSecret = pz_mp_descriptografar(!empty($salvo['webhook_secret_enc']) ? $salvo['webhook_secret_enc'] : ($salvo['webhook_secret'] ?? ''));
    $refresh = pz_mp_descriptografar($salvo['oauth_refresh_token_enc'] ?? '');

    return [
        'modo_credencial' => ($salvo['modo_credencial'] ?? 'proprio') === 'plataforma' ? 'plataforma' : 'proprio',
        'ativo' => !empty($salvo['ativo']),
        'aceita_pix_online' => !array_key_exists('aceita_pix_online', $salvo) || !empty($salvo['aceita_pix_online']),
        'aceita_checkout_pro' => !array_key_exists('aceita_checkout_pro', $salvo) || !empty($salvo['aceita_checkout_pro']),
        'aceita_cartao_transparente' => !empty($salvo['aceita_cartao_transparente']),
        'parcelas_max' => max(1, min(12, (int) ($salvo['parcelas_max'] ?? 6))),
        'public_key' => trim((string) ($salvo['public_key'] ?? '')),
        'access_token' => $token,
        'webhook_secret' => $whSecret,
        'oauth_connected' => !empty($salvo['oauth_connected']),
        'oauth_user_id' => trim((string) ($salvo['oauth_user_id'] ?? '')),
        'oauth_email' => trim((string) ($salvo['oauth_email'] ?? '')),
        'oauth_refresh_token' => $refresh,
        'oauth_expires_at' => trim((string) ($salvo['oauth_expires_at'] ?? '')),
        'atualizado_em' => trim((string) ($salvo['atualizado_em'] ?? '')),
    ];
}

function pz_mp_salvar_config_loja($slug, array $patch)
{
    $slug = pz_mp_normalizar_slug($slug ?: Database::getTenant());
    $anterior = Database::getTenant();
    Database::setTenant($slug);
    $salvo = Database::readStrict('mp_config.json');
    if (!is_array($salvo)) {
        $salvo = [];
    }

    if (isset($patch['modo_credencial']) && in_array($patch['modo_credencial'], ['proprio', 'plataforma'], true)) {
        $salvo['modo_credencial'] = $patch['modo_credencial'];
    }
    if (array_key_exists('ativo', $patch)) {
        $salvo['ativo'] = (bool) $patch['ativo'];
    }
    if (array_key_exists('aceita_pix_online', $patch)) {
        $salvo['aceita_pix_online'] = (bool) $patch['aceita_pix_online'];
    }
    if (array_key_exists('aceita_checkout_pro', $patch)) {
        $salvo['aceita_checkout_pro'] = (bool) $patch['aceita_checkout_pro'];
    }
    if (array_key_exists('aceita_cartao_transparente', $patch)) {
        $salvo['aceita_cartao_transparente'] = (bool) $patch['aceita_cartao_transparente'];
    }
    if (array_key_exists('parcelas_max', $patch)) {
        $salvo['parcelas_max'] = max(1, min(12, (int) $patch['parcelas_max']));
    }
    if (array_key_exists('public_key', $patch)) {
        $pk = preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string) $patch['public_key']));
        $salvo['public_key'] = substr($pk, 0, 140);
    }
    if (array_key_exists('access_token', $patch)) {
        $tk = trim((string) $patch['access_token']);
        if ($tk !== '') {
            $salvo['access_token_enc'] = pz_mp_criptografar($tk);
            unset($salvo['access_token']);
        }
    }
    if (array_key_exists('webhook_secret', $patch)) {
        $ws = trim((string) $patch['webhook_secret']);
        if ($ws !== '') {
            $salvo['webhook_secret_enc'] = pz_mp_criptografar($ws);
            unset($salvo['webhook_secret']);
        }
    }
    if (!empty($patch['remover_credenciais'])) {
        unset(
            $salvo['access_token'],
            $salvo['access_token_enc'],
            $salvo['webhook_secret'],
            $salvo['webhook_secret_enc'],
            $salvo['oauth_refresh_token_enc']
        );
        $salvo['public_key'] = '';
        $salvo['oauth_connected'] = false;
        $salvo['oauth_user_id'] = '';
        $salvo['oauth_email'] = '';
        $salvo['oauth_expires_at'] = '';
        $salvo['ativo'] = false;
    }
    if (!empty($patch['remover_webhook_secret'])) {
        unset($salvo['webhook_secret'], $salvo['webhook_secret_enc']);
    }

    $salvo['atualizado_em'] = date('Y-m-d H:i:s');
    $ok = Database::write('mp_config.json', $salvo);
    Database::setTenant($anterior);

    if (function_exists('pz_cache_del')) {
        pz_cache_del('pub_store_json_' . $slug);
        pz_cache_del('pub_store_json_' . $slug . '_int');
    }

    return $ok;
}

function pz_mp_resolver_credenciais($slug = null)
{
    $slug = pz_mp_normalizar_slug($slug ?: Database::getTenant());
    $loja = pz_mp_ler_config_loja($slug);
    $saas = pedidozap_saas_config();

    $tokenLoja = trim((string) ($loja['access_token'] ?? ''));
    $pkLoja = trim((string) ($loja['public_key'] ?? ''));
    $whLoja = trim((string) ($loja['webhook_secret'] ?? ''));

    $tokenPlat = trim((string) ($saas['mp_access_token'] ?? ''));
    $pkPlat = trim((string) ($saas['mp_public_key'] ?? ''));
    $whPlat = trim((string) ($saas['mp_webhook_secret'] ?? ''));

    $usarPlataforma = ($loja['modo_credencial'] === 'plataforma') && $tokenPlat !== '';
    $tokenFinal = $usarPlataforma ? $tokenPlat : $tokenLoja;
    $pkFinal = $usarPlataforma ? $pkPlat : $pkLoja;
    $whFinal = $usarPlataforma ? $whPlat : ($whLoja !== '' ? $whLoja : $whPlat);

    return [
        'slug' => $slug,
        'origem' => $usarPlataforma ? 'plataforma' : 'proprio',
        'ativo' => !empty($loja['ativo']) && $tokenFinal !== '',
        'credenciais_prontas' => $tokenFinal !== '',
        'access_token' => $tokenFinal,
        'public_key' => $pkFinal,
        'webhook_secret' => $whFinal,
        'modo_teste' => pz_mp_eh_token_teste($tokenFinal),
        'aceita_pix_online' => !empty($loja['aceita_pix_online']),
        'aceita_checkout_pro' => !empty($loja['aceita_checkout_pro']),
        'aceita_cartao_transparente' => !empty($loja['aceita_cartao_transparente']) && $pkFinal !== '',
        'parcelas_max' => (int) ($loja['parcelas_max'] ?? 6),
        'loja' => $loja,
        'plataforma_pronta' => $tokenPlat !== '',
        'oauth_habilitado' => trim((string) ($saas['mp_client_id'] ?? '')) !== '' && trim((string) ($saas['mp_client_secret'] ?? '')) !== '',
    ];
}

/**
 * Dados seguros para vitrine pública / checkout do comprador (NUNCA inclui access_token nem webhook_secret).
 */
function pz_mp_config_publica($slug = null)
{
    $res = pz_mp_resolver_credenciais($slug);
    $ativo = !empty($res['ativo']) && !empty($res['credenciais_prontas']);
    return [
        'ativo' => $ativo,
        'pix_online' => $ativo && !empty($res['aceita_pix_online']),
        'checkout_pro' => $ativo && !empty($res['aceita_checkout_pro']),
        'cartao_transparente' => $ativo && !empty($res['aceita_cartao_transparente']) && $res['public_key'] !== '',
        'parcelas_max' => (int) ($res['parcelas_max'] ?? 6),
        'public_key' => $ativo ? (string) ($res['public_key'] ?? '') : '',
        'modo_teste' => $ativo && !empty($res['modo_teste']),
        'sdk_instalado' => pz_mp_sdk_instalado(),
    ];
}

/**
 * Visão segura para o painel administrativo da loja (tokens sempre mascarados).
 */
function pz_mp_config_admin($slug = null)
{
    $slug = pz_mp_normalizar_slug($slug ?: Database::getTenant());
    $res = pz_mp_resolver_credenciais($slug);
    $loja = $res['loja'];
    $baseUrl = function_exists('pedidozap_base_url') ? pedidozap_base_url() : '';

    return [
        'slug' => $slug,
        'modo_credencial' => $loja['modo_credencial'],
        'ativo' => !empty($loja['ativo']),
        'credenciais_prontas' => !empty($res['credenciais_prontas']),
        'token_configurado' => $loja['access_token'] !== '',
        'token_final' => pz_mp_mascarar_final($loja['access_token']),
        'modo_teste' => $res['modo_teste'],
        'public_key' => (string) ($loja['public_key'] ?? ''),
        'webhook_secret_configurado' => $loja['webhook_secret'] !== '',
        'aceita_pix_online' => !empty($loja['aceita_pix_online']),
        'aceita_checkout_pro' => !empty($loja['aceita_checkout_pro']),
        'aceita_cartao_transparente' => !empty($loja['aceita_cartao_transparente']),
        'parcelas_max' => (int) ($loja['parcelas_max'] ?? 6),
        'plataforma_disponivel' => !empty($res['plataforma_pronta']),
        'oauth_habilitado' => !empty($res['oauth_habilitado']),
        'oauth_connected' => !empty($loja['oauth_connected']),
        'oauth_user_id' => (string) ($loja['oauth_user_id'] ?? ''),
        'oauth_email' => (string) ($loja['oauth_email'] ?? ''),
        'webhook_url' => rtrim($baseUrl, '/') . '/mp_webhook.php?tenant=' . rawurlencode($slug),
        'atualizado_em' => (string) ($loja['atualizado_em'] ?? ''),
    ];
}

/**
 * Cliente HTTP oficial HTTPS para https://api.mercadopago.com
 */
function pz_mp_api_call($metodo, $caminho, $corpo = null, $accessToken = '', $idempotencyKey = '')
{
    $token = trim((string) $accessToken);
    if ($token === '') {
        return [0, ['message' => 'Access Token do Mercado Pago não configurado.'], 'missing_token'];
    }
    if (!function_exists('curl_init')) {
        return [0, ['message' => 'Extensão cURL indisponível no servidor.'], 'missing_curl'];
    }

    $metodoUp = strtoupper(trim((string) $metodo)) ?: 'GET';
    $url = (strpos($caminho, 'https://') === 0)
        ? $caminho
        : ('https://api.mercadopago.com' . (strpos($caminho, '/') === 0 ? $caminho : '/' . $caminho));

    $headers = [
        'Authorization: Bearer ' . $token,
        'Content-Type: application/json',
        'Accept: application/json',
    ];
    if ($metodoUp === 'POST' || $metodoUp === 'PUT') {
        $idem = trim((string) $idempotencyKey);
        if ($idem === '') {
            $idem = function_exists('random_bytes') ? bin2hex(random_bytes(16)) : sha1(uniqid('mp_', true));
        }
        $headers[] = 'X-Idempotency-Key: ' . substr(preg_replace('/[^a-zA-Z0-9._-]/', '', $idem), 0, 64);
    }

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $metodoUp,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    if ($corpo !== null) {
        $json = is_string($corpo) ? $corpo : json_encode($corpo, JSON_UNESCAPED_UNICODE);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $json);
    }

    $resposta = curl_exec($ch);
    $curlErr = curl_error($ch);
    $codigo = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($resposta === false) {
        return [$codigo, ['message' => 'Falha de comunicação HTTPS com Mercado Pago: ' . ($curlErr ?: 'erro de rede')], $curlErr ?: 'network_error'];
    }
    $dados = json_decode((string) $resposta, true);
    return [$codigo, is_array($dados) ? $dados : ['raw_non_json' => substr((string) $resposta, 0, 240)], ''];
}

function pz_mp_sdk_criar_preferencia(array $pref, $accessToken, $idempotencyKey = '')
{
    $token = trim((string) $accessToken);
    if (pz_mp_sdk_instalado() && $token !== '') {
        try {
            \MercadoPago\MercadoPagoConfig::setAccessToken($token);
            $client = new \MercadoPago\Client\Preference\PreferenceClient();
            $opts = null;
            if (class_exists('\\MercadoPago\\Client\\Common\\RequestOptions') && $idempotencyKey !== '') {
                $opts = new \MercadoPago\Client\Common\RequestOptions();
                $opts->setCustomHeaders(['X-Idempotency-Key: ' . substr(preg_replace('/[^a-zA-Z0-9._-]/', '', $idempotencyKey), 0, 64)]);
            }
            $res = $opts ? $client->create($pref, $opts) : $client->create($pref);
            $arr = json_decode(json_encode($res), true);
            if (is_array($arr) && !empty($arr['id'])) {
                return [201, $arr, 'sdk'];
            }
        } catch (\MercadoPago\Exceptions\MPApiException $e) {
            $resp = $e->getApiResponse();
            return [
                $resp ? (int) $resp->getStatusCode() : 400,
                $resp && is_array($resp->getContent()) ? $resp->getContent() : ['message' => $e->getMessage()],
                'sdk_api_error',
            ];
        } catch (\Throwable $e) {
            // Fallback seguro para chamada HTTPS direta abaixo
        }
    }
    return pz_mp_api_call('POST', '/checkout/preferences', $pref, $token, $idempotencyKey);
}

function pz_mp_sdk_criar_pagamento(array $body, $accessToken, $idempotencyKey = '')
{
    $token = trim((string) $accessToken);
    if (pz_mp_sdk_instalado() && $token !== '') {
        try {
            \MercadoPago\MercadoPagoConfig::setAccessToken($token);
            $client = new \MercadoPago\Client\Payment\PaymentClient();
            $opts = null;
            if (class_exists('\\MercadoPago\\Client\\Common\\RequestOptions') && $idempotencyKey !== '') {
                $opts = new \MercadoPago\Client\Common\RequestOptions();
                $opts->setCustomHeaders(['X-Idempotency-Key: ' . substr(preg_replace('/[^a-zA-Z0-9._-]/', '', $idempotencyKey), 0, 64)]);
            }
            $res = $opts ? $client->create($body, $opts) : $client->create($body);
            $arr = json_decode(json_encode($res), true);
            if (is_array($arr) && !empty($arr['id'])) {
                return [201, $arr, 'sdk'];
            }
        } catch (\MercadoPago\Exceptions\MPApiException $e) {
            $resp = $e->getApiResponse();
            return [
                $resp ? (int) $resp->getStatusCode() : 400,
                $resp && is_array($resp->getContent()) ? $resp->getContent() : ['message' => $e->getMessage()],
                'sdk_api_error',
            ];
        } catch (\Throwable $e) {
            // Fallback HTTPS direto abaixo
        }
    }
    return pz_mp_api_call('POST', '/v1/payments', $body, $token, $idempotencyKey);
}

function pz_mp_sdk_obter_pagamento($paymentId, $accessToken)
{
    $token = trim((string) $accessToken);
    $pid = preg_replace('/[^0-9]/', '', (string) $paymentId);
    if ($pid === '') {
        return [400, ['message' => 'ID de pagamento inválido.'], 'invalid_id'];
    }
    if (pz_mp_sdk_instalado() && $token !== '') {
        try {
            \MercadoPago\MercadoPagoConfig::setAccessToken($token);
            $client = new \MercadoPago\Client\Payment\PaymentClient();
            $res = $client->get((int) $pid);
            $arr = json_decode(json_encode($res), true);
            if (is_array($arr) && !empty($arr['id'])) {
                return [200, $arr, 'sdk'];
            }
        } catch (\MercadoPago\Exceptions\MPApiException $e) {
            $resp = $e->getApiResponse();
            return [
                $resp ? (int) $resp->getStatusCode() : 404,
                $resp && is_array($resp->getContent()) ? $resp->getContent() : ['message' => $e->getMessage()],
                'sdk_api_error',
            ];
        } catch (\Throwable $e) {
            // Fallback HTTPS direto abaixo
        }
    }
    return pz_mp_api_call('GET', '/v1/payments/' . $pid, null, $token);
}

function pz_mp_testar_conexao($accessToken)
{
    $token = trim((string) $accessToken);
    if ($token === '') {
        return ['success' => false, 'message' => 'Informe um Access Token válido para testar.'];
    }
    [$codigo, $res] = pz_mp_api_call('GET', '/users/me', null, $token);
    if ($codigo !== 200 || empty($res['id'])) {
        $msg = (string) ($res['message'] ?? $res['error'] ?? ('HTTP ' . $codigo));
        return ['success' => false, 'http_code' => $codigo, 'message' => 'Token rejeitado pelo Mercado Pago: ' . $msg];
    }
    $email = (string) ($res['email'] ?? '');
    $emailMasc = $email;
    if (strpos($email, '@') !== false) {
        [$u, $d] = explode('@', $email, 2);
        $emailMasc = substr($u, 0, 2) . '***@' . $d;
    }
    return [
        'success' => true,
        'user_id' => (string) $res['id'],
        'nickname' => (string) ($res['nickname'] ?? ''),
        'email' => $emailMasc,
        'site_id' => (string) ($res['site_id'] ?? 'MLB'),
        'modo_teste' => pz_mp_eh_token_teste($token),
        'message' => 'Conectado com sucesso ao Mercado Pago (' . ((string) ($res['nickname'] ?? $res['id'])) . ').',
    ];
}

function pz_mp_encontrar_pedido($slug, $orderId, $codigo = '')
{
    $slug = pz_mp_normalizar_slug($slug);
    $orderId = trim((string) $orderId);
    if ($orderId === '') {
        return null;
    }
    $anterior = Database::getTenant();
    Database::setTenant($slug);
    $pedidos = Database::read('pedidos.json');
    Database::setTenant($anterior);
    if (!is_array($pedidos)) {
        return null;
    }
    foreach ($pedidos as $ped) {
        if (!is_array($ped)) {
            continue;
        }
        if ((string) ($ped['id'] ?? '') === $orderId) {
            if ($codigo !== '' && (string) ($ped['codigo'] ?? '') !== '' && !hash_equals((string) $ped['codigo'], (string) $codigo)) {
                return null;
            }
            return $ped;
        }
    }
    return null;
}

function pz_mp_atualizar_dados_pagamento_pedido($slug, $orderId, array $campos)
{
    $slug = pz_mp_normalizar_slug($slug);
    $anterior = Database::getTenant();
    Database::setTenant($slug);
    $pedidoAtualizado = null;
    $virouAprovado = false;

    Database::mutate('pedidos.json', function (&$lista) use ($orderId, $campos, &$pedidoAtualizado, &$virouAprovado) {
        if (!is_array($lista)) {
            return false;
        }
        foreach ($lista as $i => $ped) {
            if (!is_array($ped) || (string) ($ped['id'] ?? '') !== (string) $orderId) {
                continue;
            }
            $jaPago = !empty($ped['pago']) || ($ped['pagamento_status'] ?? '') === 'approved';
            if (($campos['pagamento_status'] ?? '') === 'approved' && !$jaPago) {
                $virouAprovado = true;
            }
            $lista[$i] = array_merge($ped, $campos, [
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
            $pedidoAtualizado = $lista[$i];
            return true;
        }
        return false;
    });

    Database::setTenant($anterior);

    if ($virouAprovado && is_array($pedidoAtualizado)) {
        pz_realtime_publicar($slug, 'pedido_status', [
            'id' => $orderId,
            'status' => $pedidoAtualizado['status'] ?? 'novo',
            'pagamento_status' => 'approved',
            'pago' => true,
        ]);
        pz_pdv_enfileirar_evento($slug, 'order.paid', $pedidoAtualizado);
        if (function_exists('pz_wpp_enfileirar_status_pedido')) {
            pz_wpp_enfileirar_status_pedido($slug, $pedidoAtualizado, $pedidoAtualizado['status'] ?? 'novo');
        }
    }

    return $pedidoAtualizado;
}

function pz_mp_ext_ref_pedido($slug, $orderId, $codigo = '')
{
    return 'ord|' . pz_mp_normalizar_slug($slug) . '|' . trim((string) $orderId) . '|' . trim((string) $codigo);
}

function pz_mp_parse_ext_ref_pedido($extRef)
{
    $partes = explode('|', trim((string) $extRef));
    if (count($partes) >= 3 && $partes[0] === 'ord') {
        return [
            'slug' => pz_mp_normalizar_slug($partes[1]),
            'order_id' => trim((string) $partes[2]),
            'codigo' => trim((string) ($partes[3] ?? '')),
        ];
    }
    return null;
}

function pz_mp_payer_do_pedido(array $pedido, array $payerReq = [])
{
    $email = trim((string) ($payerReq['email'] ?? $pedido['email'] ?? ''));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $tel = preg_replace('/\D/', '', (string) ($pedido['celular'] ?? ''));
        $email = ($tel !== '' ? 'cliente.' . $tel : 'cliente.' . preg_replace('/[^a-z0-9]/i', '', (string) ($pedido['id'] ?? 'pedido'))) . '@comprador.acheiaki.local';
    }
    $nomeCompleto = trim((string) ($payerReq['nome'] ?? $pedido['cliente'] ?? 'Cliente AcheIAki'));
    $partesNome = preg_split('/\s+/', $nomeCompleto, 2) ?: ['Cliente'];
    $payer = [
        'email' => strtolower($email),
        'first_name' => substr($partesNome[0] ?: 'Cliente', 0, 60),
        'last_name' => substr($partesNome[1] ?? 'AcheIAki', 0, 60),
    ];
    $cpf = preg_replace('/\D/', '', (string) ($payerReq['cpf'] ?? ''));
    if (strlen($cpf) === 11 || strlen($cpf) === 14) {
        $payer['identification'] = [
            'type' => strlen($cpf) === 14 ? 'CNPJ' : 'CPF',
            'number' => $cpf,
        ];
    }
    return $payer;
}

function pz_mp_criar_pix_pedido($slug, $orderId, $codigo = '', array $payerReq = [])
{
    $slug = pz_mp_normalizar_slug($slug);
    $cred = pz_mp_resolver_credenciais($slug);
    if (empty($cred['ativo']) || empty($cred['credenciais_prontas']) || empty($cred['aceita_pix_online'])) {
        return ['success' => false, 'message' => 'PIX online pelo Mercado Pago não está ativo nesta loja.'];
    }
    $pedido = pz_mp_encontrar_pedido($slug, $orderId, $codigo);
    if (!$pedido) {
        return ['success' => false, 'message' => 'Pedido não encontrado.'];
    }
    if (!empty($pedido['pago']) || ($pedido['pagamento_status'] ?? '') === 'approved') {
        return [
            'success' => true,
            'pago' => true,
            'status' => 'approved',
            'payment_id' => (string) ($pedido['mp_payment_id'] ?? ''),
            'message' => 'Este pedido já foi pago.',
        ];
    }
    if (!empty($pedido['mp_payment_id']) && !empty($pedido['mp_qr_code']) && ($pedido['pagamento_status'] ?? '') === 'pending') {
        $expTs = !empty($pedido['mp_expires_at']) ? strtotime((string) $pedido['mp_expires_at']) : 0;
        if (!$expTs || $expTs > (time() + 60)) {
            return [
                'success' => true,
                'reutilizado' => true,
                'pago' => false,
                'status' => 'pending',
                'payment_id' => (string) $pedido['mp_payment_id'],
                'qr_code' => (string) $pedido['mp_qr_code'],
                'qr_code_base64' => (string) ($pedido['mp_qr_code_base64'] ?? ''),
                'ticket_url' => (string) ($pedido['mp_ticket_url'] ?? ''),
                'expires_at' => (string) ($pedido['mp_expires_at'] ?? ''),
                'amount' => (float) ($pedido['total'] ?? 0),
            ];
        }
    }

    $total = round((float) ($pedido['total'] ?? 0), 2);
    if ($total <= 0) {
        return ['success' => false, 'message' => 'Valor do pedido inválido para gerar PIX.'];
    }

    $baseUrl = function_exists('pedidozap_base_url') ? rtrim(pedidozap_base_url(), '/') : '';
    $extRef = pz_mp_ext_ref_pedido($slug, $orderId, $pedido['codigo'] ?? $codigo);
    $cfgLoja = pedidozap_normalizar_config(Database::readStrict('config.json'), $slug);
    $nomeLoja = trim((string) ($cfgLoja['NOME_LOJA'] ?? $slug)) ?: $slug;

    $body = [
        'transaction_amount' => $total,
        'description' => substr($nomeLoja . ' · Pedido #' . $orderId, 0, 120),
        'payment_method_id' => 'pix',
        'external_reference' => $extRef,
        'date_of_expiration' => gmdate('Y-m-d\TH:i:s.000\Z', time() + 1800),
        'payer' => pz_mp_payer_do_pedido($pedido, $payerReq),
        'metadata' => [
            'tenant' => $slug,
            'order_id' => (string) $orderId,
        ],
    ];
    if ($baseUrl !== '' && strpos($baseUrl, 'https://') === 0) {
        $body['notification_url'] = $baseUrl . '/mp_webhook.php?tenant=' . rawurlencode($slug);
    }

    $idem = 'pix-' . $slug . '-' . $orderId . '-' . date('YmdHi');
    [$httpCode, $resp] = pz_mp_sdk_criar_pagamento($body, $cred['access_token'], $idem);
    if (!in_array($httpCode, [200, 201], true) || empty($resp['id'])) {
        $errMsg = (string) ($resp['message'] ?? 'Não foi possível gerar o PIX no Mercado Pago.');
        if (!empty($cred['aceita_checkout_pro']) && ($httpCode === 401 || stripos($errMsg, 'unauthorized') !== false || stripos($errMsg, 'key') !== false)) {
            $prefFallback = pz_mp_criar_preferencia_pedido($slug, $orderId, $codigo);
            if (!empty($prefFallback['success']) && !empty($prefFallback['init_point'])) {
                $prefFallback['fallback_checkout_pro'] = true;
                return $prefFallback;
            }
        }
        return ['success' => false, 'http_code' => $httpCode, 'message' => $errMsg];
    }

    $txData = is_array($resp['point_of_interaction']['transaction_data'] ?? null)
        ? $resp['point_of_interaction']['transaction_data']
        : [];
    $paymentId = (string) $resp['id'];
    $status = (string) ($resp['status'] ?? 'pending');
    $qrCode = (string) ($txData['qr_code'] ?? '');
    $qrBase64 = (string) ($txData['qr_code_base64'] ?? '');
    $ticketUrl = (string) ($txData['ticket_url'] ?? '');
    $expiresAt = (string) ($resp['date_of_expiration'] ?? '');

    pz_mp_atualizar_dados_pagamento_pedido($slug, $orderId, [
        'pagamento_online' => true,
        'pagamento_gateway' => 'mercadopago',
        'pagamento_metodo' => 'pix',
        'pagamento_status' => $status,
        'pago' => $status === 'approved',
        'mp_payment_id' => $paymentId,
        'mp_ext_ref' => $extRef,
        'mp_qr_code' => $qrCode,
        'mp_qr_code_base64' => $qrBase64,
        'mp_ticket_url' => $ticketUrl,
        'mp_expires_at' => $expiresAt,
    ]);

    return [
        'success' => true,
        'pago' => $status === 'approved',
        'status' => $status,
        'payment_id' => $paymentId,
        'qr_code' => $qrCode,
        'qr_code_base64' => $qrBase64,
        'ticket_url' => $ticketUrl,
        'expires_at' => $expiresAt,
        'amount' => $total,
    ];
}

function pz_mp_criar_preferencia_pedido($slug, $orderId, $codigo = '')
{
    $slug = pz_mp_normalizar_slug($slug);
    $cred = pz_mp_resolver_credenciais($slug);
    if (empty($cred['ativo']) || empty($cred['credenciais_prontas']) || empty($cred['aceita_checkout_pro'])) {
        return ['success' => false, 'message' => 'Checkout Pro do Mercado Pago não está ativo nesta loja.'];
    }
    $pedido = pz_mp_encontrar_pedido($slug, $orderId, $codigo);
    if (!$pedido) {
        return ['success' => false, 'message' => 'Pedido não encontrado.'];
    }
    if (!empty($pedido['pago']) || ($pedido['pagamento_status'] ?? '') === 'approved') {
        return ['success' => true, 'pago' => true, 'status' => 'approved', 'message' => 'Pedido já pago.'];
    }
    $total = round((float) ($pedido['total'] ?? 0), 2);
    if ($total <= 0) {
        return ['success' => false, 'message' => 'Valor do pedido inválido para Checkout Pro.'];
    }

    $baseUrl = function_exists('pedidozap_base_url') ? rtrim(pedidozap_base_url(), '/') : '';
    $codigoFinal = (string) ($pedido['codigo'] ?? $codigo);
    $rastreioUrl = $baseUrl . '/rastreio.html?id=' . rawurlencode((string) $orderId)
        . '&c=' . rawurlencode($codigoFinal)
        . '&tenant=' . rawurlencode($slug);
    $extRef = pz_mp_ext_ref_pedido($slug, $orderId, $codigoFinal);

    $cfgLoja = pedidozap_normalizar_config(Database::readStrict('config.json'), $slug);
    $nomeLoja = trim((string) ($cfgLoja['NOME_LOJA'] ?? $slug)) ?: $slug;

    $pref = [
        'items' => [[
            'id' => 'pedido-' . $orderId,
            'title' => substr($nomeLoja . ' · Pedido #' . $orderId, 0, 120),
            'quantity' => 1,
            'currency_id' => 'BRL',
            'unit_price' => $total,
        ]],
        'external_reference' => $extRef,
        'statement_descriptor' => substr(preg_replace('/[^a-zA-Z0-9 ]/', '', $nomeLoja), 0, 16) ?: 'ACHEIAKI',
        'payment_methods' => [
            'installments' => (int) ($cred['parcelas_max'] ?? 6),
        ],
        'metadata' => [
            'tenant' => $slug,
            'order_id' => (string) $orderId,
        ],
    ];
    if ($baseUrl !== '') {
        $pref['back_urls'] = [
            'success' => $rastreioUrl . '&mp_status=approved',
            'pending' => $rastreioUrl . '&mp_status=pending',
            'failure' => $rastreioUrl . '&mp_status=failure',
        ];
        if (strpos($baseUrl, 'https://') === 0) {
            $pref['auto_return'] = 'approved';
            $pref['notification_url'] = $baseUrl . '/mp_webhook.php?tenant=' . rawurlencode($slug);
        }
    }

    $idem = 'pref-' . $slug . '-' . $orderId . '-' . date('YmdHi');
    [$httpCode, $resp] = pz_mp_sdk_criar_preferencia($pref, $cred['access_token'], $idem);
    if (!in_array($httpCode, [200, 201], true) || empty($resp['id'])) {
        return ['success' => false, 'http_code' => $httpCode, 'message' => (string) ($resp['message'] ?? 'Falha ao iniciar Checkout Pro.')];
    }

    $initPoint = !empty($cred['modo_teste'])
        ? (string) ($resp['sandbox_init_point'] ?? $resp['init_point'] ?? '')
        : (string) ($resp['init_point'] ?? '');

    pz_mp_atualizar_dados_pagamento_pedido($slug, $orderId, [
        'pagamento_online' => true,
        'pagamento_gateway' => 'mercadopago',
        'pagamento_metodo' => 'checkout_pro',
        'pagamento_status' => 'pending',
        'pago' => false,
        'mp_preference_id' => (string) $resp['id'],
        'mp_ext_ref' => $extRef,
        'mp_init_point' => $initPoint,
    ]);

    return [
        'success' => true,
        'preference_id' => (string) $resp['id'],
        'init_point' => $initPoint,
        'sandbox_init_point' => (string) ($resp['sandbox_init_point'] ?? ''),
        'amount' => $total,
    ];
}

/**
 * Checkout Transparente de Cartão: recebe SOMENTE token descartável gerado pelo MercadoPago.js + Public Key.
 * Nunca recebe nem armazena número do cartão ou CVV no servidor.
 */
function pz_mp_pagar_cartao_pedido($slug, $orderId, $codigo, array $cardData)
{
    $slug = pz_mp_normalizar_slug($slug);
    $cred = pz_mp_resolver_credenciais($slug);
    if (empty($cred['ativo']) || empty($cred['credenciais_prontas']) || empty($cred['aceita_cartao_transparente'])) {
        return ['success' => false, 'message' => 'Checkout Transparente com cartão não está ativo nesta loja.'];
    }
    $pedido = pz_mp_encontrar_pedido($slug, $orderId, $codigo);
    if (!$pedido) {
        return ['success' => false, 'message' => 'Pedido não encontrado.'];
    }
    if (!empty($pedido['pago']) || ($pedido['pagamento_status'] ?? '') === 'approved') {
        return ['success' => true, 'pago' => true, 'status' => 'approved', 'message' => 'Pedido já pago.'];
    }

    $tokenCartao = trim((string) ($cardData['token'] ?? ''));
    $paymentMethodId = preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string) ($cardData['payment_method_id'] ?? '')));
    $installments = max(1, min((int) ($cred['parcelas_max'] ?? 6), (int) ($cardData['installments'] ?? 1)));
    $issuerId = trim((string) ($cardData['issuer_id'] ?? ''));

    if ($tokenCartao === '' || $paymentMethodId === '') {
        return ['success' => false, 'message' => 'Token de pagamento do cartão inválido.'];
    }

    $total = round((float) ($pedido['total'] ?? 0), 2);
    if ($total <= 0) {
        return ['success' => false, 'message' => 'Valor do pedido inválido.'];
    }

    $baseUrl = function_exists('pedidozap_base_url') ? rtrim(pedidozap_base_url(), '/') : '';
    $extRef = pz_mp_ext_ref_pedido($slug, $orderId, $pedido['codigo'] ?? $codigo);
    $cfgLoja = pedidozap_normalizar_config(Database::readStrict('config.json'), $slug);
    $nomeLoja = trim((string) ($cfgLoja['NOME_LOJA'] ?? $slug)) ?: $slug;

    $body = [
        'transaction_amount' => $total,
        'token' => $tokenCartao,
        'description' => substr($nomeLoja . ' · Pedido #' . $orderId, 0, 120),
        'installments' => $installments,
        'payment_method_id' => $paymentMethodId,
        'external_reference' => $extRef,
        'payer' => pz_mp_payer_do_pedido($pedido, is_array($cardData['payer'] ?? null) ? $cardData['payer'] : []),
        'metadata' => [
            'tenant' => $slug,
            'order_id' => (string) $orderId,
        ],
    ];
    if ($issuerId !== '') {
        $body['issuer_id'] = $issuerId;
    }
    if ($baseUrl !== '' && strpos($baseUrl, 'https://') === 0) {
        $body['notification_url'] = $baseUrl . '/mp_webhook.php?tenant=' . rawurlencode($slug);
    }

    $idem = 'card-' . $slug . '-' . $orderId . '-' . substr(sha1($tokenCartao), 0, 10);
    [$httpCode, $resp] = pz_mp_sdk_criar_pagamento($body, $cred['access_token'], $idem);
    if (!in_array($httpCode, [200, 201], true) || empty($resp['id'])) {
        return ['success' => false, 'http_code' => $httpCode, 'message' => (string) ($resp['message'] ?? 'Pagamento recusado ou inválido.')];
    }

    $status = (string) ($resp['status'] ?? 'in_process');
    $statusDet = (string) ($resp['status_detail'] ?? '');
    $pago = $status === 'approved';
    $paymentId = (string) $resp['id'];

    pz_mp_atualizar_dados_pagamento_pedido($slug, $orderId, [
        'pagamento_online' => true,
        'pagamento_gateway' => 'mercadopago',
        'pagamento_metodo' => 'cartao_transparente',
        'pagamento_status' => $status,
        'pagamento_status_detalhe' => $statusDet,
        'pago' => $pago,
        'mp_payment_id' => $paymentId,
        'mp_ext_ref' => $extRef,
        'pagamento_aprovado_em' => $pago ? date('Y-m-d H:i:s') : '',
    ]);

    return [
        'success' => true,
        'pago' => $pago,
        'status' => $status,
        'status_detail' => $statusDet,
        'payment_id' => $paymentId,
    ];
}

function pz_mp_sincronizar_pagamento_pedido($paymentId, $slugEsperado = '', $orderIdEsperado = '')
{
    $paymentId = preg_replace('/[^0-9]/', '', (string) $paymentId);
    if ($paymentId === '') {
        return ['success' => false, 'message' => 'ID de pagamento ausente.'];
    }

    $slugTry = $slugEsperado !== '' ? pz_mp_normalizar_slug($slugEsperado) : 'default';
    $cred = pz_mp_resolver_credenciais($slugTry);
    $token = $cred['access_token'];
    if ($token === '') {
        $saas = pedidozap_saas_config();
        $token = trim((string) ($saas['mp_access_token'] ?? ''));
    }
    if ($token === '') {
        return ['success' => false, 'message' => 'Credenciais Mercado Pago não configuradas.'];
    }

    [$httpCode, $pag] = pz_mp_sdk_obter_pagamento($paymentId, $token);
    if ($httpCode !== 200 || empty($pag['id'])) {
        return ['success' => false, 'http_code' => $httpCode, 'message' => 'Pagamento não localizado no Mercado Pago.'];
    }

    $parsedRef = pz_mp_parse_ext_ref_pedido($pag['external_reference'] ?? '');
    if (!$parsedRef) {
        return ['success' => false, 'nao_eh_pedido' => true, 'external_reference' => (string) ($pag['external_reference'] ?? '')];
    }

    $slug = $parsedRef['slug'];
    $orderId = $parsedRef['order_id'];
    if ($slugEsperado !== '' && pz_mp_normalizar_slug($slugEsperado) !== $slug) {
        return ['success' => false, 'message' => 'Pagamento pertence a outra loja.'];
    }
    if ($orderIdEsperado !== '' && $orderId !== trim((string) $orderIdEsperado)) {
        return ['success' => false, 'message' => 'Pagamento pertence a outro pedido.'];
    }

    $pedido = pz_mp_encontrar_pedido($slug, $orderId, '');
    if (!$pedido) {
        return ['success' => false, 'message' => 'Pedido do pagamento não localizado na loja.'];
    }

    $status = (string) ($pag['status'] ?? '');
    $statusDet = (string) ($pag['status_detail'] ?? '');
    $valorPago = (float) ($pag['transaction_amount'] ?? 0);
    $moeda = strtoupper((string) ($pag['currency_id'] ?? 'BRL'));
    $totalPedido = (float) ($pedido['total'] ?? 0);

    $aprovado = ($status === 'approved') && ($moeda === 'BRL') && ($valorPago + 0.05 >= $totalPedido);
    $statusFinal = ($status === 'approved' && !$aprovado) ? 'amount_mismatch' : $status;

    $patch = [
        'pagamento_online' => true,
        'pagamento_gateway' => 'mercadopago',
        'pagamento_status' => $statusFinal,
        'pagamento_status_detalhe' => $statusDet,
        'pago' => $aprovado,
        'mp_payment_id' => $paymentId,
        'mp_valor_pago' => $valorPago,
    ];
    if ($aprovado && empty($pedido['pagamento_aprovado_em'])) {
        $patch['pagamento_aprovado_em'] = date('Y-m-d H:i:s');
    }

    pz_mp_atualizar_dados_pagamento_pedido($slug, $orderId, $patch);

    return [
        'success' => true,
        'slug' => $slug,
        'order_id' => $orderId,
        'payment_id' => $paymentId,
        'status' => $statusFinal,
        'status_detail' => $statusDet,
        'pago' => $aprovado,
        'amount' => $valorPago,
    ];
}

function pz_mp_consultar_status_pedido($slug, $orderId, $codigo = '')
{
    $slug = pz_mp_normalizar_slug($slug);
    $pedido = pz_mp_encontrar_pedido($slug, $orderId, $codigo);
    if (!$pedido) {
        return ['success' => false, 'message' => 'Pedido não encontrado.'];
    }

    $paymentId = trim((string) ($pedido['mp_payment_id'] ?? ''));
    if ($paymentId !== '' && empty($pedido['pago']) && ($pedido['pagamento_status'] ?? '') !== 'refunded') {
        $sync = pz_mp_sincronizar_pagamento_pedido($paymentId, $slug, $orderId);
        if (!empty($sync['success'])) {
            $pedido = pz_mp_encontrar_pedido($slug, $orderId, $codigo) ?: $pedido;
        }
    } elseif ($paymentId === '' && !empty($pedido['mp_ext_ref']) && empty($pedido['pago'])) {
        $cred = pz_mp_resolver_credenciais($slug);
        if (!empty($cred['access_token'])) {
            [$hc, $res] = pz_mp_api_call(
                'GET',
                '/v1/payments/search?external_reference=' . rawurlencode((string) $pedido['mp_ext_ref']) . '&sort=date_created&criteria=desc&limit=3',
                null,
                $cred['access_token']
            );
            if ($hc === 200 && !empty($res['results'][0]['id'])) {
                pz_mp_sincronizar_pagamento_pedido((string) $res['results'][0]['id'], $slug, $orderId);
                $pedido = pz_mp_encontrar_pedido($slug, $orderId, $codigo) ?: $pedido;
            }
        }
    }

    return [
        'success' => true,
        'order_id' => (string) ($pedido['id'] ?? $orderId),
        'pago' => !empty($pedido['pago']) || ($pedido['pagamento_status'] ?? '') === 'approved',
        'pagamento_status' => (string) ($pedido['pagamento_status'] ?? ($pedido['pago'] ? 'approved' : 'pending')),
        'pagamento_metodo' => (string) ($pedido['pagamento_metodo'] ?? ''),
        'mp_payment_id' => (string) ($pedido['mp_payment_id'] ?? ''),
        'mp_qr_code' => (string) ($pedido['mp_qr_code'] ?? ''),
        'mp_qr_code_base64' => (string) ($pedido['mp_qr_code_base64'] ?? ''),
        'mp_ticket_url' => (string) ($pedido['mp_ticket_url'] ?? ''),
        'mp_init_point' => (string) ($pedido['mp_init_point'] ?? ''),
        'mp_expires_at' => (string) ($pedido['mp_expires_at'] ?? ''),
    ];
}

function pz_mp_estornar_pagamento_pedido($slug, $orderId, $valorParcial = null)
{
    $slug = pz_mp_normalizar_slug($slug);
    $cred = pz_mp_resolver_credenciais($slug);
    if (empty($cred['access_token'])) {
        return ['success' => false, 'message' => 'Credenciais Mercado Pago não configuradas nesta loja.'];
    }
    $pedido = pz_mp_encontrar_pedido($slug, $orderId, '');
    if (!$pedido) {
        return ['success' => false, 'message' => 'Pedido não encontrado.'];
    }
    $paymentId = trim((string) ($pedido['mp_payment_id'] ?? ''));
    if ($paymentId === '') {
        return ['success' => false, 'message' => 'Este pedido não possui ID de pagamento Mercado Pago para estornar.'];
    }
    $corpo = ($valorParcial !== null && (float) $valorParcial > 0)
        ? ['amount' => round((float) $valorParcial, 2)]
        : new stdClass();
    $idem = 'refund-' . $slug . '-' . $orderId . '-' . date('YmdHi');
    [$httpCode, $resp] = pz_mp_api_call('POST', '/v1/payments/' . rawurlencode($paymentId) . '/refunds', $corpo, $cred['access_token'], $idem);
    if (!in_array($httpCode, [200, 201], true) || empty($resp['id'])) {
        return ['success' => false, 'http_code' => $httpCode, 'message' => (string) ($resp['message'] ?? 'Não foi possível estornar o pagamento.')];
    }

    pz_mp_atualizar_dados_pagamento_pedido($slug, $orderId, [
        'pagamento_status' => 'refunded',
        'pago' => false,
        'mp_refund_id' => (string) $resp['id'],
        'mp_refund_em' => date('Y-m-d H:i:s'),
    ]);

    return [
        'success' => true,
        'refund_id' => (string) $resp['id'],
        'status' => (string) ($resp['status'] ?? 'approved'),
        'message' => 'Estorno solicitado com sucesso no Mercado Pago.',
    ];
}

function pz_mp_listar_pagamentos_loja($slug, $limite = 20)
{
    $slug = pz_mp_normalizar_slug($slug);
    $cred = pz_mp_resolver_credenciais($slug);
    if (empty($cred['access_token'])) {
        return ['success' => false, 'message' => 'Mercado Pago não configurado.'];
    }
    $lim = max(1, min(50, (int) $limite));
    $prefixo = 'ord|' . $slug . '|';
    [$httpCode, $resp] = pz_mp_api_call(
        'GET',
        '/v1/payments/search?sort=date_created&criteria=desc&limit=' . $lim,
        null,
        $cred['access_token']
    );
    if ($httpCode !== 200 || !is_array($resp['results'] ?? null)) {
        return ['success' => false, 'http_code' => $httpCode, 'message' => (string) ($resp['message'] ?? 'Falha ao consultar pagamentos.')];
    }

    $itens = [];
    foreach ($resp['results'] as $r) {
        if (!is_array($r)) {
            continue;
        }
        $ext = (string) ($r['external_reference'] ?? '');
        if ($cred['origem'] === 'plataforma' && strpos($ext, $prefixo) !== 0) {
            continue;
        }
        $itens[] = [
            'id' => (string) ($r['id'] ?? ''),
            'status' => (string) ($r['status'] ?? ''),
            'status_detail' => (string) ($r['status_detail'] ?? ''),
            'payment_method_id' => (string) ($r['payment_method_id'] ?? ''),
            'transaction_amount' => (float) ($r['transaction_amount'] ?? 0),
            'external_reference' => $ext,
            'date_created' => (string) ($r['date_created'] ?? ''),
        ];
    }
    return ['success' => true, 'results' => $itens];
}

/**
 * OAuth 2.0 Mercado Pago (conectar conta do lojista via autorização oficial)
 */
function pz_mp_oauth_authorize_url($slug)
{
    $slug = pz_mp_normalizar_slug($slug);
    $saas = pedidozap_saas_config();
    $clientId = trim((string) ($saas['mp_client_id'] ?? ''));
    if ($clientId === '') {
        return ['success' => false, 'message' => 'Client ID OAuth da plataforma ainda não configurado no SuperAdmin.'];
    }
    $baseUrl = function_exists('pedidozap_base_url') ? rtrim(pedidozap_base_url(), '/') : '';
    $redirectUri = trim((string) ($saas['mp_redirect_uri'] ?? ''));
    if ($redirectUri === '' && $baseUrl !== '') {
        $redirectUri = $baseUrl . '/mercadopago_api.php?action=oauth_callback';
    }
    $ts = time();
    $nonce = bin2hex(random_bytes(8));
    $payload = $slug . '|' . $ts . '|' . $nonce;
    $sig = hash_hmac('sha256', $payload, pedidozap_app_secret());
    $state = base64_encode($payload . '|' . $sig);

    $url = 'https://auth.mercadopago.com/authorization?client_id=' . rawurlencode($clientId)
        . '&response_type=code&platform_id=mp&state=' . rawurlencode($state)
        . '&redirect_uri=' . rawurlencode($redirectUri);

    return ['success' => true, 'url' => $url];
}

function pz_mp_oauth_validar_state($stateB64)
{
    $raw = base64_decode((string) $stateB64, true);
    if ($raw === false) {
        return null;
    }
    $p = explode('|', $raw);
    if (count($p) !== 4) {
        return null;
    }
    [$slug, $ts, $nonce, $sig] = $p;
    if (abs(time() - (int) $ts) > 1800) {
        return null;
    }
    $esp = hash_hmac('sha256', $slug . '|' . $ts . '|' . $nonce, pedidozap_app_secret());
    if (!hash_equals($esp, $sig)) {
        return null;
    }
    return pz_mp_normalizar_slug($slug);
}

function pz_mp_oauth_trocar_codigo($slug, $code)
{
    $slug = pz_mp_normalizar_slug($slug);
    $saas = pedidozap_saas_config();
    $clientId = trim((string) ($saas['mp_client_id'] ?? ''));
    $clientSecret = trim((string) ($saas['mp_client_secret'] ?? ''));
    if ($clientId === '' || $clientSecret === '') {
        return ['success' => false, 'message' => 'Client ID / Client Secret OAuth não configurados na plataforma.'];
    }
    $baseUrl = function_exists('pedidozap_base_url') ? rtrim(pedidozap_base_url(), '/') : '';
    $redirectUri = trim((string) ($saas['mp_redirect_uri'] ?? ''));
    if ($redirectUri === '' && $baseUrl !== '') {
        $redirectUri = $baseUrl . '/mercadopago_api.php?action=oauth_callback';
    }

    $ch = curl_init('https://api.mercadopago.com/oauth/token');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
        CURLOPT_POSTFIELDS => json_encode([
            'client_secret' => $clientSecret,
            'client_id' => $clientId,
            'grant_type' => 'authorization_code',
            'code' => trim((string) $code),
            'redirect_uri' => $redirectUri,
        ]),
    ]);
    $respRaw = curl_exec($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $resp = json_decode((string) $respRaw, true);

    if ($httpCode !== 200 || !is_array($resp) || empty($resp['access_token'])) {
        return ['success' => false, 'message' => 'Falha na autorização OAuth com Mercado Pago.'];
    }

    $anterior = Database::getTenant();
    Database::setTenant($slug);
    $salvo = Database::readStrict('mp_config.json');
    if (!is_array($salvo)) {
        $salvo = [];
    }
    $salvo['modo_credencial'] = 'proprio';
    $salvo['ativo'] = true;
    $salvo['access_token_enc'] = pz_mp_criptografar($resp['access_token']);
    if (!empty($resp['refresh_token'])) {
        $salvo['oauth_refresh_token_enc'] = pz_mp_criptografar($resp['refresh_token']);
    }
    if (!empty($resp['public_key'])) {
        $salvo['public_key'] = trim((string) $resp['public_key']);
    }
    $salvo['oauth_connected'] = true;
    $salvo['oauth_user_id'] = (string) ($resp['user_id'] ?? '');
    $salvo['oauth_expires_at'] = !empty($resp['expires_in']) ? date('Y-m-d H:i:s', time() + (int) $resp['expires_in']) : '';
    $salvo['atualizado_em'] = date('Y-m-d H:i:s');
    unset($salvo['access_token']);
    Database::write('mp_config.json', $salvo);
    Database::setTenant($anterior);

    if (function_exists('pz_cache_del')) {
        pz_cache_del('pub_store_json_' . $slug);
    }

    return ['success' => true, 'user_id' => (string) ($resp['user_id'] ?? '')];
}
