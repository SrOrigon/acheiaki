<?php
/**
 * Catálogo Oficial de Planos e Controle Real de Recursos (Feature Gating) — AcheIAki
 * Modelo comercial: 1 Unidade Física = 1 Assinatura, 0% comissão por pedido:
 *   - start (R$ 49,90/mês)    — Até 100 pedidos/mês e 30 produtos
 *   - pro   (R$ 99,90/mês)    — MAIS ESCOLHIDO: Até 300 pedidos/mês, 80 produtos, Cozinha e 30 recuperações/mês
 *   - scale (R$ 169,90/mês)   — Pedidos/produtos ilimitados (sem taxa por venda),
 *                               até 1.000 disparos ativos WhatsApp/IA/mês, IA 24h, CSV livre e Selo Oficial
 */

function pz_planos_precos_padrao(): array
{
    return [
        'start' => 49.90,
        'pro' => 99.90,
        'scale' => 169.90,
    ];
}

function pz_plano_normalizar($slug): string
{
    $s = strtolower(trim((string) $slug));
    $mapa = [
        'start' => 'start',
        'essencial' => 'start',
        'basico' => 'start',
        'básico' => 'start',
        'entrada' => 'start',
        'pro' => 'pro',
        'profissional' => 'pro',
        'intermediario' => 'pro',
        'mensal' => 'pro',
        'scale' => 'scale',
        'scale_ia' => 'scale',
        'scale-ia' => 'scale',
        'teste' => 'start',
        'enterprise' => 'scale',
        'empresarial' => 'scale',
        'rede' => 'scale',
        'premium' => 'scale',
        'avancado' => 'scale',
        'avançado' => 'scale',
        'completo' => 'scale',
    ];
    return $mapa[$s] ?? 'start';
}

function pz_planos_ordem(): array
{
    return ['start', 'pro', 'scale'];
}

