/**
 * Integração Checkout Mercado Pago no navegador (PIX Transparente, Checkout Pro e Cartão via Public Key)
 * Segurança: utiliza EXCLUSIVAMENTE a Public Key pública para tokenização do cartão.
 * Access Token e Webhook Secret nunca trafegam para o navegador.
 */
(function (global) {
    'use strict';

    let mpSdkPromise = null;

    function apiUrl(path) {
        return (global.TENANT && typeof global.TENANT.apiUrl === 'function')
            ? global.TENANT.apiUrl(path)
            : path;
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    function mpPublico() {
        return (global.PedidoZapStore && global.PedidoZapStore.mpApi) || null;
    }

    function carregarSdkMp() {
        if (global.MercadoPago) return Promise.resolve(global.MercadoPago);
        if (mpSdkPromise) return mpSdkPromise;
        mpSdkPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://sdk.mercadopago.com/js/v2';
            s.async = true;
            s.onload = () => global.MercadoPago ? resolve(global.MercadoPago) : reject(new Error('SDK MP indisponível.'));
            s.onerror = () => reject(new Error('Falha ao carregar SDK Mercado Pago.'));
            document.head.appendChild(s);
        });
        return mpSdkPromise;
    }

    function garantirBoxCartaoCheckout() {
        const opcoes = document.querySelector('.pagamento-opcoes');
        if (!opcoes || document.getElementById('aki-mp-cartao-box')) return document.getElementById('aki-mp-cartao-box');
        const box = document.createElement('div');
        box.id = 'aki-mp-cartao-box';
        box.className = 'form-grupo escondido';
        box.style.cssText = 'margin:12px 0;padding:14px;border-radius:14px;background:#F8FAFF;border:1px solid #C7D2FE;display:grid;gap:9px;';
        const maxP = (mpPublico() && Number(mpPublico().parcelas_max)) || 6;
        let optParcelas = '';
        for (let i = 1; i <= maxP; i++) {
            optParcelas += `<option value="${i}">${i}x sem juros / conforme emissor</option>`;
        }
        box.innerHTML = ''
            + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">'
            + '<strong style="color:#1E1B4B;font-size:0.94rem;"><i class="fa-solid fa-lock" style="color:#4F46E5;"></i> Cartão criptografado (Mercado Pago)</strong>'
            + '<span style="font-size:0.74rem;color:#4338CA;font-weight:700;">Tokenização segura</span>'
            + '</div>'
            + '<input type="text" id="mp-card-num" inputmode="numeric" maxlength="23" autocomplete="cc-number" placeholder="Número do cartão *" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">'
            + '<input type="text" id="mp-card-nome" autocomplete="cc-name" placeholder="Nome impresso no cartão *" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">'
            + '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">'
            + '<input type="text" id="mp-card-exp" inputmode="numeric" maxlength="5" autocomplete="cc-exp" placeholder="MM/AA *" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">'
            + '<input type="password" id="mp-card-cvv" inputmode="numeric" maxlength="4" autocomplete="cc-csc" placeholder="CVV *" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">'
            + '<input type="text" id="mp-card-cpf" inputmode="numeric" maxlength="14" placeholder="CPF do titular *" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">'
            + '</div>'
            + '<select id="mp-card-parcelas" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">' + optParcelas + '</select>';
        opcoes.after(box);

        const expInp = document.getElementById('mp-card-exp');
        if (expInp) {
            expInp.addEventListener('input', () => {
                let d = expInp.value.replace(/\D/g, '').slice(0, 4);
                if (d.length > 2) d = d.slice(0, 2) + '/' + d.slice(2);
                expInp.value = d;
            });
        }
        const numInp = document.getElementById('mp-card-num');
        if (numInp) {
            numInp.addEventListener('input', () => {
                numInp.value = numInp.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
            });
        }
        return box;
    }

    function injetarOpcoesOnlineCheckout() {
        const mp = mpPublico();
        const opcoes = document.querySelector('.pagamento-opcoes');
        if (!opcoes) return;

        opcoes.querySelectorAll('.aki-mp-radio').forEach((el) => el.remove());
        if (!mp || !mp.ativo) {
            const cBox = document.getElementById('aki-mp-cartao-box');
            if (cBox) cBox.classList.add('escondido');
            return;
        }

        const adicionarOpcao = (id, value, metodo, icone, titulo, badge) => {
            const lbl = document.createElement('label');
            lbl.className = 'radio-pagamento aki-mp-radio';
            lbl.setAttribute('for', id);
            lbl.innerHTML = `<input type="radio" id="${id}" name="forma-pagamento" value="${esc(value)}" data-mp-metodo="${esc(metodo)}">`
                + `<span><i class="${icone}"></i> ${esc(titulo)} <small style="display:block;font-size:0.72em;color:#4338CA;font-weight:700;">${esc(badge)}</small></span>`;
            opcoes.insertBefore(lbl, opcoes.firstChild);
        };

        if (mp.cartao_transparente && mp.public_key) {
            adicionarOpcao('pagamento-mp-cartao', 'Cartão Online (Mercado Pago)', 'cartao_transparente', 'fa-solid fa-credit-card', 'Cartão Online', 'Transparente · Na hora');
        }
        if (mp.checkout_pro) {
            adicionarOpcao('pagamento-mp-pro', 'Mercado Pago (Checkout Pro)', 'checkout_pro', 'fa-solid fa-shield-halved', 'Pagar Online (Mercado Pago)', 'Cartão, PIX e Saldo · Checkout Pro');
        }
        if (mp.pix_online) {
            adicionarOpcao('pagamento-mp-pix', 'PIX Online (Mercado Pago)', 'pix_online', 'fa-solid fa-qrcode', 'PIX Online', 'QR Code na hora');
        }

        const boxCartao = garantirBoxCartaoCheckout();
        const campoTroco = document.getElementById('campo-troco');
        opcoes.querySelectorAll('input[name="forma-pagamento"]').forEach((r) => {
            if (r.dataset.mpRadioBound) return;
            r.dataset.mpRadioBound = '1';
            r.addEventListener('change', () => {
                opcoes.querySelectorAll('.radio-pagamento').forEach((l) => l.classList.remove('selecionado'));
                const p = r.closest('.radio-pagamento');
                if (p) p.classList.add('selecionado');
                if (campoTroco) campoTroco.classList.toggle('escondido', r.value !== 'Dinheiro');
                if (boxCartao) {
                    const ehCard = r.dataset.mpMetodo === 'cartao_transparente';
                    boxCartao.classList.toggle('escondido', !ehCard);
                    boxCartao.style.display = ehCard ? 'grid' : 'none';
                    if (ehCard) carregarSdkMp().catch(() => {});
                }
            });
        });
    }

    async function tokenizarCartaoSeNecessario(metodo) {
        if (metodo !== 'cartao_transparente') return null;
        const mp = mpPublico();
        if (!mp || !mp.public_key) {
            throw new Error('Public Key do Mercado Pago não configurada nesta loja.');
        }
        const num = (document.getElementById('mp-card-num')?.value || '').replace(/\D/g, '');
        const nome = (document.getElementById('mp-card-nome')?.value || '').trim();
        const exp = (document.getElementById('mp-card-exp')?.value || '').trim();
        const cvv = (document.getElementById('mp-card-cvv')?.value || '').replace(/\D/g, '');
        const cpf = (document.getElementById('mp-card-cpf')?.value || '').replace(/\D/g, '');
        const parcelas = Number(document.getElementById('mp-card-parcelas')?.value || 1);

        if (num.length < 13 || nome.length < 3 || !/^\d{2}\/\d{2}$/.test(exp) || cvv.length < 3 || cpf.length < 11) {
            throw new Error('Preencha todos os dados do cartão e CPF corretamente.');
        }
        const [mes, ano2] = exp.split('/');
        const anoFull = '20' + ano2;

        const Sdk = await carregarSdkMp();
        const mpInst = new Sdk(mp.public_key, { locale: 'pt-BR' });
        const bin = num.slice(0, 6);
        let paymentMethodId = '';
        let issuerId = '';
        try {
            const pms = await mpInst.getPaymentMethods({ bin });
            if (pms && Array.isArray(pms.results) && pms.results[0]) {
                paymentMethodId = pms.results[0].id || '';
                if (pms.results[0].issuer && pms.results[0].issuer.id) {
                    issuerId = String(pms.results[0].issuer.id);
                }
            }
        } catch (e) { /* fallback abaixo */ }

        const tokenObj = await mpInst.createCardToken({
            cardNumber: num,
            cardholderName: nome,
            cardExpirationMonth: mes,
            cardExpirationYear: anoFull,
            securityCode: cvv,
            identificationType: cpf.length === 14 ? 'CNPJ' : 'CPF',
            identificationNumber: cpf
        });

        if (!tokenObj || !tokenObj.id) {
            throw new Error('Não foi possível validar o cartão no Mercado Pago.');
        }
        return {
            token: tokenObj.id,
            payment_method_id: paymentMethodId || tokenObj.payment_method_id || 'visa',
            issuer_id: issuerId,
            installments: parcelas,
            payer: { nome, cpf }
        };
    }

    function abrirModalPix(pixRes, orderId, codigo, rastreioUrl, onFinalizado) {
        let modal = document.getElementById('aki-mp-pix-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'aki-mp-pix-modal';
            modal.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(15,23,42,0.72);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';
            document.body.appendChild(modal);
        }

        const qrImg = pixRes.qr_code_base64
            ? `<img src="data:image/png;base64,${esc(pixRes.qr_code_base64)}" alt="QR Code PIX" style="width:210px;height:210px;border-radius:14px;border:1px solid #e2e8f0;background:#fff;padding:8px;margin:0 auto 10px;display:block;">`
            : '';
        const valorFmt = 'R$ ' + Number(pixRes.amount || 0).toFixed(2).replace('.', ',');

        modal.innerHTML = ''
            + '<div style="background:#fff;border-radius:22px;max-width:420px;width:100%;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,0.34);text-align:center;">'
            + '  <div style="display:inline-flex;align-items:center;gap:6px;background:#EEF2FF;color:#4338CA;font-weight:800;font-size:0.8rem;padding:4px 12px;border-radius:999px;margin-bottom:8px;"><i class="fa-solid fa-qrcode"></i> PIX Mercado Pago · ' + esc(valorFmt) + '</div>'
            + '  <h3 style="margin:0 0 6px;color:#0F172A;font-size:1.18rem;">Pague seu PIX para confirmar na hora</h3>'
            + '  <p style="margin:0 0 12px;color:#475569;font-size:0.88rem;">Escaneie o QR Code ou copie o código abaixo para pagar no app do seu banco.</p>'
            + qrImg
            + '  <textarea id="aki-mp-pix-code" readonly rows="3" style="width:100%;box-sizing:border-box;padding:9px;border:1px solid #cbd5e1;border-radius:10px;font-size:0.78rem;background:#f8fafc;color:#0f172a;resize:none;">' + esc(pixRes.qr_code || '') + '</textarea>'
            + '  <div style="display:grid;gap:8px;margin-top:10px;">'
            + '    <button type="button" id="aki-mp-btn-copiar-pix" style="border:none;background:#4F46E5;color:#fff;font-weight:800;padding:12px;border-radius:12px;cursor:pointer;font-size:0.95rem;"><i class="fa-regular fa-copy"></i> Copiar código PIX</button>'
            + '    <button type="button" id="aki-mp-btn-ir-rastreio" style="border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-weight:700;padding:11px;border-radius:12px;cursor:pointer;font-size:0.9rem;">Acompanhar pedido (o PIX continua lá)</button>'
            + '  </div>'
            + '  <p id="aki-mp-pix-status" style="margin:12px 0 0;font-size:0.86rem;font-weight:700;color:#b45309;"><i class="fa-solid fa-spinner fa-spin"></i> Aguardando confirmação automática do banco...</p>'
            + '</div>';
        modal.style.display = 'flex';

        const btnCopiar = document.getElementById('aki-mp-btn-copiar-pix');
        if (btnCopiar) {
            btnCopiar.addEventListener('click', () => {
                const txt = pixRes.qr_code || '';
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(txt).then(() => {
                        btnCopiar.innerHTML = '<i class="fa-solid fa-check"></i> Código PIX copiado!';
                    });
                } else {
                    const ta = document.getElementById('aki-mp-pix-code');
                    if (ta) { ta.select(); document.execCommand('copy'); }
                    btnCopiar.innerHTML = '<i class="fa-solid fa-check"></i> Código PIX copiado!';
                }
            });
        }

        let pollTimer = null;
        const encerrar = () => {
            if (pollTimer) clearInterval(pollTimer);
            modal.style.display = 'none';
            if (typeof onFinalizado === 'function') onFinalizado();
        };

        const btnRast = document.getElementById('aki-mp-btn-ir-rastreio');
        if (btnRast) btnRast.addEventListener('click', encerrar);

        pollTimer = setInterval(async () => {
            try {
                const r = await fetch(apiUrl('mercadopago_api.php?action=consultar_status_pedido'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ order_id: orderId, codigo: codigo })
                });
                const d = await r.json();
                if (d && d.pago) {
                    const stEl = document.getElementById('aki-mp-pix-status');
                    if (stEl) {
                        stEl.style.color = '#15803d';
                        stEl.innerHTML = '<i class="fa-solid fa-circle-check"></i> Pagamento aprovado! Abrindo rastreio...';
                    }
                    setTimeout(encerrar, 900);
                }
            } catch (e) { /* retry */ }
        }, 4000);
    }

    async function iniciarPagamentoPedido(opts) {
        const { orderId, codigo, metodo, cardPayload, rastreioUrl, onFinalizado } = opts || {};
        if (!orderId || !codigo || !metodo) {
            if (typeof onFinalizado === 'function') onFinalizado();
            return;
        }

        if (metodo === 'pix_online') {
            const res = await fetch(apiUrl('mercadopago_api.php?action=criar_pix_pedido'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order_id: orderId, codigo: codigo })
            }).then((r) => r.json());
            if (!res || !res.success) {
                const prefFallback = await fetch(apiUrl('mercadopago_api.php?action=criar_preferencia_pedido'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ order_id: orderId, codigo: codigo })
                }).then((r) => r.json()).catch(() => null);
                if (prefFallback && prefFallback.success && prefFallback.init_point) {
                    global.location.href = prefFallback.init_point;
                    return;
                }
                alert((res && res.message) || 'Não foi possível gerar o PIX agora. Você pode finalizar pelo rastreio.');
                if (typeof onFinalizado === 'function') onFinalizado();
                return;
            }
            if (res.pago) {
                if (typeof onFinalizado === 'function') onFinalizado();
                return;
            }
            if (res.fallback_checkout_pro && res.init_point) {
                global.location.href = res.init_point;
                return;
            }
            abrirModalPix(res, orderId, codigo, rastreioUrl, onFinalizado);
            return;
        }

        if (metodo === 'checkout_pro') {
            const res = await fetch(apiUrl('mercadopago_api.php?action=criar_preferencia_pedido'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order_id: orderId, codigo: codigo })
            }).then((r) => r.json());
            if (res && res.success && res.init_point) {
                global.location.href = res.init_point;
                return;
            }
            alert((res && res.message) || 'Não foi possível abrir o Checkout Pro.');
            if (typeof onFinalizado === 'function') onFinalizado();
            return;
        }

        if (metodo === 'cartao_transparente' && cardPayload) {
            const res = await fetch(apiUrl('mercadopago_api.php?action=pagar_cartao_pedido'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.assign({ order_id: orderId, codigo: codigo }, cardPayload))
            }).then((r) => r.json());
            if (res && res.success && res.pago) {
                if (typeof onFinalizado === 'function') onFinalizado();
                return;
            }
            alert((res && res.message) || 'Pagamento não aprovado imediatamente. Confira o status no rastreio.');
            if (typeof onFinalizado === 'function') onFinalizado();
        }
    }

    if (typeof document !== 'undefined') {
        document.addEventListener('pedidozap-store', injetarOpcoesOnlineCheckout);
        if (document.readyState !== 'loading') injetarOpcoesOnlineCheckout();
        else document.addEventListener('DOMContentLoaded', injetarOpcoesOnlineCheckout);
    }

    global.AcheIAkiMpCheckout = {
        injetarOpcoesOnlineCheckout,
        tokenizarCartaoSeNecessario,
        iniciarPagamentoPedido
    };
})(typeof window !== 'undefined' ? window : globalThis);
