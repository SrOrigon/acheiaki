/**
 * Kit Dia 1 para o Lojista: Link Direto, WhatsApp, Bio/Google Maps e Panfleto de Sacola/Balcão.
 * 100% local e pronto para o comerciante converter seus clientes atuais sem comissão.
 */
(function () {
    'use strict';

    function obterSlug() {
        if (window.PedidoZapTenant && typeof window.PedidoZapTenant.getSlug === 'function') {
            return window.PedidoZapTenant.getSlug() || 'default';
        }
        const params = new URLSearchParams(window.location.search);
        return params.get('tenant') || sessionStorage.getItem('pedidozap_tenant_slug') || 'default';
    }

    function obterNomeLoja() {
        const inp = document.getElementById('input-nome-loja');
        if (inp && inp.value && inp.value.trim()) return inp.value.trim();
        if (window.NOME_LOJA) return String(window.NOME_LOJA).trim();
        if (window.CONFIG && window.CONFIG.nomeLoja) return String(window.CONFIG.nomeLoja).trim();
        return 'Nossa Loja';
    }

    function obterUrlLoja() {
        const slug = obterSlug();
        const origin = window.location.origin;
        if (!slug || slug === 'default') {
            return origin + '/index.html';
        }
        return origin + '/loja/' + encodeURIComponent(slug) + '/';
    }

    function escaparHtml(str) {
        return String(str || '').replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function mostrarAviso(texto) {
        const box = document.getElementById('aki-div-feedback');
        if (!box) return;
        box.textContent = texto;
        box.hidden = false;
        clearTimeout(box._t);
        box._t = setTimeout(function () { box.hidden = true; }, 4500);
    }

    function copiarTexto(texto, msgSucesso) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(texto).then(function () {
                mostrarAviso(msgSucesso);
            }).catch(function () {
                copiarFallback(texto, msgSucesso);
            });
            return;
        }
        copiarFallback(texto, msgSucesso);
    }

    function copiarFallback(texto, msgSucesso) {
        const ta = document.createElement('textarea');
        ta.value = texto;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); mostrarAviso(msgSucesso); } catch (e) { mostrarAviso('Copie manualmente: ' + texto); }
        document.body.removeChild(ta);
    }

    function abrirPanfletoImprimir() {
        const nome = obterNomeLoja();
        const url = obterUrlLoja();
        const w = window.open('', '_blank', 'width=760,height=900');
        if (!w) {
            mostrarAviso('Permita pop-ups para visualizar e imprimir o panfleto.');
            return;
        }
        const docHtml = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">'
            + '<title>Panfleto ' + escaparHtml(nome) + ' — AcheIAki</title>'
            + '<style>'
            + 'body{font-family:Inter,system-ui,sans-serif;margin:0;padding:24px;background:#faf7f2;color:#0F172A;}'
            + '.sheet{max-width:520px;margin:0 auto;background:#fff;border:2px dashed #4F46E5;border-radius:20px;padding:30px 26px;text-align:center;}'
            + '.badge{display:inline-block;background:#4F46E5;color:#fff;padding:6px 14px;border-radius:999px;font-size:13px;font-weight:700;letter-spacing:.03em;}'
            + '.badge span{color:#fde68a;}'
            + 'h1{margin:16px 0 8px;font-size:28px;line-height:1.18;color:#0F172A;}'
            + 'p.sub{margin:0 0 18px;font-size:16px;color:#4b3f39;line-height:1.5;}'
            + '.coupon{background:#ecfdf5;border:2px solid #15803d;border-radius:14px;padding:14px;margin:18px 0;}'
            + '.coupon small{display:block;font-size:13px;font-weight:700;color:#166534;text-transform:uppercase;}'
            + '.coupon strong{display:block;font-size:26px;color:#15803d;margin-top:4px;letter-spacing:.04em;}'
            + '.linkbox{background:#EEF2FF;border:1px solid #C7D2FE;border-radius:12px;padding:14px;margin:16px 0;word-break:break-all;}'
            + '.linkbox small{display:block;font-size:12px;color:#9a3412;margin-bottom:4px;font-weight:700;}'
            + '.linkbox code{font-size:15px;font-weight:800;color:#0F172A;}'
            + '.steps{text-align:left;background:#faf7f2;border-radius:12px;padding:14px 18px;font-size:14px;line-height:1.55;color:#4b3f39;}'
            + '.print-actions{text-align:center;margin-bottom:16px;}'
            + '.btn-print{background:#4F46E5;color:#fff;border:0;padding:12px 22px;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer;}'
            + '@media print{body{background:#fff;padding:0;}.print-actions{display:none;}.sheet{border:2px dashed #000;box-shadow:none;}}'
            + '</style></head><body>'
            + '<div class="print-actions"><button class="btn-print" onclick="window.print()">Imprimir / Salvar PDF (colocar na sacola ou balcão)</button></div>'
            + '<div class="sheet">'
            + '<div class="badge">Ache<span>IA</span>ki • Pedido Direto Taxa Zero</div>'
            + '<h1>' + escaparHtml(nome) + '</h1>'
            + '<p class="sub"><strong>Pagou mais caro nesse pedido?</strong> Na próxima vez, peça direto pelo nosso site próprio — preço real de balcão e sem taxa de aplicativo!</p>'
            + '<div style="margin:14px auto;display:inline-block;padding:12px;background:#fff;border:2px solid #0F172A;border-radius:14px;">'
            + '<img src="https://api.qrserver.com/v1/create-qr-code/?size=168x168&color=231915&data=' + encodeURIComponent(url) + '" alt="QR Code ' + escaparHtml(nome) + '" style="width:168px;height:168px;display:block;" onerror="this.style.display=\'none\'">'
            + '<div style="font-size:11px;font-weight:800;color:#4F46E5;margin-top:6px;">APONTE A CÂMERA PARA PEDIR</div>'
            + '</div>'
            + '<div class="coupon"><small>Vantagem exclusiva de pedido direto</small><strong>PEÇA PELO LINK DIRETO</strong><div style="font-size:13px;color:#065f46;margin-top:4px;">Use seu cupom DIRETO10 (se ativo na loja) e economize já no próximo pedido</div></div>'
            + '<div class="linkbox"><small>ACESSE NO CELULAR:</small><code>' + escaparHtml(url) + '</code></div>'
            + '<div class="steps"><strong>Como pedir em 1 minuto:</strong><br>1. Digite ou salve o endereço acima no navegador do celular.<br>2. Escolha seu pedido e finalize com 1 toque.<br>3. Acompanhe tudo em tempo real sem baixar nada!</div>'
            + '</div></body></html>';
        w.document.open();
        w.document.write(docHtml);
        w.document.close();
    }

    function iniciarKitDivulgacao() {
        const urlEl = document.getElementById('aki-div-url');
        if (!urlEl) return;

        function atualizarCampoUrl() {
            urlEl.value = obterUrlLoja();
        }
        atualizarCampoUrl();
        setTimeout(atualizarCampoUrl, 1200);

        const btnCopiar = document.getElementById('aki-div-btn-copiar');
        if (btnCopiar) {
            btnCopiar.addEventListener('click', function () {
                const u = obterUrlLoja();
                urlEl.value = u;
                copiarTexto(u, 'Link da loja copiado! Cole no WhatsApp, Instagram ou Google Meu Negócio.');
            });
        }

        const btnZap = document.getElementById('aki-div-btn-zap');
        if (btnZap) {
            btnZap.addEventListener('click', function () {
                const nome = obterNomeLoja();
                const u = obterUrlLoja();
                const msg = 'Oi! Agora a loja ' + nome + ' está no AcheIAki com preço direto e entrega rápida — sem taxa de app! Faça seu pedido por aqui: ' + u;
                copiarTexto(msg, 'Texto pronto copiado e abrindo WhatsApp para enviar na sua lista/status.');
                window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
            });
        }

        const btnBio = document.getElementById('aki-div-btn-bio');
        if (btnBio) {
            btnBio.addEventListener('click', function () {
                const u = obterUrlLoja();
                const texto = 'Peça direto sem taxa de app:\n' + u;
                copiarTexto(texto, 'Texto da Bio do Instagram / Link da Loja (Google Maps) copiado!');
            });
            if (btnBio.parentElement && !document.getElementById('aki-div-btn-autozap')) {
                const btnAutoZap = document.createElement('button');
                btnAutoZap.type = 'button';
                btnAutoZap.id = 'aki-div-btn-autozap';
                btnAutoZap.className = btnBio.className || 'aki-bento-btn';
                btnAutoZap.style.cssText = 'background:#0d9488;color:#fff;border:none;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;';
                btnAutoZap.innerHTML = '<i class="fa-solid fa-robot"></i> Auto-resposta WhatsApp Business';
                btnAutoZap.addEventListener('click', function () {
                    const nome = obterNomeLoja();
                    const u = obterUrlLoja();
                    const autoMsg = 'Olá! Seja bem-vindo(a) à ' + nome + '.\nPara ver nosso catálogo e pedir rapidinho (com preço direto da loja e entrega calculada na hora), toque aqui:\n👉 ' + u;
                    copiarTexto(autoMsg, 'Mensagem automática para WhatsApp Business copiada! Cole em Configurações -> Saudação do WhatsApp.');
                });
                btnBio.parentElement.appendChild(btnAutoZap);
            }
        }

        const btnPanfleto = document.getElementById('aki-div-btn-panfleto');
        if (btnPanfleto) {
            btnPanfleto.addEventListener('click', abrirPanfletoImprimir);
        }

        const btnCupom = document.getElementById('aki-div-btn-cupom');
        if (btnCupom) {
            btnCupom.addEventListener('click', function () {
                if (window.PedidoZapModoAdmin && typeof window.PedidoZapModoAdmin.get === 'function' && window.PedidoZapModoAdmin.get() === 'basico') {
                    window.PedidoZapModoAdmin.set('avancado');
                }
                const abaClientes = document.querySelector('#admin-tabs [data-tab="clientes"]');
                if (abaClientes) {
                    abaClientes.click();
                }
                let tentativas = 0;
                const timer = setInterval(function () {
                    tentativas++;
                    const inp = document.getElementById('fg-cup-cod');
                    if (inp) {
                        clearInterval(timer);
                        if (!inp.value) inp.value = 'DIRETO10';
                        inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        inp.focus();
                    } else if (tentativas >= 15) {
                        clearInterval(timer);
                    }
                }, 150);
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciarKitDivulgacao);
    } else {
        iniciarKitDivulgacao();
    }
})();

