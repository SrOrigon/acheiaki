<?php
/**
 * API Pública de Contato Direto Cliente <-> Empresa (WhatsApp Integrado no Sistema)
 * Permite ao cliente conversar com a loja direto pela vitrine, rastreio ou marketplace,
 * recebendo atualizações de pedido, respostas da IA e respostas da equipe (via painel ou WhatsApp).
 */
require_once __DIR__ . '/tenant_init.php';
require_once __DIR__ . '/auth_lib.php';
require_once __DIR__ . '/saas_lib.php';
require_once __DIR__ . '/store_schema.php';
require_once __DIR__ . '/pedido_acesso.php';
require_once __DIR__ . '/whatsapp_lib.php';

header('Content-Type: application/json; charset=utf-8');
pz_cors_same_origin('GET, POST, OPTIONS', 'Content-Type');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$raw = file_get_contents('php://input');
$req = json_decode((string) $raw, true);
if (!is_array($req)) {
    $req = [];
}

pedidozap_bootstrap_tenant($req);
$slug = Database::getTenant();
$acao = trim((string) ($_GET['acao'] ?? $_GET['action'] ?? $req['acao'] ?? 'info'));

function pz_wpp_cli_gerar_token($slug, $telNorm)
{
    $exp = time() + (86400 * 30);
    $payload = pz_wpp_normalizar_slug($slug) . '|' . $telNorm . '|' . $exp;
    $sig = hash_hmac('sha256', $payload, pedidozap_app_secret());
    return base64_encode($payload . '|' . $sig);
}

function pz_wpp_cli_validar_token($token, $slug)
{
    $raw = base64_decode((string) $token, true);
    if ($raw === false) {
        return '';
    }
    $partes = explode('|', $raw);
    if (count($partes) !== 4) {
        return '';
    }
    [$tSlug, $telNorm, $exp, $sig] = $partes;
    if ((int) $exp < time() || pz_wpp_normalizar_slug($tSlug) !== pz_wpp_normalizar_slug($slug)) {
        return '';
    }
    $esp = hash_hmac('sha256', $tSlug . '|' . $telNorm . '|' . $exp, pedidozap_app_secret());
    return hash_equals($esp, $sig) ? $telNorm : '';
}

function pz_wpp_cli_validar_comprador_token($token)
{
    if ($token === '') {
        return '';
    }
    $raw = base64_decode((string) $token, true);
    if ($raw === false) {
        return '';
    }
    $partes = explode('|', $raw);
    if (count($partes) !== 3) {
        return '';
    }
    [$tel, $exp, $sig] = $partes;
    if ((int) $exp < time()) {
        return '';
    }
    $secret = '';
    if (function_exists('pz_db_env_val')) {
        $envSec = pz_db_env_val('ACHEIAKI_APP_SECRET');
        if (strlen($envSec) >= 32) {
            $secret = $envSec;
        }
    }
    if ($secret === '') {
        $ant = Database::getTenant();
        Database::setTenant('default');
        $sqlData = Database::readStrict('comprador_secret.json');
        Database::setTenant($ant);
        if (is_array($sqlData) && !empty($sqlData['secret'])) {
            $secret = (string) $sqlData['secret'];
        } elseif (is_file(__DIR__ . '/data/.comprador_secret')) {
            $secret = trim((string) @file_get_contents(__DIR__ . '/data/.comprador_secret'));
        }
    }
    if ($secret === '') {
        return '';
    }
    $esp = hash_hmac('sha256', $tel . '|' . $exp, $secret);
    return hash_equals($esp, $sig) ? pz_wpp_normalizar_telefone($tel) : '';
}