function pz_planos_catalogo(?array $saasCfg = null): array
{
    if ($saasCfg === null && function_exists('pedidozap_saas_config')) {
        $saasCfg = pedidozap_saas_config();
    }
    $saasCfg = is_array($saasCfg) ? $saasCfg : [];
    $precosPadrao = pz_planos_precos_padrao();
    $precosSalvos = is_array($saasCfg['planos_precos'] ?? null) ? $saasCfg['planos_precos'] : [];
    $ehTabelaLegada = isset($precosSalvos['start'], $precosSalvos['pro'], $precosSalvos['scale'])
        && abs((float) $precosSalvos['start'] - 59.90) < 0.01
        && abs((float) $precosSalvos['pro'] - 109.90) < 0.01
        && abs((float) $precosSalvos['scale'] - 150.00) < 0.01;
    if ($ehTabelaLegada) {
        $precosSalvos = $precosPadrao;
    }

    $precoDe = static function (string $slug) use ($precosPadrao, $precosSalvos): float {
        if (isset($precosSalvos[$slug]) && is_numeric($precosSalvos[$slug]) && (float) $precosSalvos[$slug] > 0) {
            return round((float) $precosSalvos[$slug], 2);
        }
        return $precosPadrao[$slug];
    };

    $descAnualPct = isset($saasCfg['desconto_anual_pct']) && is_numeric($saasCfg['desconto_anual_pct'])
        ? max(0, min(50, (int) $saasCfg['desconto_anual_pct']))
        : 20;
    $fatorAnual = (100 - $descAnualPct) / 100;

    $calcAnual = static function (float $mensal) use ($fatorAnual): array {
        $equivMensal = round($mensal * $fatorAnual, 2);
        $totalAnual = round($equivMensal * 12, 2);
        return [$totalAnual, $equivMensal];
    };

    $pStart = $precoDe('start');
    $pPro = $precoDe('pro');
    $pScale = $precoDe('scale');

    [$aStart, $amStart] = $calcAnual($pStart);
    [$aPro, $amPro] = $calcAnual($pPro);
    [$aScale, $amScale] = $calcAnual($pScale);

    return [
        'start' => [
            'slug' => 'start',
            'nome' => 'Start',
            'subtitulo' => 'Porta de entrada sem comissão',
            'publico' => 'Para começar com catálogo próprio, 0% de comissão e até 100 pedidos/mês.',
            'badge' => 'Porta de entrada',
            'recomendado' => false,
            'preco_mensal' => $pStart,
            'preco_anual' => $aStart,
            'preco_anual_mensal' => $amStart,
            'desconto_anual_pct' => $descAnualPct,
            'boost_territorio' => 0,
            'selo_marketplace' => '',
            'limites' => [
                'max_pedidos_mes' => 100,
                'max_produtos' => 30,
                'max_recuperacoes_mes' => 0,
                'max_funcionarios' => 0,
                'max_unidades' => 1,
                'franquia_justa_vendas_mes' => 0,
            ],
            'recursos' => [
                'vitrine_marketplace' => true,
                'pedidos_ilimitados_zero_comissao' => false,
                'painel_kanban_cozinha' => true,
                'cozinha_motoboy' => false,
                'impressao_termica' => true,
                'rastreio_cliente' => true,
                'avaliacoes_publicas' => true,
                'cardapio_ilimitado' => false,
                'caixa_financeiro_dre' => false,
                'dre_completo' => false,
                'crm_cupons_fidelidade' => false,
                'csv_export' => false,
                'entregadores_gps' => false,
                'equipe_rbac' => false,
                'wpp_robo_auto' => false,
                'ia_vitrine' => false,
                'ia_gestor_acoes' => false,
                'ia_pessoal_externa' => false,
                'estoque_ficha_cmv' => false,
                'push_campanhas' => false,
                'pdv_open_delivery' => false,
                'fiscal_nfce' => false,
                'auditoria_backup' => false,
                'destaque_marketplace' => false,
                'multi_unidades' => false,
            ],
            'itens_destaque' => [
                '0% de comissão por pedido · até 100 pedidos/mês',
                'Até 30 produtos cadastrados com WebP automático (< 150 KB)',
                'Painel simples de pedidos e link curto (/sua-loja)',
                'Sem tela de cozinha/motoboy, robô automático ou CSV de clientes',
            ],
        ],
        'pro' => [
            'slug' => 'pro',
            'nome' => 'Pro',
            'subtitulo' => 'Crescimento com cozinha e recuperação',
            'publico' => 'O favorito das lojas: até 300 pedidos/mês com Tela de Cozinha, cupons e recuperação de carrinho.',
            'badge' => 'Mais escolhido',
            'recomendado' => true,
            'preco_mensal' => $pPro,
            'preco_anual' => $aPro,
            'preco_anual_mensal' => $amPro,
            'desconto_anual_pct' => $descAnualPct,
            'boost_territorio' => 5,
            'selo_marketplace' => '',
            'limites' => [
                'max_pedidos_mes' => 300,
                'max_produtos' => 80,
                'max_recuperacoes_mes' => 30,
                'max_funcionarios' => 3,
                'max_unidades' => 1,
                'franquia_justa_vendas_mes' => 0,
            ],
            'recursos' => [
                'vitrine_marketplace' => true,
                'pedidos_ilimitados_zero_comissao' => false,
                'painel_kanban_cozinha' => true,
                'cozinha_motoboy' => true,
                'impressao_termica' => true,
                'rastreio_cliente' => true,
                'avaliacoes_publicas' => true,
                'cardapio_ilimitado' => false,
                'caixa_financeiro_dre' => true,
                'dre_completo' => false,
                'crm_cupons_fidelidade' => true,
                'csv_export' => false,
                'entregadores_gps' => false,
                'equipe_rbac' => true,
                'wpp_robo_auto' => false,
                'ia_vitrine' => false,
                'ia_gestor_acoes' => false,
                'ia_pessoal_externa' => false,
                'estoque_ficha_cmv' => false,
                'push_campanhas' => false,
                'pdv_open_delivery' => false,
                'fiscal_nfce' => false,
                'auditoria_backup' => false,
                'destaque_marketplace' => false,
                'multi_unidades' => false,
            ],
            'itens_destaque' => [
                'Até 300 pedidos/mês e até 80 produtos · 0% comissão',
                'Tela dedicada de Cozinha/Expedição + impressão térmica',
                'Recuperação de carrinho abandonado (até 30 disparos/mês) + Cupons',
                'Relatório mensal simples + até 3 funcionários (sem IA 24h nem CSV)',
            ],
        ],
        'scale' => [
            'slug' => 'scale',
            'nome' => 'Scale IA',
            'subtitulo' => 'Operação ilimitada + Assistente automático 24h + Topo das buscas',
            'publico' => 'Para operações maiores: pedidos e produtos ilimitados sem taxa por venda, assistente automático próprio 24h e gestão completa.',
            'badge' => 'Completo + IA',
            'recomendado' => false,
            'preco_mensal' => $pScale,
            'preco_anual' => $aScale,
            'preco_anual_mensal' => $amScale,
            'desconto_anual_pct' => $descAnualPct,
            'boost_territorio' => 14,
            'selo_marketplace' => 'Oficial Scale IA',
            'limites' => [
                'max_pedidos_mes' => 0, // pedidos e produtos ilimitados (sem taxa por venda)
                'max_produtos' => 0,
                'max_recuperacoes_mes' => 1000, // até 1.000 disparos ativos WhatsApp/IA por mês inclusos
                'max_funcionarios' => 0,
                'max_unidades' => 1, // 1 unidade física = 1 assinatura
                'franquia_justa_vendas_mes' => 0,
            ],
            'recursos' => [
                'vitrine_marketplace' => true,
                'pedidos_ilimitados_zero_comissao' => true,
                'painel_kanban_cozinha' => true,
                'cozinha_motoboy' => true,
                'impressao_termica' => true,
                'rastreio_cliente' => true,
                'avaliacoes_publicas' => true,
                'cardapio_ilimitado' => true,
                'caixa_financeiro_dre' => true,
                'dre_completo' => true,
                'crm_cupons_fidelidade' => true,
                'csv_export' => true,
                'entregadores_gps' => true,
                'equipe_rbac' => true,
                'wpp_robo_auto' => true,
                'ia_vitrine' => true,
                'ia_gestor_acoes' => true,
                'ia_pessoal_externa' => true,
                'estoque_ficha_cmv' => true,
                'push_campanhas' => true,
                'pdv_open_delivery' => true,
                'fiscal_nfce' => true,
                'auditoria_backup' => true,
                'destaque_marketplace' => true,
                'multi_unidades' => true,
            ],
            'itens_destaque' => [
                'Pedidos e produtos ilimitados (sem taxa por venda)',
                'Painel + Cozinha + Rastreio Motoboy + Selo Oficial no topo do bairro',
                'Assistente automático 24h na vitrine e painel (motor próprio, sem custo de API externa)',
                'Recuperação de carrinhos e recompra (até 1.000/mês via WhatsApp 1 clique ou API) + Exportação CSV',
                'Caixa/DRE, Estoque CMV, NFC-e, PDV e sincronização Matriz → Filiais (1 assinatura/unidade)',
            ],
        ],
    ];
}