/* =========================================================
   ONBOARDING 3 PASSOS + QR CODE PNG + 3 MODELOS DE DIVULGAÇÃO
   ========================================================= */
(function () {
    'use strict';

    function slugAtual() {
        if (window.PedidoZapTenant && typeof window.PedidoZapTenant.getSlug === 'function') {
            return window.PedidoZapTenant.getSlug() || 'default';
        }
        return sessionStorage.getItem('pedidozap_tenant_slug') || 'default';
    }

    function urlAtual() {
        const slug = slugAtual();
        return (!slug || slug === 'default')
            ? (window.location.origin + '/index.html')
            : (window.location.origin + '/loja/' + encodeURIComponent(slug) + '/');
    }

    function nomeAtual() {
        const inp = document.getElementById('input-nome-loja');
        return (inp && inp.value && inp.value.trim()) || window.NOME_LOJA || 'Nossa Loja';
    }

    function gerarMensagensProntas() {
        const nome = nomeAtual();
        const url = urlAtual();
        return {
            transmissao: 'Oi! Agora você pode pedir direto na ' + nome + ' pelo nosso link próprio, sem taxas de aplicativo: ' + url,
            bio: 'Peça direto sem taxa de app 👇 ' + url,
            semtaxa: 'Na ' + nome + ' você paga o preço normal de balcão, sem taxa extra de aplicativo! Peça aqui: ' + url,
        };
    }

    function atualizarOnboarding3Passos() {
        const slug = slugAtual();
        const box = document.getElementById('aki-express-checklist');
        if (!box) return;

        const wppVal = (document.getElementById('input-whatsapp') && document.getElementById('input-whatsapp').value.replace(/\D/g, '')) || '';
        const logoVal = (document.getElementById('input-logo-url') && document.getElementById('input-logo-url').value.trim()) || window.LOGO_LOJA || '';
        const p1 = wppVal.length >= 10 && logoVal.length > 0;

        const cardapio = (window.APP_CONFIG && window.APP_CONFIG.CARDAPIO) || window.CARDAPIO || {};
        let totalProds = 0;
        Object.keys(cardapio).forEach(function (k) {
            if (Array.isArray(cardapio[k])) totalProds += cardapio[k].length;
        });
        const p2 = totalProds >= 3;
        const p3 = localStorage.getItem('aki_onb_link_copiado_' + slug) === '1';

        const feitos = (p1 ? 1 : 0) + (p2 ? 1 : 0) + (p3 ? 1 : 0);
        const pct = Math.round((feitos / 3) * 100);
        const bar = document.getElementById('aki-onb-progresso-bar');
        const txt = document.getElementById('aki-onb-progresso-txt');
        const prodCnt = document.getElementById('aki-onb-prod-cnt');
        if (bar) bar.style.width = pct + '%';
        if (txt) txt.textContent = feitos + ' de 3 concluídos';
        if (prodCnt) prodCnt.textContent = totalProds + ' produto(s) cadastrado(s) (mínimo 3).';

        [[1, p1], [2, p2], [3, p3]].forEach(function (par) {
            const card = document.getElementById('aki-onb-step-' + par[0]);
            const ico = document.getElementById('aki-onb-ico-' + par[0]);
            if (card) card.style.borderColor = par[1] ? '#16A34A' : '#C7D2FE';
            if (ico) ico.textContent = par[1] ? '✓' : (par[0] + '.');
        });

        const url = urlAtual();
        const prev = document.getElementById('aki-exp-link-preview');
        if (prev) prev.textContent = url.replace(/^https?:\/\//, '');
    }

    function inicializarKitDivulgacao() {
        const url = urlAtual();
        const qrBox = document.getElementById('aki-div-qrcode');
        if (qrBox && window.QRCode && !qrBox.dataset.rendered) {
            qrBox.innerHTML = '';
            new window.QRCode(qrBox, { text: url, width: 148, height: 148, colorDark: '#0F172A', colorLight: '#FFFFFF' });
            qrBox.dataset.rendered = '1';
        }

        const tpls = gerarMensagensProntas();
        ['transmissao', 'bio', 'semtaxa'].forEach(function (k) {
            const el = document.getElementById('aki-tpl-' + k);
            if (el) el.textContent = tpls[k];
        });

        document.querySelectorAll('[data-div-tpl]').forEach(function (btn) {
            if (btn.dataset.wired) return;
            btn.dataset.wired = '1';
            btn.addEventListener('click', function () {
                const atual = gerarMensagensProntas()[btn.dataset.divTpl] || '';
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(atual);
                }
                const fb = document.getElementById('aki-div-feedback');
                if (fb) { fb.textContent = 'Texto copiado! Agora cole no WhatsApp ou Instagram.'; fb.hidden = false; }
                localStorage.setItem('aki_onb_link_copiado_' + slugAtual(), '1');
                atualizarOnboarding3Passos();
            });
        });

        const btnPng = document.getElementById('aki-div-btn-qr-png');
        if (btnPng && !btnPng.dataset.wired) {
            btnPng.dataset.wired = '1';
            btnPng.addEventListener('click', function () {
                const canvas = qrBox && qrBox.querySelector('canvas');
                const img = qrBox && qrBox.querySelector('img');
                const dataUrl = canvas ? canvas.toDataURL('image/png') : (img ? img.src : '');
                if (!dataUrl) return;
                const a = document.createElement('a');
                a.href = dataUrl;
                a.download = 'qrcode-' + slugAtual() + '.png';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            });
        }

        const marcarCopia = function () {
            localStorage.setItem('aki_onb_link_copiado_' + slugAtual(), '1');
            atualizarOnboarding3Passos();
        };
        ['aki-div-btn-copiar', 'aki-exp-copiar', 'aki-div-btn-zap'].forEach(function (id) {
            const el = document.getElementById(id);
            if (el && !el.dataset.onbWired) {
                el.dataset.onbWired = '1';
                el.addEventListener('click', marcarCopia);
            }
        });

        const btnMin = document.getElementById('aki-express-dispensar');
        const gridOnb = document.getElementById('aki-onb-steps-grid');
        if (btnMin && gridOnb && !btnMin.dataset.wiredMin) {
            btnMin.dataset.wiredMin = '1';
            btnMin.addEventListener('click', function () {
                const oculto = !gridOnb.hidden;
                gridOnb.hidden = oculto;
                btnMin.textContent = oculto ? 'Expandir passos' : 'Minimizar';
            });
        }
    }

    document.addEventListener('DOMContentLoaded', function () {
        setTimeout(function () {
            atualizarOnboarding3Passos();
            inicializarKitDivulgacao();
        }, 700);
        setInterval(atualizarOnboarding3Passos, 3000);
    });
})();