function pz_wpp_cli_resolver_contexto($slug, array $req)
{
    $pedidoId = trim((string) ($req['pedido_id'] ?? $_GET['pedido_id'] ?? ''));
    $codigo = trim((string) ($req['codigo'] ?? $req['c'] ?? $_GET['c'] ?? ''));
    $chatToken = trim((string) ($req['chat_token'] ?? $_GET['chat_token'] ?? ''));
    $compToken = trim((string) ($req['comprador_token'] ?? $_GET['comprador_token'] ?? ''));
    $telInformado = pz_wpp_normalizar_telefone($req['telefone'] ?? $_GET['telefone'] ?? '');

    $verificado = false;
    $telResolvido = '';
    $nomeResolvido = trim(strip_tags((string) ($req['nome'] ?? '')));

    if ($pedidoId !== '' && $codigo !== '') {
        $ped = Database::findOrder($pedidoId);
        if (is_array($ped) && pz_pode_ver_pedido($ped, $codigo, '')) {
            $verificado = true;
            $telResolvido = pz_wpp_normalizar_telefone($ped['celular'] ?? '');
            if ($nomeResolvido === '') {
                $nomeResolvido = trim((string) ($ped['cliente'] ?? ''));
            }
        }
    }

    if (!$verificado && $chatToken !== '') {
        $tChat = pz_wpp_cli_validar_token($chatToken, $slug);
        if ($tChat !== '') {
            $verificado = true;
            $telResolvido = $tChat;
        }
    }

    if (!$verificado && $compToken !== '') {
        $tComp = pz_wpp_cli_validar_comprador_token($compToken);
        if ($tComp !== '') {
            $verificado = true;
            $telResolvido = $tComp;
        }
    }

    if ($telResolvido === '' && strlen($telInformado) >= 12) {
        $telResolvido = $telInformado;
    }

    return [
        'verificado' => $verificado,
        'telefone' => $telResolvido,
        'nome' => $nomeResolvido,
    ];
}