function pz_plano_preco_ciclo(string $planoSlug, string $ciclo = 'mensal', ?array $saasCfg = null): float
{
    $norm = pz_plano_normalizar($planoSlug);
    $cat = pz_planos_catalogo($saasCfg);
    $def = $cat[$norm] ?? $cat['start'];
    return strtolower(trim($ciclo)) === 'anual' ? (float) $def['preco_anual'] : (float) $def['preco_mensal'];
}

function pz_plano_da_loja(?string $slugTenant = null, ?array $lojaMeta = null, ?array $saasCfg = null): array
{
    $tenant = $slugTenant !== null && $slugTenant !== ''
        ? $slugTenant
        : (class_exists('Database') ? Database::getTenant() : 'default');

    if ($lojaMeta !== null) {
        $loja = $lojaMeta;
    } else {
        $registro = function_exists('pedidozap_ler_registro') ? pedidozap_ler_registro() : [];
        $loja = is_array($registro[$tenant] ?? null) ? $registro[$tenant] : [];
    }
    $planoBruto = (string) ($loja['plano'] ?? '');
    $emTeste = !empty($loja['em_teste']) || $planoBruto === 'teste' || (($loja['status'] ?? '') === 'teste');

    if ($tenant === 'default' && $planoBruto === '') {
        $slugEfetivo = 'scale';
    } elseif ($emTeste) {
        // Período de teste grátis usa exclusivamente o plano básico Start;
        // para liberar recursos Pro ou Scale IA, é necessário pagamento.
        $slugEfetivo = 'start';
    } else {
        $slugEfetivo = pz_plano_normalizar($planoBruto !== '' ? $planoBruto : 'start');
    }

    $catalogo = pz_planos_catalogo($saasCfg);
    $def = $catalogo[$slugEfetivo] ?? $catalogo['start'];
    $def['em_teste'] = $emTeste;
    $def['plano_bruto'] = $planoBruto;
    $def['plano_escolhido'] = pz_plano_normalizar((string) ($loja['plano_escolhido'] ?? ($emTeste ? 'start' : $slugEfetivo)));
    $def['ciclo'] = strtolower((string) ($loja['ciclo_cobranca'] ?? 'mensal')) === 'anual' ? 'anual' : 'mensal';
    $def['grupo_rede'] = trim((string) ($loja['grupo_rede'] ?? ''));
    return $def;
}

