<?php
/**
 * API Pública do Marketplace (Portal concorrente do iFood).
 * - Lista empresas cadastradas com filtros territoriais, busca em pratos, score, avaliações
 * - Consulta pedidos em tempo real do comprador em todas as lojas
 * - Recebe avaliações pós-pedido para alimentar a disputa territorial
 */
require_once __DIR__ . '/tenant_init.php';
require_once __DIR__ . '/saas_lib.php';
require_once __DIR__ . '/territorio_lib.php';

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

$acao = (string) ($_GET['action'] ?? $body['action'] ?? 'listar_lojas');

if (!pedidozap_limite_requisicao('marketplace_' . $acao, 120, 60)) {
    http_response_code(429);
    echo json_encode(['success' => false, 'message' => 'Muitas consultas. Aguarde um momento.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'listar_lojas') {
    $appEnvMkt = strtolower(trim((string) (function_exists('pz_db_env_val') ? pz_db_env_val('APP_ENV') : (getenv('APP_ENV') ?: ''))));
    $flagOcultarDemo = trim((string) (function_exists('pz_db_env_val') ? pz_db_env_val('ACHEIAKI_OCULTAR_DEMO_VITRINE') : (getenv('ACHEIAKI_OCULTAR_DEMO_VITRINE') ?: '')));
    $ocultarDemoVitrine = (($flagOcultarDemo === '1' || $appEnvMkt === 'production') && empty($_GET['incluir_demo']));

    if (!$ocultarDemoVitrine && is_file(__DIR__ . '/demo_seed_lib.php')) {
        require_once __DIR__ . '/demo_seed_lib.php';
        pedidozap_garantir_loja_demo();
    }
    $cidadeFiltro = pz_territorio_norm($_GET['cidade'] ?? $body['cidade'] ?? '');
    $bairroFiltro = pz_territorio_norm($_GET['bairro'] ?? $body['bairro'] ?? '');
    $nichoFiltro = pz_territorio_norm($_GET['nicho'] ?? $body['nicho'] ?? '');
    $busca = pz_territorio_norm($_GET['q'] ?? $body['q'] ?? '');
    $soAbertas = !empty($_GET['abertas']) || !empty($body['abertas']);
    $freteGratis = !empty($_GET['frete_gratis']) || !empty($body['frete_gratis']);
    $ordenar = (string) ($_GET['ordenar'] ?? $body['ordenar'] ?? 'territorio');
    $latCli = (float) ($_GET['lat'] ?? $body['lat'] ?? 0);
    $lngCli = (float) ($_GET['lng'] ?? $body['lng'] ?? 0);

    $todas = pz_territorio_coletar_lojas();
    $comparativoSegmentos = pz_territorio_comparativo_segmentos($todas);

    $cidades = [];
    $bairros = [];
    $nichos = [];
    $nichosCidade = [];
    foreach ($todas as $l) {
        if ($l['cidade'] !== '') {
            $cidades[$l['cidade']] = true;
        }
        if ($l['bairro'] !== '') {
            $bairros[$l['bairro']] = true;
        }
        if ($l['nicho'] !== '') {
            $nNorm = pz_territorio_norm((string) $l['nicho']);
            $nichos[$nNorm] = true;
            if ($cidadeFiltro === '' || pz_territorio_norm((string) $l['cidade']) === $cidadeFiltro) {
                $nichosCidade[$nNorm] = true;
            }
        }
    }

    $rotulosNicho = [
        'lanchonete' => 'Lanches & Burgers',
        'pizzaria' => 'Pizzaria',
        'marmitaria' => 'Marmitaria & Almoço',
        'pensao' => 'Pensão & Caseira',
        'acai' => 'Açaí & Sorvetes',
        'confeitaria' => 'Confeitaria & Doces',
        'bebidas' => 'Bebidas & Adega',
        'mercado' => 'Mercado & Mercearia',
        'farmacia' => 'Farmácia & Saúde',
        'petshop' => 'Pet Shop',
        'moda' => 'Roupas & Calçados',
        'eletronicos' => 'Eletrônicos & Celulares',
        'beleza' => 'Cosméticos & Beleza',
        'papelaria' => 'Papelaria & Presentes',
        'ferragens' => 'Construção & Casa',
        'comercio' => 'Loja & Comércio Local',
    ];

    $pzFmtHorario = function (array $horarios): string {
        $tz = new DateTimeZone('America/Sao_Paulo');
        $agora = new DateTimeImmutable('now', $tz);
        $diaHoje = (int) $agora->format('w');
        $nomes = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
        for ($off = 0; $off < 7; $off++) {
            $d = ($diaHoje + $off) % 7;
            $regra = $horarios[(string) $d] ?? ($horarios[$d] ?? null);
            if (!is_array($regra) || empty($regra['ativo'])) {
                continue;
            }
            $ini = trim((string) ($regra['inicio'] ?? '08:00'));
            $fim = trim((string) ($regra['fim'] ?? '22:00'));
            if ($off === 0) {
                return $ini . ' às ' . $fim;
            }
            return ($off === 1 ? 'Abre amanhã às ' : 'Abre ' . ($nomes[$d] ?? '') . ' às ') . $ini;
        }
        return '';
    };

    $montarItemLista = function (array $l, array $itensMatch, $dist) use ($rotulosNicho, $pzFmtHorario) {
        $raioLoja = max(1.0, (float) ($l['raio_entrega_km'] ?? 10));
        $foraRaio = ($dist !== null && $dist > $raioLoja);
        $entregaEstendida = ($dist !== null && $dist > 15.0 && !$foraRaio);
        $nichoKey = pz_territorio_norm((string) ($l['nicho'] ?? ''));
        $nichoRotulo = $rotulosNicho[$nichoKey] ?? ($l['nicho'] ? ucfirst((string) $l['nicho']) : 'Comércio local');
        $horariosLoja = is_array($l['horarios'] ?? null) ? $l['horarios'] : [];
        return [
            'slug' => $l['slug'],
            'eh_demonstracao' => ($l['slug'] === 'loja-demonstracao-acheiaki'),
            'nome' => $l['nome'],
            'slogan' => $l['slogan'] ?? '',
            'cnpj_verificado' => !empty($l['cnpj_verificado']),
            'nicho' => $l['nicho'],
            'nicho_rotulo' => $nichoRotulo,
            'cidade' => $l['cidade'],
            'bairro' => $l['bairro'],
            'estado' => $l['estado'],
            'aberto' => $l['aberto'],
            'horario_resumo' => $pzFmtHorario($horariosLoja),
            'cor_primaria' => $l['cor_primaria'],
            'cor_secundaria' => $l['cor_secundaria'] ?? '#1f2937',
            'logo_url' => $l['logo_url'],
            'hero_url' => $l['hero_url'] ?? 'assets/images/placeholder-hero.svg',
            'destaque' => $l['destaque'],
            'plano_slug' => $l['plano_slug'] ?? 'essencial',
            'plano_nome' => $l['plano_nome'] ?? 'Essencial',
            'selo_marketplace' => $l['selo_marketplace'] ?? '',
            'nota_media' => $l['nota_media'],
            'total_avaliacoes' => $l['total_avaliacoes'],
            'resumo_avaliacoes' => $l['resumo_avaliacoes'] ?? null,
            'tempo_medio_min' => $l['tempo_medio_min'],
            'taxa_entrega_base' => $l['taxa_entrega_base'],
            'pedido_minimo' => (float) ($l['frete']['pedido_minimo'] ?? 0),
            'raio_entrega_km' => $raioLoja,
            'preco_medio' => $l['preco_medio'],
            'media_preco_segmento' => $l['media_preco_segmento'] ?? 0,
            'economia_vs_segmento_pct' => (int) ($l['economia_vs_segmento_pct'] ?? 0),
            'melhor_preco_segmento' => !empty($l['melhor_preco_segmento']),
            'qtd_itens' => $l['qtd_itens'],
            'cupons_ativos' => $l['cupons_ativos'],
            'cupons_lista' => $l['cupons_lista'] ?? [],
            'pagamentos' => $l['pagamentos'] ?? [],
            'cadastro_completo' => !empty($l['cadastro_completo']),
            'score_territorio' => $l['score_territorio'],
            'distancia_km' => $dist,
            'fora_raio' => $foraRaio,
            'atende_regiao' => ($dist === null) ? true : !$foraRaio,
            'entrega_estendida' => $entregaEstendida,
            'url_loja' => $l['url_loja'],
            'itens_preview' => array_slice($itensMatch, 0, 4),
            'avaliacoes_recentes' => array_slice($l['avaliacoes'], 0, 3),
        ];
    };

    $resultado = [];
    foreach ($todas as $l) {
        $slugItem = strtolower((string) ($l['slug'] ?? ''));
        $ehDefaultVazio = ($slugItem === 'default')
            && (trim((string) ($l['nome'] ?? '')) === ''
                || stripos((string) ($l['nome'] ?? ''), 'Nome da Sua Loja') !== false
                || (trim((string) ($l['bairro'] ?? '')) === '' && trim((string) ($l['cidade'] ?? '')) === ''));
        if ($ehDefaultVazio) {
            continue;
        }
        $ehDemoItem = ($slugItem === 'loja-demonstracao-acheiaki' || !empty($l['eh_demo']));
        $ocultarDemoPorUsuario = (($_GET['ocultar_demo'] ?? '') === '1');
        if ($ehDemoItem && ($ocultarDemoPorUsuario || ($ocultarDemoVitrine && $busca === ''))) {
            continue;
        }
        if ($soAbertas && !$l['aberto']) {
            continue;
        }
        if ($freteGratis && $l['taxa_entrega_base'] > 0) {
            continue;
        }
        if ($cidadeFiltro !== '' && strpos(pz_territorio_norm($l['cidade']), $cidadeFiltro) === false) {
            continue;
        }
        if ($bairroFiltro !== '' && strpos(pz_territorio_norm($l['bairro']), $bairroFiltro) === false) {
            continue;
        }
        if ($nichoFiltro !== '' && pz_territorio_norm($l['nicho']) !== $nichoFiltro) {
            continue;
        }

        $itensMatch = [];
        if ($busca !== '') {
            $nichoKeyBusca = pz_territorio_norm((string) ($l['nicho'] ?? ''));
            $partesLoja = [
                (string) ($l['nome'] ?? ''),
                (string) ($l['nicho'] ?? ''),
                (string) ($rotulosNicho[$nichoKeyBusca] ?? ''),
                (string) ($l['slogan'] ?? ''),
                (string) ($l['bairro'] ?? ''),
                (string) ($l['cidade'] ?? ''),
            ];
            $catsLoja = is_array($l['categorias'] ?? null) ? $l['categorias'] : [];
            $catsComItem = [];
            foreach ($l['itens'] as $itCat) {
                $cKey = pz_territorio_norm((string) ($itCat['categoria'] ?? ''));
                if ($cKey !== '') {
                    $catsComItem[$cKey] = true;
                }
            }
            foreach ($catsLoja as $catSlug => $catMeta) {
                if (is_array($catMeta) && array_key_exists('ativo', $catMeta) && !$catMeta['ativo']) {
                    continue;
                }
                if (!isset($catsComItem[pz_territorio_norm((string) $catSlug)])) {
                    continue;
                }
                $partesLoja[] = (string) $catSlug;
                if (is_array($catMeta)) {
                    $partesLoja[] = (string) ($catMeta['nome'] ?? '');
                    $partesLoja[] = (string) ($catMeta['subtitulo'] ?? '');
                }
            }
            $hayLoja = pz_territorio_norm(implode(' ', $partesLoja));
            $sinonimosBusca = [
                'lanche' => ['lanches', 'lanchonete', 'hamburguer', 'hamburgueres', 'burger', 'xburguer', 'sanduiche'],
                'lanches' => ['lanche', 'lanchonete', 'hamburguer', 'burger'],
                'burger' => ['hamburguer', 'hamburgueres', 'lanche', 'lanchonete', 'xburguer'],
                'hamburguer' => ['lanche', 'lanches', 'lanchonete', 'burger', 'xburguer'],
                'pizza' => ['pizzaria', 'pizzas'],
                'acai' => ['acaiteria', 'sorvete'],
            ];
            $termosBusca = array_merge([$busca], $sinonimosBusca[$busca] ?? []);
            $confere = static function (string $hay) use ($termosBusca): bool {
                foreach ($termosBusca as $termo) {
                    $termo = pz_territorio_norm($termo);
                    if ($termo !== '' && strpos($hay, $termo) !== false) {
                        return true;
                    }
                }
                return false;
            };
            $matchLoja = $confere($hayLoja);
            foreach ($l['itens'] as $it) {
                $hayItem = pz_territorio_norm(($it['nome'] ?? '') . ' ' . ($it['descricao'] ?? '') . ' ' . ($it['categoria'] ?? ''));
                if ($confere($hayItem)) {
                    $itensMatch[] = $it;
                }
            }
            if (!$matchLoja && empty($itensMatch)) {
                continue;
            }
            if (empty($itensMatch)) {
                $itensMatch = array_slice($l['itens'], 0, 4);
            }
        } else {
            $itensMatch = array_slice($l['itens'], 0, 4);
        }

        $dist = ($latCli && $lngCli && $l['lat'] && $l['lng'])
            ? pz_territorio_distancia_km($latCli, $lngCli, $l['lat'], $l['lng'])
            : null;
        $resultado[] = $montarItemLista($l, $itensMatch, $dist);
    }

    // Fallback inteligente quando não houver lojas de um segmento na cidade/bairro ou perto:
    // 1) Busca lojas daquele segmento cujo raio configurado pelo CNPJ (ex.: 100 km) alcança o cliente.
    // 2) Compara melhores preços em outros segmentos próximos.
    $alertaExpansao = null;
    $alternativas = [];
    $temLocalNoFiltro = false;
    foreach ($resultado as $rItem) {
        if (!empty($rItem['atende_regiao']) && empty($rItem['entrega_estendida'])) {
            $temLocalNoFiltro = true;
            break;
        }
    }

    if ($nichoFiltro !== '' && !$temLocalNoFiltro) {
        $estendidasDoSeg = [];
        foreach ($todas as $l) {
            if (pz_territorio_norm($l['nicho']) !== $nichoFiltro) {
                continue;
            }
            if ($soAbertas && !$l['aberto']) {
                continue;
            }
            $dist = ($latCli && $lngCli && $l['lat'] && $l['lng'])
                ? pz_territorio_distancia_km($latCli, $lngCli, $l['lat'], $l['lng'])
                : null;
            $raioLoja = max(1.0, (float) ($l['raio_entrega_km'] ?? 10));
            if ($dist === null || $dist <= $raioLoja) {
                $itemEst = $montarItemLista($l, array_slice($l['itens'], 0, 4), $dist);
                $estendidasDoSeg[$l['slug']] = $itemEst;
            }
        }
        if (!empty($estendidasDoSeg)) {
            foreach ($resultado as $rEx) {
                $estendidasDoSeg[$rEx['slug']] = $rEx;
            }
            $resultado = array_values($estendidasDoSeg);
            $maiorRaio = max(array_column($resultado, 'raio_entrega_km'));
            $alertaExpansao = [
                'tipo' => 'raio_cnpj_estendido',
                'titulo' => 'Recomendação por Raio Estendido do CNPJ',
                'mensagem' => 'Não encontramos lojas desse segmento bem perto de você, então nossa IA buscou empresas com entrega estendida (até ' . $maiorRaio . ' km) que atendem sua localização.',
            ];
        } else {
            foreach ($todas as $l) {
                if (pz_territorio_norm($l['nicho']) === $nichoFiltro) {
                    continue;
                }
                if ($soAbertas && !$l['aberto']) {
                    continue;
                }
                $dist = ($latCli && $lngCli && $l['lat'] && $l['lng'])
                    ? pz_territorio_distancia_km($latCli, $lngCli, $l['lat'], $l['lng'])
                    : null;
                $raioLoja = max(1.0, (float) ($l['raio_entrega_km'] ?? 10));
                if ($dist === null || $dist <= $raioLoja) {
                    $alternativas[] = $montarItemLista($l, array_slice($l['itens'], 0, 4), $dist);
                }
            }
            usort($alternativas, function ($a, $b) {
                return ($b['economia_vs_segmento_pct'] <=> $a['economia_vs_segmento_pct'])
                    ?: ($b['score_territorio'] <=> $a['score_territorio']);
            });
            $alternativas = array_slice($alternativas, 0, 6);
            $alertaExpansao = [
                'tipo' => 'comparativo_outros_segmentos',
                'titulo' => 'Esse segmento ainda não atende nesta região',
                'mensagem' => 'Veja outras lojas e segmentos que já entregam perto do seu endereço:',
            ];
        }
    }

    // Conta quantas empresas existem na região do cliente (ignorando nicho/horário/busca) para mensagens claras quando vazio
    $totalRegiao = 0;
    foreach ($todas as $l) {
        if ($cidadeFiltro !== '' && strpos(pz_territorio_norm($l['cidade']), $cidadeFiltro) === false) {
            continue;
        }
        if ($bairroFiltro !== '' && strpos(pz_territorio_norm($l['bairro']), $bairroFiltro) === false) {
            continue;
        }
        $distReg = ($latCli && $lngCli && $l['lat'] && $l['lng'])
            ? pz_territorio_distancia_km($latCli, $lngCli, $l['lat'], $l['lng'])
            : null;
        $raioReg = max(1.0, (float) ($l['raio_entrega_km'] ?? 10));
        if ($distReg === null || $distReg <= $raioReg) {
            $totalRegiao++;
        }
    }

    usort($resultado, function ($a, $b) use ($ordenar) {
        $demoA = !empty($a['eh_demonstracao']) || (($a['slug'] ?? '') === 'loja-demonstracao-acheiaki');
        $demoB = !empty($b['eh_demonstracao']) || (($b['slug'] ?? '') === 'loja-demonstracao-acheiaki');
        if ($demoA !== $demoB) {
            return (int) $demoA <=> (int) $demoB;
        }
        if ($ordenar === 'preco') {
            return ($b['economia_vs_segmento_pct'] <=> $a['economia_vs_segmento_pct'])
                ?: (($a['preco_medio'] > 0 ? $a['preco_medio'] : 9999) <=> ($b['preco_medio'] > 0 ? $b['preco_medio'] : 9999));
        }
        if ($ordenar === 'tempo') {
            return ($a['tempo_medio_min'] <=> $b['tempo_medio_min']) ?: ($b['score_territorio'] <=> $a['score_territorio']);
        }
        if ($ordenar === 'nota') {
            return ($b['nota_media'] <=> $a['nota_media']) ?: ($b['total_avaliacoes'] <=> $a['total_avaliacoes']);
        }
        if ($ordenar === 'taxa') {
            return ($a['taxa_entrega_base'] <=> $b['taxa_entrega_base']) ?: ($b['score_territorio'] <=> $a['score_territorio']);
        }
        if ($ordenar === 'distancia' && $a['distancia_km'] !== null && $b['distancia_km'] !== null) {
            return $a['distancia_km'] <=> $b['distancia_km'];
        }
        // Padrão: lojas reais -> atende região -> destaque -> aberto -> score -> nota
        return ((int) $b['atende_regiao'] <=> (int) $a['atende_regiao'])
            ?: ((int) $b['destaque'] <=> (int) $a['destaque'])
            ?: ((int) $b['aberto'] <=> (int) $a['aberto'])
            ?: ($b['score_territorio'] <=> $a['score_territorio'])
            ?: ($b['nota_media'] <=> $a['nota_media']);
    });

    echo json_encode([
        'success' => true,
        'lojas' => $resultado,
        'total_lojas_regiao' => $totalRegiao,
        'total_lojas_plataforma' => count($todas),
        'comparativo_segmentos' => $comparativoSegmentos,
        'alerta_expansao' => $alertaExpansao,
        'recomendacoes_alternativas' => $alternativas,
        'filtros_disponiveis' => [
            'cidades' => array_keys($cidades),
            'bairros' => array_keys($bairros),
            'nichos' => array_keys($nichos),
            'nichos_cidade' => array_keys($nichosCidade),
        ],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'detalhar_loja') {
    $slug = strtolower(trim((string) ($_GET['slug'] ?? $body['slug'] ?? 'default')));
    $latCli = (float) ($_GET['lat'] ?? $body['lat'] ?? 0);
    $lngCli = (float) ($_GET['lng'] ?? $body['lng'] ?? 0);
    $detalhe = pz_territorio_buscar_loja_detalhe($slug, $latCli, $lngCli);
    if (!$detalhe) {
        http_response_code(404);
        echo json_encode(['success' => false, 'message' => 'Loja não encontrada.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    echo json_encode(['success' => true, 'loja' => $detalhe], JSON_UNESCAPED_UNICODE);
    exit;
}

function pz_mkt_chave_hmac()
{
    if (function_exists('pz_db_env_val')) {
        $envSecret = pz_db_env_val('ACHEIAKI_APP_SECRET');
        if (strlen($envSecret) >= 32) {
            return $envSecret;
        }
    }
    $anterior = Database::getTenant();
    Database::setTenant('default');
    $sqlData = Database::readStrict('comprador_secret.json');
    Database::setTenant($anterior);
    if (is_array($sqlData) && !empty($sqlData['secret'])) {
        return (string) $sqlData['secret'];
    }
    $secretFile = __DIR__ . '/data/.comprador_secret';
    if (is_file($secretFile)) {
        return trim((string) @file_get_contents($secretFile));
    }
    return '';
}

function pz_mkt_validar_token_comprador($token)
{
    $secret = pz_mkt_chave_hmac();
    if ($secret === '' || $token === '') {
        return null;
    }
    $raw = base64_decode((string) $token, true);
    if ($raw === false) {
        return null;
    }
    $partes = explode('|', $raw);
    if (count($partes) !== 3) {
        return null;
    }
    [$tel, $exp, $sig] = $partes;
    if ((int) $exp < time()) {
        return null;
    }
    $esperado = hash_hmac('sha256', $tel . '|' . $exp, $secret);
    return hash_equals($esperado, $sig) ? $tel : null;
}

if ($acao === 'meus_pedidos') {
    $token = (string) ($_GET['token'] ?? $body['token'] ?? '');
    $telToken = pz_mkt_validar_token_comprador($token);
    $codigosLocaisRaw = $_GET['codigos'] ?? $body['codigos'] ?? '';
    $codigosLocais = is_array($codigosLocaisRaw)
        ? array_values(array_filter(array_map('trim', $codigosLocaisRaw)))
        : array_values(array_filter(array_map('trim', explode(',', (string) $codigosLocaisRaw))));

    if ($telToken === null && empty($codigosLocais)) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'autenticado' => false,
            'requer_autenticacao' => true,
            'message' => 'Por segurança, entre com seu WhatsApp (código OTP) ou senha para visualizar seus pedidos.',
            'pedidos' => [],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $telBusca = $telToken ?: '';
    $lojas = pz_territorio_coletar_lojas();
    $anterior = Database::getTenant();
    $encontrados = [];

    foreach ($lojas as $loja) {
        $slug = $loja['slug'];
        Database::setTenant($slug);
        $pedidos = Database::read('pedidos.json');
        $avaliados = [];
        foreach (Database::read('avaliacoes.json') as $av) {
            if (is_array($av) && !empty($av['pedido_id'])) {
                $avaliados[(string) $av['pedido_id']] = (int) ($av['nota'] ?? 5);
            }
        }

        foreach ($pedidos as $p) {
            if (!is_array($p)) {
                continue;
            }
            $idPed = (string) ($p['id'] ?? '');
            $cod = (string) ($p['codigo'] ?? $p['codigo_acesso'] ?? '');
            $temCodigoLocal = ($cod !== '' && in_array($cod, $codigosLocais, true));

            if ($telToken !== null) {
                $telPed = preg_replace('/\D/', '', (string) ($p['celular'] ?? $p['telefone'] ?? $p['whatsapp'] ?? $p['cliente_telefone'] ?? ''));
                if (strlen($telPed) >= 12 && strpos($telPed, '55') === 0) {
                    $telPed = substr($telPed, 2);
                }
                if (($telPed === '' || $telPed !== $telBusca) && !$temCodigoLocal) {
                    continue;
                }
            } elseif (!$temCodigoLocal) {
                continue;
            }

            $podeRastrear = ($telToken !== null) || $temCodigoLocal;
            $rastreioUrl = $podeRastrear
                ? ('rastreio.html?id=' . rawurlencode($idPed)
                    . ($cod !== '' ? '&c=' . rawurlencode($cod) : '')
                    . ($slug !== 'default' ? '&tenant=' . rawurlencode($slug) : ''))
                : '';

            $encontrados[] = [
                'id' => $idPed,
                'codigo' => $cod,
                'tenant' => $slug,
                'loja_nome' => $loja['nome'],
                'loja_logo' => $loja['logo_url'],
                'loja_cor' => $loja['cor_primaria'],
                'url_loja' => $loja['url_loja'],
                'url_rastreio' => $rastreioUrl,
                'status' => (string) ($p['status'] ?? 'novo'),
                'cancelado' => !empty($p['cancelado']),
                'subtotal' => (float) ($p['subtotal'] ?? 0),
                'frete' => (float) ($p['frete'] ?? 0),
                'desconto' => (float) ($p['desconto'] ?? 0),
                'total' => (float) ($p['total'] ?? 0),
                'pagamento' => (string) ($p['pagamento'] ?? ''),
                'recebimento' => (string) ($p['recebimento'] ?? $p['tipo_entrega'] ?? ''),
                'entrega_texto' => $podeRastrear ? (string) ($p['entrega'] ?? '') : '',
                'criado_em' => (string) ($p['timestamp'] ?? $p['criado_em'] ?? $p['data'] ?? ''),
                'itens' => array_map(function ($it) {
                    return [
                        'nome' => (string) ($it['nome'] ?? 'Item'),
                        'quantidade' => (int) ($it['quantidade'] ?? 1),
                    ];
                }, (array) ($p['itens'] ?? [])),
                'entregador_nome' => (string) ($p['entregador_nome'] ?? ''),
                'ja_avaliado' => isset($avaliados[$idPed]),
                'nota_dada' => $avaliados[$idPed] ?? null,
            ];
        }
    }

    Database::setTenant($anterior);
    usort($encontrados, function ($a, $b) {
        return strcmp((string) $b['criado_em'], (string) $a['criado_em']);
    });

    echo json_encode([
        'success' => true,
        'autenticado' => $telToken !== null,
        'pedidos' => array_slice($encontrados, 0, 40),
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'avaliacoes_loja') {
    $slug = strtolower(trim((string) ($_GET['tenant'] ?? $_GET['slug'] ?? $body['tenant'] ?? $body['slug'] ?? 'default')));
    $detalhe = pz_territorio_buscar_loja_detalhe($slug);
    if (!$detalhe) {
        http_response_code(404);
        echo json_encode(['success' => false, 'message' => 'Loja não encontrada.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $filtroNota = isset($_GET['nota']) ? (int) $_GET['nota'] : 0;
    $soCom = !empty($_GET['com_comentario']);
    $soResp = !empty($_GET['com_resposta']);
    $listaAv = is_array($detalhe['avaliacoes'] ?? null) ? $detalhe['avaliacoes'] : [];
    $filtradas = array_values(array_filter($listaAv, function ($av) use ($filtroNota, $soCom, $soResp) {
        if (!is_array($av)) {
            return false;
        }
        if ($filtroNota >= 1 && $filtroNota <= 5 && (int) ($av['nota'] ?? 0) !== $filtroNota) {
            return false;
        }
        if ($soCom && trim((string) ($av['comentario'] ?? '')) === '') {
            return false;
        }
        if ($soResp && trim((string) ($av['resposta_loja'] ?? '')) === '') {
            return false;
        }
        return true;
    }));
    echo json_encode([
        'success' => true,
        'tenant' => $slug,
        'nome_loja' => $detalhe['nome'] ?? $slug,
        'nota_media' => $detalhe['nota_media'] ?? 4.8,
        'total_avaliacoes' => $detalhe['total_avaliacoes'] ?? 0,
        'resumo' => $detalhe['resumo_avaliacoes'] ?? null,
        'avaliacoes' => $filtradas,
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'avaliar') {
    $slug = strtolower(trim((string) ($body['tenant'] ?? 'default')));
    $pedidoIdAv = trim((string) ($body['pedido_id'] ?? ''));
    $comentarioAv = trim(strip_tags((string) ($body['comentario'] ?? '')));
    $nomeAv = trim(strip_tags((string) ($body['cliente_nome'] ?? '')));
    $verificada = false;

    if ($pedidoIdAv !== '') {
        $anteriorAv = Database::getTenant();
        Database::setTenant($slug);
        $pedidoExiste = Database::findOrder($pedidoIdAv);
        Database::setTenant($anteriorAv);
        if (!$pedidoExiste) {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => 'Código de pedido não encontrado nesta loja.'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $verificada = true;
    } else {
        if (mb_strlen($nomeAv, 'UTF-8') < 2 || mb_strlen($comentarioAv, 'UTF-8') < 4) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => 'Informe seu nome e conte sua experiência com o estabelecimento (mín. 4 caracteres).'], JSON_UNESCAPED_UNICODE);
            exit;
        }
        $telAv = preg_replace('/\D/', '', (string) ($body['telefone'] ?? ''));
        if (strlen($telAv) >= 10) {
            $anteriorAv = Database::getTenant();
            Database::setTenant($slug);
            $pedidosLoja = Database::read('pedidos.json');
            Database::setTenant($anteriorAv);
            if (is_array($pedidosLoja)) {
                foreach ($pedidosLoja as $pl) {
                    $telPed = preg_replace('/\D/', '', (string) ($pl['celular'] ?? ''));
                    if ($telPed !== '' && substr($telPed, -8) === substr($telAv, -8)) {
                        $verificada = true;
                        break;
                    }
                }
            }
        }
    }

    $body['verificada'] = $verificada;
    $res = pz_territorio_registrar_avaliacao($slug, $body);
    if (empty($res['success'])) {
        http_response_code(400);
    }
    echo json_encode($res, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($acao === 'indicar_loja') {
    if (trim((string) ($body['website'] ?? '')) !== '') {
        echo json_encode(['success' => true, 'message' => 'Recebido! Vamos analisar a indicação.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $ipInd = preg_replace('/[^0-9a-fA-F.:]/', '', (string) ($_SERVER['REMOTE_ADDR'] ?? 'cli'));
    $lockInd = sys_get_temp_dir() . '/aki_ind_' . md5($ipInd) . '.json';
    $janela = 300;
    $hits = [];
    if (is_file($lockInd)) {
        $rawHits = json_decode((string) @file_get_contents($lockInd), true);
        if (is_array($rawHits)) {
            $hits = array_values(array_filter($rawHits, static fn($t) => (int) $t > (time() - $janela)));
        }
    }
    if (count($hits) >= 5) {
        http_response_code(429);
        echo json_encode(['success' => false, 'message' => 'Muitas indicações em sequência. Aguarde alguns minutos e tente novamente.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $hits[] = time();
    @file_put_contents($lockInd, json_encode($hits));

    $nomeInd = trim(strip_tags((string) ($body['nome_loja'] ?? '')));
    $contatoInd = trim(strip_tags((string) ($body['contato'] ?? '')));
    $bairroInd = trim(strip_tags((string) ($body['bairro'] ?? '')));
    $quemInd = trim(strip_tags((string) ($body['quem_indicou'] ?? '')));
    if (mb_strlen($nomeInd, 'UTF-8') < 2 || mb_strlen($bairroInd, 'UTF-8') < 2) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Informe o nome da loja e o bairro para que possamos convidá-la.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $chaveInd = pz_territorio_norm($nomeInd . '_' . $bairroInd);
    $qtdTotal = 1;
    $antT = Database::getTenant();
    try {
        Database::setTenant('default');
        Database::mutate('indicacoes_lojas.json', function (&$lista) use ($chaveInd, $nomeInd, $contatoInd, $bairroInd, $quemInd, &$qtdTotal) {
            if (!is_array($lista)) {
                $lista = [];
            }
            foreach ($lista as $i => $it) {
                if (is_array($it) && ($it['chave'] ?? '') === $chaveInd) {
                    $lista[$i]['pedidos_indicacao'] = (int) ($it['pedidos_indicacao'] ?? 1) + 1;
                    $lista[$i]['ultimo_em'] = date('Y-m-d H:i:s');
                    if ($contatoInd !== '' && empty($it['contato'])) {
                        $lista[$i]['contato'] = $contatoInd;
                    }
                    $qtdTotal = $lista[$i]['pedidos_indicacao'];
                    return true;
                }
            }
            array_unshift($lista, [
                'id' => 'ind_' . substr(md5($chaveInd . microtime(true)), 0, 8),
                'chave' => $chaveInd,
                'nome_loja' => $nomeInd,
                'contato' => $contatoInd,
                'bairro' => $bairroInd,
                'quem_indicou' => $quemInd,
                'pedidos_indicacao' => 1,
                'criado_em' => date('Y-m-d H:i:s'),
                'ultimo_em' => date('Y-m-d H:i:s'),
            ]);
            $lista = array_slice($lista, 0, 200);
            return true;
        });
    } finally {
        Database::setTenant($antT);
    }
    echo json_encode([
        'success' => true,
        'pedidos_indicacao' => $qtdTotal,
        'message' => 'Indicação recebida! Nossa equipe vai convidar "' . $nomeInd . '" com prova social dos moradores (' . $qtdTotal . ' pedido(s)).',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'message' => 'Ação desconhecida no Marketplace.'], JSON_UNESCAPED_UNICODE);