if ($acao === 'info') {
    $storeCfg = pedidozap_normalizar_config(Database::readStrict('config.json') ?: [], $slug);
    if ($slug === 'default' && empty($storeCfg['NOME_LOJA'])) {
        $storeCfg = pedidozap_normalizar_config(Database::read('config.json') ?: [], $slug);
    }
    $gw = pz_wpp_resolver_gateway($slug);
    $cfgWpp = $gw['loja_cfg'];
    $numLoja = preg_replace('/\D/', '', (string) ($storeCfg['WHATSAPP_NUMBER'] ?? ($storeCfg['REDES']['whatsapp'] ?? ($cfgWpp['numero_conectado'] ?? ''))));
    if (strlen($numLoja) === 10 || strlen($numLoja) === 11) {
        $numLoja = '55' . $numLoja;
    }
    echo json_encode([
        'success' => true,
        'tenant' => $slug,
        'nome_loja' => (string) ($storeCfg['NOME_LOJA'] ?? 'Loja'),
        'logo' => (string) ($storeCfg['IDENTIDADE']['LOGO'] ?? ''),
        'tempo_espera' => (string) ($storeCfg['TEMPO_ESPERA'] ?? ''),
        'gateway_pronto' => !empty($gw['gateway_pronto']),
        'conectado' => !empty($cfgWpp['conectado']),
        'ia_ativa' => !empty($cfgWpp['ia_auto_responder']),
        'saudacao' => (string) ($cfgWpp['saudacao_personalizada'] ?? ''),
        'whatsapp_numero' => $numLoja,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'listar_mensagens') {
    $ctx = pz_wpp_cli_resolver_contexto($slug, $req);
    if (!$ctx['verificado'] || $ctx['telefone'] === '') {
        echo json_encode([
            'success' => true,
            'autenticado' => false,
            'mensagens' => [],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $conv = pz_wpp_buscar_conversa($slug, $ctx['telefone']);
    echo json_encode([
        'success' => true,
        'autenticado' => true,
        'chat_token' => pz_wpp_cli_gerar_token($slug, $ctx['telefone']),
        'telefone' => $ctx['telefone'],
        'nome' => is_array($conv) ? ($conv['nome'] ?? $ctx['nome']) : $ctx['nome'],
        'ia_pausada' => is_array($conv) && !empty($conv['ia_pausada']),
        'mensagens' => (is_array($conv) && is_array($conv['mensagens'] ?? null)) ? $conv['mensagens'] : [],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'enviar_mensagem') {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
        http_response_code(405);
        echo json_encode(['success' => false, 'message' => 'Método não permitido.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (function_exists('pedidozap_limite_requisicao') && !pedidozap_limite_requisicao('wpp_cli_msg', 25, 60)) {
        http_response_code(429);
        echo json_encode(['success' => false, 'message' => 'Muitas mensagens em sequência. Aguarde um instante.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $texto = trim(strip_tags((string) ($req['mensagem'] ?? '')));
    if ($texto === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Digite uma mensagem para enviar.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $ctx = pz_wpp_cli_resolver_contexto($slug, $req);
    if (strlen($ctx['telefone']) < 12) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Informe seu WhatsApp com DDD para iniciar a conversa com a loja.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $convAntes = pz_wpp_buscar_conversa($slug, $ctx['telefone']);
    $podeExporHistorico = $ctx['verificado'] || ($convAntes === null);

    $msgIdCli = 'cli_' . substr(md5($ctx['telefone'] . microtime(true)), 0, 12);
    $res = pz_wpp_processar_entrada_cliente($slug, $ctx['telefone'], $texto, [
        'nome' => $ctx['nome'],
        'msg_id' => $msgIdCli,
    ]);

    // Se a loja tem gateway WhatsApp conectado e um número próprio, avisa a empresa também no WhatsApp real
    $gw = pz_wpp_resolver_gateway($slug);
    $storeCfg = pedidozap_normalizar_config(Database::readStrict('config.json') ?: [], $slug);
    if ($slug === 'default' && empty($storeCfg['NOME_LOJA'])) {
        $storeCfg = pedidozap_normalizar_config(Database::read('config.json') ?: [], $slug);
    }
    $telLoja = pz_wpp_normalizar_telefone($storeCfg['WHATSAPP_NUMBER'] ?? ($gw['loja_cfg']['numero_conectado'] ?? ''));
    if (!empty($gw['gateway_pronto']) && strlen($telLoja) >= 12 && $telLoja !== $ctx['telefone']) {
        $nomeCliEnc = $ctx['nome'] ?: ('Cliente ' . substr($ctx['telefone'], -4));
        $pedRef = trim((string) ($req['pedido_id'] ?? $_GET['pedido_id'] ?? ''));
        $avisoLoja = "💬 *Mensagem no site" . ($pedRef !== '' ? " (Pedido #{$pedRef})" : '') . "*\n"
            . "De: *{$nomeCliEnc}* ({$ctx['telefone']})\n"
            . "Mensagem: {$texto}";
        pz_wpp_enviar_texto($slug, $telLoja, $avisoLoja, [
            'autor' => 'sistema',
            'registrar' => false,
        ]);
    }

    $convAtual = (is_array($res['conversa'] ?? null) ? $res['conversa'] : null) ?? pz_wpp_buscar_conversa($slug, $ctx['telefone']);
    $msgsSaida = [];
    if ($podeExporHistorico && is_array($convAtual) && is_array($convAtual['mensagens'] ?? null)) {
        $msgsSaida = $convAtual['mensagens'];
    } else {
        $msgsSaida[] = [
            'id' => $msgIdCli,
            'direcao' => 'entrada',
            'autor' => 'cliente',
            'texto' => $texto,
            'criado_em' => date('c'),
        ];
        if (!empty($res['resposta_ia'])) {
            $msgsSaida[] = [
                'id' => 'ia_' . substr(md5($msgIdCli), 0, 8),
                'direcao' => 'saida',
                'autor' => 'ia',
                'texto' => $res['resposta_ia'],
                'criado_em' => date('c'),
            ];
        }
    }

    echo json_encode([
        'success' => true,
        'chat_token' => $podeExporHistorico ? pz_wpp_cli_gerar_token($slug, $ctx['telefone']) : '',
        'auto_respondido' => !empty($res['auto_respondido']),
        'gateway_pronto' => !empty($gw['gateway_pronto']),
        'mensagens' => $msgsSaida,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'message' => 'Ação inválida.'], JSON_UNESCAPED_UNICODE);
