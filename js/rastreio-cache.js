/**
 * AcheIAki — Barra Persistente de Rastreio do Pedido.
 * Garante que o cliente nunca perca o rastreio ao reiniciar/fechar o navegador
 * enquanto o pedido não for entregue.
 */
(function (global) {
    'use strict';

    const PAGINAS_EXCLUIDAS = ['rastreio', 'admin', 'painel', 'cozinha', 'motoboy', 'superadmin', 'atendimento', 'cadastro'];
    const STATUS_LABELS = {
        novo: 'Pedido recebido pela loja',
        preparo: 'Em preparo na loja',
        preparando: 'Em preparo na loja',
        cozinha: 'Em preparo na loja',
        'em-rota': 'Saiu para entrega!',
        em_entrega: 'Saiu para entrega!',
        entrega: 'Saiu para entrega!',
        saiu: 'Saiu para entrega!',
        pronto: 'Pronto / Saindo para entrega',
        concluido: 'Pedido entregue!',
        entregue: 'Pedido entregue!',
        finalizado: 'Pedido entregue!',
        cancelado: 'Pedido cancelado',
        arquivado: 'Pedido encerrado'
    };

    let pollTimer = null;
    let pedidoEntregueRecente = null;

    function paginaAtual() {
        const b = document.body;
        if (b && b.dataset && b.dataset.pagina) return String(b.dataset.pagina).toLowerCase();
        const f = (global.location.pathname.split('/').pop() || 'index.html').replace('.html', '').toLowerCase();
        return f || 'home';
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    function apiBaseUrl(path) {
        if (global.location.pathname.indexOf('/loja/') !== -1) {
            return '../../' + String(path).replace(/^\/+/, '');
        }
        return '/' + String(path).replace(/^\/+/, '');
    }

    function montarUrlRastreio(item) {
        const id = encodeURIComponent(String(item.id || ''));
        const c = item.codigo ? '&c=' + encodeURIComponent(String(item.codigo)) : '';
        const t = (item.tenant && item.tenant !== 'default') ? '&tenant=' + encodeURIComponent(String(item.tenant)) : '';
        return apiBaseUrl('rastreio.html?id=' + id + c + t);
    }

    function renderizarBarra(ativo, entregueAgora) {
        if (typeof document === 'undefined' || !document.body) return;
        if (PAGINAS_EXCLUIDAS.indexOf(paginaAtual()) !== -1) return;
        // Marketplace já tem #mkt-banner-pedido-ativo dedicado
        if (paginaAtual() === 'marketplace' && document.getElementById('mkt-banner-pedido-ativo')) return;

        let bar = document.getElementById('pz-rastreio-persistente-bar');
        const alvo = entregueAgora || ativo;
        if (!alvo || !alvo.id) {
            if (bar) bar.remove();
            return;
        }

        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'pz-rastreio-persistente-bar';
            bar.setAttribute('role', 'region');
            bar.setAttribute('aria-label', 'Rastreio do pedido em andamento');
            bar.style.cssText = 'position:sticky;top:0;z-index:9990;background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);color:#fff;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;box-shadow:0 6px 18px rgba(15,23,42,0.22);border-bottom:2px solid #ea580c;font-family:inherit;';
            document.body.prepend(bar);
        }

        const st = String(alvo.status || 'novo').toLowerCase();
        const rotulo = STATUS_LABELS[st] || 'Acompanhando pedido';
        const url = montarUrlRastreio(alvo);
        const dotColor = entregueAgora ? '#22c55e' : (st === 'em-rota' ? '#f59e0b' : '#22c55e');
        const nomeLoja = alvo.loja_nome && alvo.loja_nome !== 'default' ? (' · ' + alvo.loja_nome) : '';

        bar.innerHTML = ''
            + '<div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">'
            + '  <span style="width:10px;height:10px;border-radius:50%;background:' + dotColor + ';box-shadow:0 0 0 4px rgba(34,197,94,0.25);flex-shrink:0;"></span>'
            + '  <div style="min-width:0;">'
            + '    <strong style="display:block;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Pedido #' + esc(alvo.id) + esc(nomeLoja) + '</strong>'
            + '    <span style="font-size:0.78rem;color:#fed7aa;font-weight:600;">' + esc(rotulo) + '</span>'
            + '  </div>'
            + '</div>'
            + '<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">'
            + '  <a href="' + esc(url) + '" style="background:#ea580c;color:#fff;text-decoration:none;padding:8px 13px;border-radius:10px;font-weight:800;font-size:0.82rem;display:inline-flex;align-items:center;gap:6px;"><i class="fa-solid fa-route"></i> ' + (entregueAgora ? 'Ver / Avaliar' : 'Rastrear ao vivo') + '</a>'
            + (entregueAgora ? '<button type="button" id="pz-rastreio-bar-fechar" aria-label="Fechar" style="background:rgba(255,255,255,0.14);border:none;color:#fff;width:30px;height:30px;border-radius:999px;cursor:pointer;font-size:1rem;">&times;</button>' : '')
            + '</div>';

        const btnFechar = document.getElementById('pz-rastreio-bar-fechar');
        if (btnFechar) {
            btnFechar.addEventListener('click', () => {
                pedidoEntregueRecente = null;
                bar.remove();
            });
        }
    }

    async function sincronizarUmPedido(item) {
        if (!item || !item.id) return null;
        const tenant = item.tenant || 'default';
        const q = 'get_order_status.php?id=' + encodeURIComponent(String(item.id))
            + (item.codigo ? '&c=' + encodeURIComponent(String(item.codigo)) : '')
            + '&tenant=' + encodeURIComponent(String(tenant));
        try {
            const r = await fetch(apiBaseUrl(q), { cache: 'no-store' });
            if (r.status === 404) {
                if (global.PedidoZapOfflineCache) {
                    await global.PedidoZapOfflineCache.atualizarStatusRastreio(item.id, tenant, 'arquivado');
                }
                if (global.PedidoZapCelulas && typeof global.PedidoZapCelulas.removerPedidoLocal === 'function') {
                    global.PedidoZapCelulas.removerPedidoLocal(item.id, tenant);
                }
                return null;
            }
            const d = await r.json();
            if (d && d.success && d.order) {
                const novoSt = String(d.order.status || item.status || 'novo').toLowerCase();
                if (global.PedidoZapOfflineCache) {
                    await global.PedidoZapOfflineCache.salvarRastreio({
                        id: item.id,
                        codigo: d.order.codigo || item.codigo || '',
                        tenant: tenant,
                        loja_nome: item.loja_nome || '',
                        status: novoSt,
                        total: d.order.total != null ? Number(d.order.total) : item.total,
                        order_snapshot: d.order
                    });
                }
                if (global.PedidoZapCelulas && typeof global.PedidoZapCelulas.atualizarStatusPedidoLocal === 'function') {
                    global.PedidoZapCelulas.atualizarStatusPedidoLocal(item.id, tenant, novoSt);
                }
                return Object.assign({}, item, { status: novoSt, order_snapshot: d.order });
            }
        } catch (e) { /* offline: mantém cache */ }
        return item;
    }

    async function atualizarRastreiosPersistentes(buscarRede) {
        if (!global.PedidoZapOfflineCache || typeof global.PedidoZapOfflineCache.lerRastreiosAtivos !== 'function') return;
        const ativos = await global.PedidoZapOfflineCache.lerRastreiosAtivos();
        if (!ativos.length) {
            renderizarBarra(null, pedidoEntregueRecente);
            return;
        }
        renderizarBarra(ativos[0], null);

        if (buscarRede && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
            const atualizado = await sincronizarUmPedido(ativos[0]);
            if (atualizado) {
                const ehFim = global.PedidoZapOfflineCache.ehStatusFinal(atualizado.status);
                if (ehFim) {
                    if (atualizado.status === 'concluido' || atualizado.status === 'entregue') {
                        pedidoEntregueRecente = atualizado;
                        renderizarBarra(null, pedidoEntregueRecente);
                    } else {
                        renderizarBarra(null, null);
                    }
                    return;
                }
                renderizarBarra(atualizado, null);
            }
        }
    }

    function iniciar() {
        atualizarRastreiosPersistentes(true);
        if (global.PedidoZapCelulas && typeof global.PedidoZapCelulas.escutar === 'function') {
            global.PedidoZapCelulas.escutar((ev) => {
                if (!ev || !ev.tipo) return;
                if (ev.tipo === 'pedido_criado' || ev.tipo === 'pedido_status') {
                    atualizarRastreiosPersistentes(true);
                }
            });
        }
        clearInterval(pollTimer);
        pollTimer = setInterval(() => {
            if (!document.hidden) atualizarRastreiosPersistentes(true);
        }, 15000);
        global.addEventListener('online', () => atualizarRastreiosPersistentes(true));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }

    global.AcheIAkiRastreioCache = {
        atualizar: atualizarRastreiosPersistentes
    };
})(typeof window !== 'undefined' ? window : globalThis);
