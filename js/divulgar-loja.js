/**
 * Kit Dia 1 para o Lojista: Link Direto, QR Code PNG local, Textos Prontos e Panfleto.
 * 100% local e resiliente ao carregamento dinâmico do admin.html via store-loader.js.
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

    function obterUrlLoja() {
        const slug = obterSlug();
        const origin = window.location.origin;
        if (!slug || slug === 'default') {
            return origin + '/index.html';
        }
        return origin + '/loja/' + encodeURIComponent(slug) + '/';
    }

    function obterNomeLoja() {
        const inp = document.getElementById('input-nome-loja');
        if (inp && inp.value && inp.value.trim()) return inp.value.trim();
        if (window.APP_CONFIG && window.APP_CONFIG.NOME_LOJA) return String(window.APP_CONFIG.NOME_LOJA).trim();
        if (window.NOME_LOJA) return String(window.NOME_LOJA).trim();
        if (window.CONFIG && window.CONFIG.nomeLoja) return String(window.CONFIG.nomeLoja).trim();
        return 'Nossa Loja';
    }

    function escaparHtml(str) {
        return String(str || '').replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function flashBotaoCopia(btnEl, labelSucesso) {
        if (!btnEl) return;
        if (!btnEl.dataset.origHtml) {
            btnEl.dataset.origHtml = btnEl.innerHTML;
            btnEl.dataset.origBg = btnEl.style.background || '';
            btnEl.dataset.origColor = btnEl.style.color || '';
        }
        clearTimeout(btnEl._flashTimer);
        btnEl.innerHTML = '<i class="fa-solid fa-check"></i> ' + (labelSucesso || 'Copiado!');
        btnEl.style.background = '#15803D';
        btnEl.style.color = '#FFFFFF';
        btnEl._flashTimer = setTimeout(function () {
            btnEl.innerHTML = btnEl.dataset.origHtml || btnEl.innerHTML;
            btnEl.style.background = btnEl.dataset.origBg || '';
            btnEl.style.color = btnEl.dataset.origColor || '';
        }, 2000);
    }

    function mostrarAviso(texto) {
        const box = document.getElementById('aki-div-feedback');
        if (!box) return;
        box.textContent = texto;
        box.hidden = false;
        clearTimeout(box._t);
        box._t = setTimeout(function () { box.hidden = true; }, 4500);
    }

    function marcarPassoLinkCopiado() {
        localStorage.setItem('aki_onb_link_copiado_' + obterSlug(), '1');
        atualizarOnboarding3Passos();
    }

    function copiarFallback(texto, msgSucesso, btnEl) {
        const ta = document.createElement('textarea');
        ta.value = texto;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0;';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, texto.length);
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }
        document.body.removeChild(ta);
        if (ok) {
            flashBotaoCopia(btnEl, 'Copiado!');
            mostrarAviso(msgSucesso);
            marcarPassoLinkCopiado();
        } else {
            mostrarAviso('Não foi possível copiar automaticamente. Link: ' + texto);
        }
    }

    function copiarTextoSeguro(texto, msgSucesso, btnEl) {
        if (!texto) return;
        if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(texto).then(function () {
                flashBotaoCopia(btnEl, 'Copiado!');
                mostrarAviso(msgSucesso);
                marcarPassoLinkCopiado();
            }).catch(function () {
                copiarFallback(texto, msgSucesso, btnEl);
            });
            return;
        }
        copiarFallback(texto, msgSucesso, btnEl);
    }

    function gerarMensagensProntas() {
        const nome = obterNomeLoja();
        const url = obterUrlLoja();
        return {
            transmissao: 'Oi! Agora você pode pedir direto na ' + nome + ' pelo nosso link próprio, sem taxas de aplicativo: ' + url,
            bio: 'Peça direto sem taxa de app 👇 ' + url,
            semtaxa: 'Na ' + nome + ' você paga o preço normal de balcão, sem taxa extra de aplicativo! Peça aqui: ' + url,
        };
    }

    function preencherModelosTexto() {
        const url = obterUrlLoja();
        const urlEl = document.getElementById('aki-div-url');
        if (urlEl) urlEl.value = url;

        const tpls = gerarMensagensProntas();
        ['transmissao', 'bio', 'semtaxa'].forEach(function (k) {
            const el = document.getElementById('aki-tpl-' + k);
            if (el) el.textContent = tpls[k];
        });

        const prev = document.getElementById('aki-exp-link-preview');
        if (prev) prev.textContent = url.replace(/^https?:\/\//, '');
    }

    function renderizarQrCode(tentativasRestantes) {
        const qrBox = document.getElementById('aki-div-qrcode');
        if (!qrBox) return;
        const url = obterUrlLoja();
        if (qrBox.dataset.renderedUrl === url && qrBox.querySelector('canvas, img')) return;

        if (typeof window.QRCode !== 'function') {
            if ((tentativasRestantes || 0) > 0) {
                setTimeout(function () { renderizarQrCode(tentativasRestantes - 1); }, 120);
            }
            return;
        }

        qrBox.innerHTML = '';
        try {
            const correctLevel = (window.QRCode.CorrectLevel && window.QRCode.CorrectLevel.M) || 0;
            new window.QRCode(qrBox, {
                text: url,
                width: 156,
                height: 156,
                colorDark: '#0F172A',
                colorLight: '#FFFFFF',
                correctLevel: correctLevel,
            });
            qrBox.dataset.renderedUrl = url;
            qrBox.dataset.rendered = '1';
            // Garante exibição limpa (qrcodejs oculta o canvas quando converte para img)
            const cv = qrBox.querySelector('canvas');
            const im = qrBox.querySelector('img');
            if (cv) {
                cv.style.display = 'block';
                cv.style.width = '156px';
                cv.style.height = '156px';
            }
            if (im && cv) {
                im.style.display = 'none';
            } else if (im) {
                im.style.display = 'block';
                im.style.width = '156px';
                im.style.height = '156px';
            }
        } catch (err) {
            qrBox.textContent = url;
        }
    }

    function gerarQrPngDataUrl() {
        const qrBox = document.getElementById('aki-div-qrcode');
        if (!qrBox) return '';
        const srcCanvas = qrBox.querySelector('canvas');
        const srcImg = qrBox.querySelector('img');
        const fonte = srcCanvas || (srcImg && srcImg.complete && srcImg.naturalWidth > 0 ? srcImg : null);
        if (!fonte) {
            return (srcImg && srcImg.src) ? srcImg.src : '';
        }

        try {
            const pad = 20;
            const size = (srcCanvas ? srcCanvas.width : srcImg.naturalWidth) || 156;
            const out = document.createElement('canvas');
            out.width = size + pad * 2;
            out.height = size + pad * 2;
            const ctx = out.getContext('2d');
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, out.width, out.height);
            ctx.drawImage(fonte, pad, pad, size, size);
            return out.toDataURL('image/png');
        } catch (e) {
            if (srcCanvas && typeof srcCanvas.toDataURL === 'function') {
                return srcCanvas.toDataURL('image/png');
            }
            return (srcImg && srcImg.src) ? srcImg.src : '';
        }
    }

    function baixarQrCodePng(btnEl) {
        renderizarQrCode(0);
        const dataUrl = gerarQrPngDataUrl();
        if (!dataUrl) {
            mostrarAviso('Aguarde um instante o QR Code carregar e clique novamente.');
            return;
        }
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'qrcode-' + obterSlug() + '.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        flashBotaoCopia(btnEl, 'Baixado!');
        mostrarAviso('QR Code PNG baixado! Imprima e cole no balcão, cardápio ou sacolas.');
        marcarPassoLinkCopiado();
    }

    function abrirPanfletoImprimir() {
        renderizarQrCode(0);
        const nome = obterNomeLoja();
        const url = obterUrlLoja();
        const qrDataUrl = gerarQrPngDataUrl();
        const w = window.open('', '_blank', 'width=760,height=900');
        if (!w) {
            mostrarAviso('Permita pop-ups para visualizar e imprimir o panfleto.');
            return;
        }
        const qrHtml = qrDataUrl
            ? ('<div style="margin:14px auto;display:inline-block;padding:12px;background:#fff;border:2px solid #0F172A;border-radius:14px;">'
                + '<img src="' + qrDataUrl + '" alt="QR Code ' + escaparHtml(nome) + '" style="width:168px;height:168px;display:block;">'
                + '<div style="font-size:11px;font-weight:800;color:#4F46E5;margin-top:6px;">APONTE A CÂMERA PARA PEDIR</div>'
                + '</div>')
            : '';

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
            + '.linkbox small{display:block;font-size:12px;color:#4338CA;margin-bottom:4px;font-weight:700;}'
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
            + qrHtml
            + '<div class="coupon"><small>Vantagem exclusiva de pedido direto</small><strong>PEÇA PELO LINK DIRETO</strong><div style="font-size:13px;color:#065f46;margin-top:4px;">Use seu cupom DIRETO10 (se ativo na loja) e economize já no próximo pedido</div></div>'
            + '<div class="linkbox"><small>ACESSE NO CELULAR:</small><code>' + escaparHtml(url) + '</code></div>'
            + '<div class="steps"><strong>Como pedir em 1 minuto:</strong><br>1. Aponte a câmera para o QR Code ou digite o link acima no celular.<br>2. Escolha seu pedido e finalize com 1 toque.<br>3. Acompanhe tudo em tempo real sem baixar nenhum app!</div>'
            + '</div></body></html>';
        w.document.open();
        w.document.write(docHtml);
        w.document.close();
    }

    function atualizarOnboarding3Passos() {
        const slug = obterSlug();
        const box = document.getElementById('aki-express-checklist');
        if (!box) return;
        if (document.getElementById('aki-onb-step-5')) {
            if (typeof window.__akiAtualizarChecklist === 'function') window.__akiAtualizarChecklist();
            return;
        }

        const wppInp = document.getElementById('input-whatsapp');
        const wppVal = (wppInp && wppInp.value ? wppInp.value.replace(/\D/g, '') : '')
            || (window.APP_CONFIG && String(window.APP_CONFIG.WHATSAPP_NUMBER || '').replace(/\D/g, ''))
            || (window.CONFIG && String(window.CONFIG.whatsapp || '').replace(/\D/g, ''))
            || '';
        const logoInp = document.getElementById('input-logo') || document.getElementById('input-logo-url');
        const logoVal = (logoInp && logoInp.value ? logoInp.value.trim() : '')
            || (window.APP_CONFIG && window.APP_CONFIG.IDENTIDADE && window.APP_CONFIG.IDENTIDADE.logo)
            || (window.CONFIG && window.CONFIG.logoLoja)
            || window.LOGO_LOJA
            || '';
        const p1 = wppVal.length >= 10 && String(logoVal).trim().length > 0;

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

        const prev = document.getElementById('aki-exp-link-preview');
        if (prev) prev.textContent = obterUrlLoja().replace(/^https?:\/\//, '');
    }

    function ligarKitDivulgacao() {
        preencherModelosTexto();
        renderizarQrCode(30);
        atualizarOnboarding3Passos();

        const btnCopiar = document.getElementById('aki-div-btn-copiar');
        if (btnCopiar && !btnCopiar.dataset.wired) {
            btnCopiar.dataset.wired = '1';
            btnCopiar.addEventListener('click', function () {
                const u = obterUrlLoja();
                const urlEl = document.getElementById('aki-div-url');
                if (urlEl) urlEl.value = u;
                copiarTextoSeguro(u, 'Link da loja copiado! Cole no WhatsApp, Instagram ou Google Meu Negócio.', btnCopiar);
            });
        }

        document.querySelectorAll('[data-div-tpl]').forEach(function (btn) {
            if (btn.dataset.wired) return;
            btn.dataset.wired = '1';
            btn.addEventListener('click', function () {
                const atual = gerarMensagensProntas()[btn.dataset.divTpl] || '';
                copiarTextoSeguro(atual, 'Texto pronto copiado! Cole no WhatsApp ou na Bio do Instagram.', btn);
            });
        });

        const btnPng = document.getElementById('aki-div-btn-qr-png');
        if (btnPng && !btnPng.dataset.wired) {
            btnPng.dataset.wired = '1';
            btnPng.addEventListener('click', function () {
                baixarQrCodePng(btnPng);
            });
        }

        const btnZap = document.getElementById('aki-div-btn-zap');
        if (btnZap && !btnZap.dataset.wired) {
            btnZap.dataset.wired = '1';
            btnZap.addEventListener('click', function () {
                const nome = obterNomeLoja();
                const u = obterUrlLoja();
                const msg = 'Oi! Agora a loja ' + nome + ' está no AcheIAki com preço direto e entrega rápida — sem taxa de app! Faça seu pedido por aqui: ' + u;
                copiarTextoSeguro(msg, 'Texto copiado e abrindo WhatsApp para enviar na sua lista/status.', btnZap);
                window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener');
            });
        }

        const btnBio = document.getElementById('aki-div-btn-bio');
        if (btnBio && !btnBio.dataset.wired) {
            btnBio.dataset.wired = '1';
            btnBio.addEventListener('click', function () {
                const u = obterUrlLoja();
                const texto = 'Peça direto sem taxa de app:\n' + u;
                copiarTextoSeguro(texto, 'Texto da Bio do Instagram / Google Maps copiado!', btnBio);
            });
        }

        const btnPanfleto = document.getElementById('aki-div-btn-panfleto');
        if (btnPanfleto && !btnPanfleto.dataset.wired) {
            btnPanfleto.dataset.wired = '1';
            btnPanfleto.addEventListener('click', abrirPanfletoImprimir);
        }

        const btnCupom = document.getElementById('aki-div-btn-cupom');
        if (btnCupom && !btnCupom.dataset.wired) {
            btnCupom.dataset.wired = '1';
            btnCupom.addEventListener('click', function () {
                if (window.PedidoZapModoAdmin && typeof window.PedidoZapModoAdmin.get === 'function' && window.PedidoZapModoAdmin.get() === 'basico') {
                    window.PedidoZapModoAdmin.set('avancado');
                }
                const abaClientes = document.querySelector('#admin-tabs [data-tab="clientes"]');
                if (abaClientes) abaClientes.click();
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

        const btnExpCopiar = document.getElementById('aki-exp-copiar');
        if (btnExpCopiar && !btnExpCopiar.dataset.onbWired) {
            btnExpCopiar.dataset.onbWired = '1';
            btnExpCopiar.addEventListener('click', marcarPassoLinkCopiado);
        }

        const inpNome = document.getElementById('input-nome-loja');
        if (inpNome && !inpNome.dataset.divWired) {
            inpNome.dataset.divWired = '1';
            inpNome.addEventListener('input', preencherModelosTexto);
        }
    }

    function boot() {
        ligarKitDivulgacao();
        setTimeout(function () {
            preencherModelosTexto();
            renderizarQrCode(20);
            atualizarOnboarding3Passos();
        }, 500);
        setTimeout(function () {
            preencherModelosTexto();
            renderizarQrCode(10);
        }, 1600);
        if (!window._akiOnbInterval) {
            window._akiOnbInterval = setInterval(atualizarOnboarding3Passos, 3000);
        }
    }

    document.addEventListener('pedidozap:store-ready', function () {
        preencherModelosTexto();
        renderizarQrCode(20);
        atualizarOnboarding3Passos();
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
