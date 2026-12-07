<?php
/**
 * Funil de conversão e métricas semanais (6.9 e 10.7) — AcheIAki.
 * Eventos monitorados:
 *  - visita_vender
 *  - clique_demo
 *  - uso_simulador
 *  - cad_inicio
 *  - cad_etapa_1, cad_etapa_2, cad_etapa_3, cad_etapa_4
 *  - cad_concluido
 *  - primeiro_produto
 *  - primeiro_pedido
 */

function pz_funil_eventos_validos(): array
{
    return [
        'visita_vender',
        'clique_demo',
        'uso_simulador',
        'cad_inicio',
        'cad_etapa_1',
        'cad_etapa_2',
        'cad_etapa_3',
        'cad_etapa_4',
        'cad_concluido',
        'primeiro_produto',
        'primeiro_pedido',
    ];
}

function pz_funil_registrar_evento(string $evento, string $tenantSlug = ''): bool
{
    $ev = strtolower(trim($evento));
    if (!in_array($ev, pz_funil_eventos_validos(), true)) {
        return false;
    }
    $hoje = date('Y-m-d');
    $semana = date('o-\WW');
    $ant = Database::getTenant();
    try {
        Database::setTenant('default');
        Database::mutate('funil_metricas.json', static function (&$dados) use ($ev, $hoje, $semana, $tenantSlug) {
            if (!is_array($dados)) {
                $dados = ['semanas' => [], 'dias' => [], 'totais' => [], 'marcos_lojas' => []];
            }
            if (!isset($dados['semanas']) || !is_array($dados['semanas'])) {
                $dados['semanas'] = [];
            }
            if (!isset($dados['dias']) || !is_array($dados['dias'])) {
                $dados['dias'] = [];
            }
            if (!isset($dados['totais']) || !is_array($dados['totais'])) {
                $dados['totais'] = [];
            }
            if (!isset($dados['marcos_lojas']) || !is_array($dados['marcos_lojas'])) {
                $dados['marcos_lojas'] = [];
            }

            if (in_array($ev, ['primeiro_produto', 'primeiro_pedido'], true) && $tenantSlug !== '' && $tenantSlug !== 'loja-demonstracao-acheiaki') {
                $chaveMarco = $ev . ':' . $tenantSlug;
                if (!empty($dados['marcos_lojas'][$chaveMarco])) {
                    return false;
                }
                $dados['marcos_lojas'][$chaveMarco] = date('c');
            }

            $dados['totais'][$ev] = (int) ($dados['totais'][$ev] ?? 0) + 1;
            if (!isset($dados['semanas'][$semana]) || !is_array($dados['semanas'][$semana])) {
                $dados['semanas'][$semana] = [];
            }
            $dados['semanas'][$semana][$ev] = (int) ($dados['semanas'][$semana][$ev] ?? 0) + 1;

            if (!isset($dados['dias'][$hoje]) || !is_array($dados['dias'][$hoje])) {
                $dados['dias'][$hoje] = [];
            }
            $dados['dias'][$hoje][$ev] = (int) ($dados['dias'][$hoje][$ev] ?? 0) + 1;

            if (count($dados['dias']) > 90) {
                ksort($dados['dias']);
                $dados['dias'] = array_slice($dados['dias'], -90, null, true);
            }
            if (count($dados['semanas']) > 26) {
                ksort($dados['semanas']);
                $dados['semanas'] = array_slice($dados['semanas'], -26, null, true);
            }
            return true;
        });
        return true;
    } catch (Throwable $e) {
        return false;
    } finally {
        Database::setTenant($ant);
    }
}

function pz_funil_resumo_semanal(): array
{
    $ant = Database::getTenant();
    try {
        Database::setTenant('default');
        $dados = Database::read('funil_metricas.json');
    } finally {
        Database::setTenant($ant);
    }
    if (!is_array($dados)) {
        $dados = [];
    }
    $semanaAtual = date('o-\WW');
    $semanaAnterior = date('o-\WW', strtotime('-7 days'));
    $ultimos7 = array_fill_keys(pz_funil_eventos_validos(), 0);
    $dias = is_array($dados['dias'] ?? null) ? $dados['dias'] : [];
    for ($i = 0; $i < 7; $i++) {
        $d = date('Y-m-d', strtotime("-{$i} days"));
        if (!empty($dias[$d]) && is_array($dias[$d])) {
            foreach ($ultimos7 as $ev => $_) {
                $ultimos7[$ev] += (int) ($dias[$d][$ev] ?? 0);
            }
        }
    }
    return [
        'semana_atual' => $semanaAtual,
        'semana_atual_contagens' => $dados['semanas'][$semanaAtual] ?? [],
        'semana_anterior' => $semanaAnterior,
        'semana_anterior_contagens' => $dados['semanas'][$semanaAnterior] ?? [],
        'ultimos_7_dias' => $ultimos7,
        'totais' => $dados['totais'] ?? [],
    ];
}
