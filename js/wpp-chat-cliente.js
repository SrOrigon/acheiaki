/**
 * AcheIAki — Chat / WhatsApp Direto Cliente <-> Empresa dentro do Sistema.
 * Permite falar com a loja sem sair da página (vitrine, rastreio ou marketplace),
 * sincronizado com a API de WhatsApp da plataforma/loja e IA ao vivo.
 */
(function (global) {
    'use strict';

    let estado = {
        tenant: 'default',
        nomeLoja: 'Loja',
        whatsappNumero: '',
        pedidoId: '',
        codigo: '',
        telefone: '',
        nomeCliente: '',
        chatToken: '',
        mensagens: [],
        pollTimer: null,
        sseBound: false
    };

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

    function urlWppCli(acao, tenant) {
        const t = tenant || estado.tenant || 'default';
        return apiBaseUrl('whatsapp_cliente_api.php?acao=' + encodeURIComponent(acao) + '&tenant=' + encodeURIComponent(t));
    }

    function tokenKey(tenant) {
        return 'pz_wpp_chat_token_' + (tenant || 'default');
    }

    function preencherIdentidadeLocal() {
        try {
            const comp = JSON.parse(localStorage.getItem('pz_comprador_info') || 'null');
            if (comp) {
                if (!estado.telefone && comp.telefone) estado.telefone = String(comp.telefone).replace(/\D/g, '');
                if (!estado.nomeCliente && comp.nome) estado.nomeCliente = String(comp.nome);
            }
        } catch (e) {}
        try {
            const rap = JSON.parse(localStorage.getItem('pz_checkout_perfil_rapido') || 'null');
            if (rap) {
                if (!estado.telefone && rap.celular) estado.telefone = String(rap.celular).replace(/\D/g, '');
                if (!estado.nomeCliente && rap.nome) estado.nomeCliente = String(rap.nome);
            }
        } catch (e) {}
        if (!estado.telefone && global.PedidoZapCelulas && typeof global.PedidoZapCelulas.obterTelefonePreferido === 'function') {
            estado.telefone = global.PedidoZapCelulas.obterTelefonePreferido() || '';
        }
        try {
            estado.chatToken = localStorage.getItem(tokenKey(estado.tenant)) || '';
        } catch (e) {}
    }

    function garantirModal() {
        let modal = document.getElementById('aki-wpp-cliente-modal');
        if (modal) return modal;

        modal = document.createElement('div');
        modal.id = 'aki-wpp-cliente-modal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,0.58);display:none;align-items:flex-end;justify-content:center;padding:12px;';
        modal.innerHTML = ''
            + '<div style="background:#fff;border-radius:20px;max-width:440px;width:100%;max-height:86vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 48px rgba(0,0,0,0.3);margin:auto;">'
            + '  <div style="background:linear-gradient(135deg,#065f46 0%,#15803d 100%);color:#fff;padding:13px 16px;display:flex;justify-content:space-between;align-items:center;gap:8px;">'
            + '    <div style="min-width:0;">'
            + '      <strong id="awc-titulo" style="display:block;font-size:1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><i class="fa-brands fa-whatsapp"></i> Atendimento direto</strong>'
            + '      <small id="awc-sub" style="opacity:0.88;font-size:0.78rem;display:block;">Conversa direta com a empresa dentro do sistema</small>'
            + '    </div>'
            + '    <div style="display:flex;align-items:center;gap:6px;">'
            + '      <a id="awc-wa-ext" href="#" target="_blank" rel="noopener" hidden style="background:rgba(255,255,255,0.16);color:#fff;text-decoration:none;padding:5px 9px;border-radius:999px;font-size:0.74rem;font-weight:700;"><i class="fa-brands fa-whatsapp"></i> App</a>'
            + '      <button type="button" id="awc-fechar" aria-label="Fechar" style="background:rgba(255,255,255,0.2);border:none;color:#fff;width:32px;height:32px;border-radius:999px;font-size:1.2rem;cursor:pointer;">&times;</button>'
            + '    </div>'
            + '  </div>'
            + '  <div id="awc-ident-box" hidden style="padding:12px 14px;background:#f0fdf4;border-bottom:1px solid #bbf7d0;display:grid;gap:8px;">'
            + '    <small style="color:#14532d;font-weight:700;">Informe seu nome e WhatsApp para a loja responder você:</small>'
            + '    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">'
            + '      <input type="text" id="awc-nome" placeholder="Seu nome" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.86rem;">'
            + '      <input type="tel" id="awc-tel" placeholder="(DDD) 99999-9999" inputmode="tel" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:0.86rem;">'
            + '    </div>'
            + '  </div>'
            + '  <div id="awc-msgs" style="flex:1;min-height:220px;max-height:340px;overflow-y:auto;background:#efeae2;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:0.88rem;"></div>'
            + '  <div id="awc-atalhos" style="padding:7px 10px 2px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;gap:6px;flex-wrap:wrap;">'
            + '    <button type="button" data-awc-q="Oi! Quais são as ofertas de hoje?" style="border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 9px;font-size:0.74rem;font-weight:600;cursor:pointer;">🏷️ Ofertas</button>'
            + '    <button type="button" data-awc-q="Qual o tempo estimado de entrega?" style="border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 9px;font-size:0.74rem;font-weight:600;cursor:pointer;">🛵 Entrega</button>'
            + '    <button type="button" data-awc-q="Como está o andamento do meu pedido?" style="border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 9px;font-size:0.74rem;font-weight:600;cursor:pointer;">📦 Meu pedido</button>'
            + '  </div>'
            + '  <form id="awc-form" style="padding:10px;background:#f8fafc;display:flex;gap:8px;align-items:center;">'
            + '    <input type="text" id="awc-input" placeholder="Escreva sua mensagem para a loja..." autocomplete="off" style="flex:1;padding:10px 12px;border:1px solid #cbd5e1;border-radius:12px;font-size:0.9rem;" required>'
            + '    <button type="submit" id="awc-enviar" style="background:#15803d;color:#fff;border:none;border-radius:12px;padding:10px 15px;font-weight:800;cursor:pointer;"><i class="fa-solid fa-paper-plane"></i></button>'
            + '  </form>'
            + '</div>';
        document.body.appendChild(modal);

        modal.addEventListener('click', (ev) => { if (ev.target === modal) fechar(); });
        document.getElementById('awc-fechar').addEventListener('click', fechar);
        modal.querySelectorAll('[data-awc-q]').forEach((b) => {
            b.addEventListener('click', () => {
                const inp = document.getElementById('awc-input');
                if (inp) {
                    inp.value = b.getAttribute('data-awc-q') || '';
                    document.getElementById('awc-form').dispatchEvent(new Event('submit', { cancelable: true }));
                }
            });
        });

        document.getElementById('awc-form').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            await enviarMensagem();
        });

        if (!estado.sseBound && global.AcheIAkiRealtime && typeof global.AcheIAkiRealtime.escutar === 'function') {
            estado.sseBound = true;
            global.AcheIAkiRealtime.escutar((ev) => {
                if (ev && ev.event === 'wpp_mensagem') {
                    const m = document.getElementById('aki-wpp-cliente-modal');
                    if (m && m.style.display === 'flex') carregarMensagens();
                }
            });
        }

        return modal;
    }

    function pintarMensagens() {
        const box = document.getElementById('awc-msgs');
        if (!box) return;
        if (!estado.mensagens || !estado.mensagens.length) {
            box.innerHTML = '<div style="align-self:flex-start;max-width:88%;background:#ffffff;padding:8px 11px;border-radius:10px;box-shadow:0 1px 1px rgba(0,0,0,0.08);">'
                + '<div style="font-size:0.72rem;font-weight:700;color:#15803d;margin-bottom:2px;">🤖 ' + esc(estado.nomeLoja) + '</div>'
                + '<div style="color:#1e293b;line-height:1.4;">Olá! Mande sua dúvida ou recado por aqui mesmo. A loja e nossa IA respondem direto nesta tela!</div>'
                + '</div>';
            return;
        }
        box.innerHTML = estado.mensagens.map((m) => {
            const entrada = m.direcao === 'entrada';
            const align = entrada ? 'flex-end' : 'flex-start';
            const bg = entrada ? '#dcf8c6' : '#ffffff';
            const autor = entrada ? 'Você' : (m.autor === 'ia' ? '🤖 IA da Loja' : (m.autor === 'sistema' ? '📦 Pedido' : '🏪 ' + estado.nomeLoja));
            const hora = (m.criado_em || '').slice(11, 16);
            return '<div style="align-self:' + align + ';max-width:88%;background:' + bg + ';padding:8px 11px;border-radius:10px;box-shadow:0 1px 1px rgba(0,0,0,0.08);">'
                + '<div style="font-size:0.7rem;font-weight:700;color:#475569;margin-bottom:2px;">' + esc(autor) + (hora ? ' · ' + esc(hora) : '') + '</div>'
                + '<div style="white-space:pre-wrap;line-height:1.38;color:#111827;">' + esc(m.texto) + '</div>'
                + '</div>';
        }).join('');
        box.scrollTop = box.scrollHeight;
    }

    async function carregarMensagens() {
        const compTok = localStorage.getItem('pz_comprador_token') || '';
        if (!estado.chatToken && !(estado.pedidoId && estado.codigo) && !compTok) return;
        try {
            const r = await fetch(urlWppCli('listar_mensagens'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tenant: estado.tenant,
                    pedido_id: estado.pedidoId,
                    codigo: estado.codigo,
                    chat_token: estado.chatToken,
                    comprador_token: compTok
                })
            });
            const d = await r.json();
            if (d && d.success && d.autenticado) {
                if (d.chat_token) {
                    estado.chatToken = d.chat_token;
                    try { localStorage.setItem(tokenKey(estado.tenant), d.chat_token); } catch (e) {}
                }
                if (d.telefone) estado.telefone = d.telefone;
                if (d.nome) estado.nomeCliente = d.nome;
                estado.mensagens = Array.isArray(d.mensagens) ? d.mensagens : [];
                const ident = document.getElementById('awc-ident-box');
                if (ident && estado.telefone) ident.hidden = true;
                pintarMensagens();
            }
        } catch (e) { /* offline */ }
    }

    async function enviarMensagem() {
        const inp = document.getElementById('awc-input');
        const btn = document.getElementById('awc-enviar');
        const identNome = document.getElementById('awc-nome');
        const identTel = document.getElementById('awc-tel');
        const txt = (inp && inp.value || '').trim();
        if (!txt) return;

        if (identNome && identNome.value.trim()) estado.nomeCliente = identNome.value.trim();
        if (identTel && identTel.value.replace(/\D/g, '').length >= 10) {
            estado.telefone = identTel.value.replace(/\D/g, '');
        }

        if ((!estado.telefone || estado.telefone.replace(/\D/g, '').length < 10) && !(estado.pedidoId && estado.codigo)) {
            const ident = document.getElementById('awc-ident-box');
            if (ident) ident.hidden = false;
            if (identTel) identTel.focus();
            return;
        }

        btn.disabled = true;
        inp.disabled = true;
        try {
            const r = await fetch(urlWppCli('enviar_mensagem'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tenant: estado.tenant,
                    telefone: estado.telefone,
                    nome: estado.nomeCliente,
                    pedido_id: estado.pedidoId,
                    codigo: estado.codigo,
                    chat_token: estado.chatToken,
                    comprador_token: localStorage.getItem('pz_comprador_token') || '',
                    mensagem: txt
                })
            });
            const d = await r.json();
            if (d && d.success) {
                inp.value = '';
                if (d.chat_token) {
                    estado.chatToken = d.chat_token;
                    try { localStorage.setItem(tokenKey(estado.tenant), d.chat_token); } catch (e) {}
                }
                const ident = document.getElementById('awc-ident-box');
                if (ident) ident.hidden = true;
                if (Array.isArray(d.mensagens) && d.mensagens.length) {
                    estado.mensagens = d.mensagens;
                } else {
                    estado.mensagens.push({ direcao: 'entrada', autor: 'cliente', texto: txt, criado_em: new Date().toISOString() });
                }
                pintarMensagens();
            } else {
                alert((d && d.message) || 'Não foi possível enviar sua mensagem agora.');
            }
        } catch (e) {
            alert('Sem conexão no momento. Tente novamente em instantes.');
        } finally {
            btn.disabled = false;
            inp.disabled = false;
            inp.focus();
        }
    }

    function fechar() {
        const modal = document.getElementById('aki-wpp-cliente-modal');
        if (modal) modal.style.display = 'none';
        clearInterval(estado.pollTimer);
    }

    async function abrir(opts) {
        const cfg = opts || {};
        estado.tenant = cfg.tenant || (global.TENANT && global.TENANT.slug) || 'default';
        estado.nomeLoja = cfg.nomeLoja || (global.APP_CONFIG && global.APP_CONFIG.NOME_LOJA) || 'Loja';
        estado.whatsappNumero = String(cfg.whatsappNumero || (global.APP_CONFIG && global.APP_CONFIG.WHATSAPP_NUMBER) || '').replace(/\D/g, '');
        estado.pedidoId = cfg.pedidoId ? String(cfg.pedidoId) : '';
        estado.codigo = cfg.codigo ? String(cfg.codigo) : '';
        estado.telefone = cfg.telefone ? String(cfg.telefone).replace(/\D/g, '') : '';
        estado.nomeCliente = cfg.nomeCliente || '';
        estado.mensagens = [];

        preencherIdentidadeLocal();
        const modal = garantirModal();
        document.getElementById('awc-titulo').innerHTML = '<i class="fa-brands fa-whatsapp"></i> ' + esc(estado.nomeLoja);

        const waExt = document.getElementById('awc-wa-ext');
        if (waExt) {
            if (estado.whatsappNumero.length >= 10) {
                const numWa = estado.whatsappNumero.startsWith('55') ? estado.whatsappNumero : ('55' + estado.whatsappNumero);
                waExt.href = 'https://wa.me/' + numWa;
                waExt.hidden = false;
            } else {
                waExt.hidden = true;
            }
        }

        const ident = document.getElementById('awc-ident-box');
        if (ident) {
            ident.hidden = (estado.telefone.length >= 10) || (estado.pedidoId !== '' && estado.codigo !== '');
            if (document.getElementById('awc-nome') && estado.nomeCliente) document.getElementById('awc-nome').value = estado.nomeCliente;
            if (document.getElementById('awc-tel') && estado.telefone) document.getElementById('awc-tel').value = estado.telefone;
        }

        if (cfg.mensagemInicial && document.getElementById('awc-input')) {
            document.getElementById('awc-input').value = cfg.mensagemInicial;
        }

        pintarMensagens();
        modal.style.display = 'flex';

        try {
            const infoRes = await fetch(urlWppCli('info', estado.tenant));
            const info = await infoRes.json();
            if (info && info.success) {
                if (info.nome_loja) {
                    estado.nomeLoja = info.nome_loja;
                    document.getElementById('awc-titulo').innerHTML = '<i class="fa-brands fa-whatsapp"></i> ' + esc(info.nome_loja);
                }
                const sub = document.getElementById('awc-sub');
                if (sub) {
                    sub.textContent = info.conectado
                        ? 'WhatsApp ao vivo conectado · resposta aqui e no Zap'
                        : (info.ia_ativa ? 'Atendimento direto com IA e equipe da loja' : 'Contato direto com a loja dentro do sistema');
                }
                if (info.whatsapp_numero && waExt && waExt.hidden) {
                    waExt.href = 'https://wa.me/' + info.whatsapp_numero;
                    waExt.hidden = false;
                }
            }
        } catch (e) {}

        await carregarMensagens();
        clearInterval(estado.pollTimer);
        estado.pollTimer = setInterval(carregarMensagens, 7000);
    }

    function ligarLinksVitrine() {
        const pagina = (document.body && document.body.dataset && document.body.dataset.pagina) || '';
        if (['admin', 'painel', 'cozinha', 'motoboy', 'superadmin', 'atendimento'].indexOf(pagina) !== -1) return;
        document.querySelectorAll('[data-rede="whatsapp"]').forEach((el) => {
            el.style.display = '';
            if (el.dataset.awcBound) return;
            el.dataset.awcBound = '1';
            el.addEventListener('click', (ev) => {
                ev.preventDefault();
                abrir({});
            });
        });

        const paginasVitrine = ['home', 'categoria', 'acai', 'bebidas', 'combos', 'hamburgueres', 'porcoes'];
        if (paginasVitrine.indexOf(pagina) !== -1 && !document.getElementById('aki-wpp-cliente-fab') && document.body) {
            const fab = document.createElement('button');
            fab.id = 'aki-wpp-cliente-fab';
            fab.type = 'button';
            fab.title = 'Falar com a loja';
            fab.setAttribute('aria-label', 'Falar com a loja no WhatsApp');
            const isNarrow = window.innerWidth <= 520;
            fab.style.cssText = isNarrow
                ? 'position:fixed;left:12px;right:auto;bottom:calc(86px + env(safe-area-inset-bottom));z-index:990;width:44px;height:44px;padding:0;border:1px solid rgba(255,255,255,0.22);border-radius:999px;background:#15803d;color:#fff;font-size:1.25rem;cursor:pointer;box-shadow:0 8px 20px rgba(21,128,61,0.45);display:inline-flex;align-items:center;justify-content:center;'
                : 'position:fixed;right:16px;left:auto;bottom:calc(86px + env(safe-area-inset-bottom));z-index:990;min-height:44px;padding:9px 15px;border:1px solid rgba(255,255,255,0.22);border-radius:999px;background:#15803d;color:#fff;font-size:0.88rem;font-weight:700;cursor:pointer;box-shadow:0 8px 22px -6px rgba(21,128,61,0.45);display:inline-flex;align-items:center;gap:7px;white-space:nowrap;';
            fab.innerHTML = isNarrow
                ? '<i class="fa-brands fa-whatsapp"></i>'
                : '<i class="fa-brands fa-whatsapp" style="font-size:1.08rem;"></i> <span>Falar com a loja</span>';
            fab.addEventListener('click', () => abrir({}));
            document.body.appendChild(fab);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', ligarLinksVitrine);
    } else {
        ligarLinksVitrine();
    }
    document.addEventListener('pedidozap-store', ligarLinksVitrine);

    global.AcheIAkiWppCliente = { abrir, fechar };
})(typeof window !== 'undefined' ? window : globalThis);