function pz_plano_tem_recurso(string $recurso, ?string $slugTenant = null, bool $isMaster = false): bool
{
    if ($isMaster) {
        return true;
    }
    $plano = pz_plano_da_loja($slugTenant);
    return !empty($plano['recursos'][$recurso]);
}

function pz_plano_exigir(string $recurso, string $rotuloRecurso, string $planoMinimo = 'pro', bool $isMaster = false): void
{
    if (pz_plano_tem_recurso($recurso, null, $isMaster)) {
        return;
    }
    $atual = pz_plano_da_loja();
    $cat = pz_planos_catalogo();
    $minDef = $cat[pz_plano_normalizar($planoMinimo)] ?? $cat['pro'];
    http_response_code(402);
    echo json_encode([
        'success' => false,
        'codigo_erro' => 'upgrade_plano',
        'recurso' => $recurso,
        'plano_atual' => $atual['slug'],
        'plano_atual_nome' => $atual['nome'],
        'plano_necessario' => $minDef['slug'],
        'plano_necessario_nome' => $minDef['nome'],
        'preco_necessario' => $minDef['preco_mensal'],
        'message' => $rotuloRecurso . ' está disponível a partir do plano ' . $minDef['nome']
            . ' (R$ ' . number_format((float) $minDef['preco_mensal'], 2, ',', '.') . '/mês). Faça upgrade na aba Meu Plano.',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

function pz_plano_contar_produtos_cardapio($cardapio): int
{
    if (!is_array($cardapio)) {
        return 0;
    }
    $total = 0;
    foreach ($cardapio as $lista) {
        if (!is_array($lista)) {
            continue;
        }
        foreach ($lista as $item) {
            if (is_array($item) && trim((string) ($item['nome'] ?? '')) !== '') {
                $total++;
            }
        }
    }
    return $total;
}

function pz_plano_resumo_consumo(?string $slugTenant = null): array
{
    $tenant = $slugTenant !== null && $slugTenant !== ''
        ? $slugTenant
        : (class_exists('Database') ? Database::getTenant() : 'default');
    $plano = pz_plano_da_loja($tenant);
    $lim = $plano['limites'] ?? [];
    $maxPed = (int) ($lim['max_pedidos_mes'] ?? 0);
    $maxProd = (int) ($lim['max_produtos'] ?? 0);
    $maxRec = (int) ($lim['max_recuperacoes_mes'] ?? 0);
    $franquiaVendas = (float) ($lim['franquia_justa_vendas_mes'] ?? 0);

    $ant = class_exists('Database') ? Database::getTenant() : 'default';
    $pedMes = 0;
    $vendasMes = 0.0;
    $prodsAtivos = 0;
    $recMes = 0;
    try {
        if (class_exists('Database')) {
            Database::setTenant($tenant);
            $pedidos = Database::readStrict('pedidos.json');
            if (is_array($pedidos)) {
                $ym = date('Y-m');
                foreach ($pedidos as $p) {
                    if (!is_array($p) || !empty($p['cancelado'])) {
                        continue;
                    }
                    $ts = strtotime((string) ($p['timestamp'] ?? $p['created_at'] ?? $p['criado_em'] ?? ''));
                    if ($ts && date('Y-m', $ts) === $ym) {
                        $pedMes++;
                        $vendasMes += (float) ($p['total'] ?? 0);
                    }
                }
            }
            $card = Database::readStrict('cardapio.json');
            $prodsAtivos = pz_plano_contar_produtos_cardapio($card);
            $autoLog = Database::readStrict('worker_automacoes_log.json');
            if (is_array($autoLog) && isset($autoLog['recuperacoes_mes'][date('Y-m')])) {
                $recMes = (int) $autoLog['recuperacoes_mes'][date('Y-m')];
            }
        }
    } finally {
        if (class_exists('Database')) {
            Database::setTenant($ant);
        }
    }

    $pctPed = $maxPed > 0 ? min(100, (int) round(($pedMes / $maxPed) * 100)) : 0;
    $atingiuPed = ($maxPed > 0 && $pedMes >= $maxPed);
    $atingiuProd = ($maxProd > 0 && $prodsAtivos >= $maxProd);
    $proximoPlano = ($plano['slug'] === 'start') ? 'pro' : 'scale';

    return [
        'plano_slug' => $plano['slug'],
        'plano_nome' => $plano['nome'],
        'em_teste' => !empty($plano['em_teste']),
        'pedidos_mes' => $pedMes,
        'max_pedidos_mes' => $maxPed,
        'pedidos_pct' => $pctPed,
        'vendas_mes' => round($vendasMes, 2),
        'franquia_justa_vendas_mes' => $franquiaVendas,
        'acima_franquia_justa' => ($franquiaVendas > 0 && $vendasMes > $franquiaVendas),
        'produtos_qtd' => $prodsAtivos,
        'max_produtos' => $maxProd,
        'recuperacoes_mes' => $recMes,
        'max_recuperacoes_mes' => $maxRec,
        'atingiu_pedidos' => $atingiuPed,
        'atingiu_produtos' => $atingiuProd,
        'alerta_conquista' => $atingiuPed || ($maxPed > 0 && $pctPed >= 80),
        'proximo_plano' => $proximoPlano,
    ];
}

function pz_planos_em_breve(): array
{
    return [
        [
            'slug' => 'rede_entregadores',
            'titulo' => 'Rede de Entregadores Parceiros',
            'badge' => 'Em desenvolvimento',
            'descricao' => 'Chame motoboys disponíveis na região nos horários de pico com rastreio ao vivo no painel.',
        ],
        [
            'slug' => 'split_automatico',
            'titulo' => 'Split Automático Pix & Cartão',
            'badge' => 'Em desenvolvimento',
            'descricao' => 'Recebimento direto na sua conta bancária no ato do pedido online com conciliação automática.',
        ],
        [
            'slug' => 'clube_cashback',
            'titulo' => 'Clube de Cashback do Bairro',
            'badge' => 'Em desenvolvimento',
            'descricao' => 'Clientes acumulam saldo direto para recompra nas lojas parceiras da região sem custo de comissão.',
        ],
    ];
}
