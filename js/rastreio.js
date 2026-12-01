let map, motoboyMarker, destinationMarker, shopMarker;
const urlParams = new URLSearchParams(window.location.search);
let orderId = urlParams.get('id') || '';
let orderCode = urlParams.get('c') || '';
let orderTenant = urlParams.get('tenant') || urlParams.get('loja') || '';

let SHOP_COORDS = [-15.793889, -47.882778];
let SHOP_NAME = 'Loja';

const orderTitle = document.getElementById('order-title');
const statusText = document.getElementById('status-text');
const loading = document.getElementById('loading');
const errorContainer = document.getElementById('error-container');
let lastTrackHash = '';
let lastTrackUpdatedAt = '';
let destinationCoords = null;
let trackingTimer = null;
let cachedOrderSnapshot = null;

function resolverTenantUrlOuStorage() {
    if (orderTenant) return orderTenant;
    const m = window.location.pathname.match(/\/loja\/([a-z0-9_-]+)/i);
    if (m && m[1]) return m[1].toLowerCase();
    try {
        const lista = JSON.parse(localStorage.getItem('pz_rastreio_ativos_v1') || '[]');
        if (Array.isArray(lista)) {
            if (orderId) {
                const hit = lista.find((x) => x && String(x.id) === String(orderId));
                if (hit && hit.tenant) return String(hit.tenant);
            } else {
                const ativo = lista.find((x) => x && !['concluido', 'entregue', 'finalizado', 'arquivado', 'cancelado'].includes(String(x.status || '').toLowerCase()));
                if (ativo && ativo.tenant) return String(ativo.tenant);
                if (lista[0] && lista[0].tenant) return String(lista[0].tenant);
            }
        }
        const ultTen = localStorage.getItem('ultimoPedidoTenant');
        if (ultTen) return ultTen;
    } catch (e) { /* noop */ }
    if (typeof TENANT !== 'undefined' && TENANT.slug) return TENANT.slug;
    return 'default';
}

function restaurarParamsSincronos() {
    orderTenant = resolverTenantUrlOuStorage();
    if (!orderId) {
        try {
            const lista = JSON.parse(localStorage.getItem('pz_rastreio_ativos_v1') || '[]');
            if (Array.isArray(lista) && lista.length) {
                const ativo = lista.find((x) => x && !['concluido', 'entregue', 'finalizado', 'arquivado', 'cancelado'].includes(String(x.status || '').toLowerCase())) || lista[0];
                if (ativo && ativo.id) {
                    orderId = String(ativo.id);
                    orderCode = String(ativo.codigo || '');
                    orderTenant = String(ativo.tenant || orderTenant || 'default');
                }
            }
        } catch (e) { /* noop */ }
    }
    if (!orderId) {
        orderId = localStorage.getItem('ultimoPedidoId') || '';
        orderCode = localStorage.getItem('ultimoPedidoCodigo') || '';
    } else if (!orderCode && localStorage.getItem('ultimoPedidoId') === orderId) {
        orderCode = localStorage.getItem('ultimoPedidoCodigo') || '';
    }
}

function sincronizarUrlEStorage() {
    if (!orderId) return;
    try {
        localStorage.setItem('ultimoPedidoId', String(orderId));
        if (orderCode) localStorage.setItem('ultimoPedidoCodigo', String(orderCode));
        localStorage.setItem('ultimoPedidoTenant', String(orderTenant || 'default'));
        sessionStorage.setItem('pedidozap_tenant_slug', String(orderTenant || 'default'));
    } catch (e) { /* noop */ }

    try {
        const u = new URL(window.location.href);
        u.searchParams.set('id', String(orderId));
        if (orderCode) u.searchParams.set('c', String(orderCode));
        if (orderTenant && orderTenant !== 'default') u.searchParams.set('tenant', String(orderTenant));
        window.history.replaceState(null, '', u.pathname + u.search);
    } catch (e) { /* noop */ }

    if (window.PedidoZapOfflineCache && typeof window.PedidoZapOfflineCache.salvarRastreio === 'function') {
        window.PedidoZapOfflineCache.salvarRastreio({
            id: orderId,
            codigo: orderCode,
            tenant: orderTenant || 'default',
            loja_nome: SHOP_NAME
        }).catch(() => {});
    }
}

async function inicializarRastreio() {
    restaurarParamsSincronos();

    if (!orderId && window.PedidoZapOfflineCache && typeof window.PedidoZapOfflineCache.lerUltimoRastreio === 'function') {
        const ult = await window.PedidoZapOfflineCache.lerUltimoRastreio();
        if (ult && ult.id) {
            orderId = String(ult.id);
            orderCode = String(ult.codigo || '');
            orderTenant = String(ult.tenant || 'default');
            cachedOrderSnapshot = ult;
        }
    }

    if (!orderId) {
        showError("Acesse o link enviado no seu WhatsApp ou faça um pedido para rastrear em tempo real.");
        return;
    }

    sincronizarUrlEStorage();
    if (orderTitle) orderTitle.innerText = `Pedido #${orderId}`;

    if (!cachedOrderSnapshot && window.PedidoZapOfflineCache && typeof window.PedidoZapOfflineCache.lerRastreio === 'function') {
        cachedOrderSnapshot = await window.PedidoZapOfflineCache.lerRastreio(orderId, orderTenant);
    }

    await carregarLoja();

    if (cachedOrderSnapshot && cachedOrderSnapshot.shop_config) {
        const sc = cachedOrderSnapshot.shop_config;
        if (sc.NOME_LOJA && SHOP_NAME === 'Loja') SHOP_NAME = sc.NOME_LOJA;
        if (Array.isArray(sc.SHOP_COORDS) && sc.SHOP_COORDS.length === 2) SHOP_COORDS = sc.SHOP_COORDS;
    }
    if (cachedOrderSnapshot && Array.isArray(cachedOrderSnapshot.destination_coords)) {
        destinationCoords = cachedOrderSnapshot.destination_coords;
    }

    initMap();

    // Renderização instantânea pelo cache persistente antes mesmo da resposta da rede
    if (cachedOrderSnapshot && cachedOrderSnapshot.order_snapshot) {
        const snap = cachedOrderSnapshot.order_snapshot;
        updateStatusUI(snap.status || cachedOrderSnapshot.status || 'novo', snap);
        mostrarRastreioExterno(snap.rastreio_externo);
        if (snap.location && typeof snap.location.lat === 'number' && typeof snap.location.lng === 'number') {
            updateMotoboyMarker(snap.location.lat, snap.location.lng);
        }
        if (destinationCoords) updateDestinationMarker();
        esconderLoading();
    }

    startTracking();
}

function esconderLoading() {
    if (!loading) return;
    loading.style.opacity = '0';
    setTimeout(() => { loading.style.display = 'none'; }, 350);
}

async function carregarLoja() {
    try {
        if (window.PedidoZapStore) {
            await PedidoZapStore.load({ fallbackStatic: true, silent: true });
        }
    } catch (e) {
        console.warn('Rastreio sem configuração da loja', e);
    }
    const cfg = window.APP_CONFIG || {};
    if (cfg.NOME_LOJA) SHOP_NAME = cfg.NOME_LOJA;
    const end = cfg.ENDERECO || {};
    if (end.lat != null && end.lng != null && end.lat !== '' && end.lng !== '') {
        SHOP_COORDS = [Number(end.lat), Number(end.lng)];
    }
}

function initMap() {
    map = L.map('map', {
        zoomControl: false
    }).setView(SHOP_COORDS, 16);

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        errorTileUrl: 'https://via.placeholder.com/256/f0f0f0/cccccc?text=Mapa+Carregando...'
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    setTimeout(() => {
        if (map) map.invalidateSize();
    }, 500);

    const shopIcon = L.divIcon({
        className: 'custom-div-icon',
        html: "<div style='background-color:#1e2937; color:white; border-radius:50%; width:34px; height:34px; display:flex; align-items:center; justify-content:center; border:2px solid white; box-shadow:0 0 10px rgba(0,0,0,0.2);'><i class='fa-solid fa-store'></i></div>",
        iconSize: [34, 34],
        iconAnchor: [17, 17]
    });
    shopMarker = L.marker(SHOP_COORDS, { icon: shopIcon }).addTo(map).bindPopup(SHOP_NAME);
}

let trackingInterval;
function startTracking() {
    const linkLoja = document.getElementById('rastreio-link-loja');
    if (linkLoja) {
        const slug = orderTenant || ((typeof TENANT !== 'undefined' && TENANT.slug) ? TENANT.slug : 'default');
        if (typeof PedidoZapCelulas !== 'undefined' && slug && slug !== 'default') {
            linkLoja.href = PedidoZapCelulas.urlComTenant('index.html', slug);
        } else if (typeof TENANT !== 'undefined' && TENANT.apiUrl && slug && slug !== 'default') {
            linkLoja.href = TENANT.apiUrl('index.html');
        } else {
            linkLoja.href = 'marketplace.html';
        }
    }

    const btnChatLoja = document.getElementById('rastreio-btn-chat-loja');
    if (btnChatLoja) {
        btnChatLoja.addEventListener('click', () => {
            if (window.AcheIAkiWppCliente && typeof window.AcheIAkiWppCliente.abrir === 'function') {
                window.AcheIAkiWppCliente.abrir({
                    tenant: orderTenant || 'default',
                    nomeLoja: SHOP_NAME,
                    pedidoId: orderId,
                    codigo: orderCode,
                    telefone: cachedOrderSnapshot && cachedOrderSnapshot.order_snapshot ? cachedOrderSnapshot.order_snapshot.celular : '',
                    nomeCliente: cachedOrderSnapshot && cachedOrderSnapshot.order_snapshot ? cachedOrderSnapshot.order_snapshot.cliente : ''
                });
            }
        });
    }

    fetchLocation(true);
    function agendarPollRastreio() {
        clearTimeout(trackingTimer);
        const espera = 10000 + Math.floor(Math.random() * 4000);
        trackingTimer = setTimeout(() => {
            const sseOk = window.AcheIAkiRealtime && window.AcheIAkiRealtime.estaConectado && window.AcheIAkiRealtime.estaConectado();
            if (!sseOk && !document.hidden) {
                fetchLocation(false);
            }
            agendarPollRastreio();
        }, espera);
    }
    agendarPollRastreio();
    window.addEventListener('online', () => fetchLocation(true));

    const navBox = document.getElementById('rastreio-nav');
    if (navBox && window.AcheIAkiRealtime && 'Notification' in window && Notification.permission !== 'granted') {
        const btnPush = document.createElement('button');
        btnPush.type = 'button';
        btnPush.style.cssText = 'flex-basis:100%;padding:10px 12px;border-radius:12px;border:1px solid #f59e0b;background:#fffbeb;color:#92400e;font-weight:700;font-size:0.86rem;cursor:pointer;';
        btnPush.innerHTML = '<i class="fa-solid fa-bell"></i> Ativar notificações em tempo real deste pedido';
        btnPush.addEventListener('click', async () => {
            btnPush.disabled = true;
            const resPush = await window.AcheIAkiRealtime.ativarPush({ role: 'cliente', pedidoId: String(orderId || ''), tenant: orderTenant || 'default', codigo: orderCode });
            btnPush.textContent = (resPush && resPush.success) ? '✓ Alertas em tempo real ativados!' : ((resPush && resPush.message) || 'Alertas ativados neste aparelho');
        });
        navBox.appendChild(btnPush);
    }
    if (typeof PedidoZapCelulas !== 'undefined') {
        PedidoZapCelulas.escutar((ev) => {
            if (!ev) return;
            const d = ev.dados || {};
            const evId = d.id ? String(d.id) : '';
            if (evId && evId !== String(orderId)) return;
            if (ev.tipo === 'pedido_gps' && typeof d.lat === 'number' && typeof d.lng === 'number' && typeof updateMotoboyMarker === 'function') {
                updateMotoboyMarker(d.lat, d.lng);
                esconderLoading();
            } else if (ev.tipo === 'pedido_status' || ev.tipo === 'pedido_gps') {
                fetchLocation(true);
            }
        });
    }
}

function apiFetch(path, options) {
    if (typeof TENANT !== 'undefined' && TENANT.fetchJson) {
        return TENANT.fetchJson(path, options);
    }
    return fetch(path, options);
}

function persistirSnapshotRastreio(order) {
    if (!order || !order.id) return;
    if (window.PedidoZapOfflineCache && typeof window.PedidoZapOfflineCache.salvarRastreio === 'function') {
        window.PedidoZapOfflineCache.salvarRastreio({
            id: order.id,
            codigo: order.codigo || orderCode || '',
            tenant: orderTenant || 'default',
            loja_nome: SHOP_NAME,
            status: order.status || 'novo',
            total: order.total != null ? Number(order.total) : 0,
            order_snapshot: order,
            shop_config: { NOME_LOJA: SHOP_NAME, SHOP_COORDS: SHOP_COORDS },
            destination_coords: destinationCoords
        }).catch(() => {});
    }
    if (window.PedidoZapCelulas && typeof window.PedidoZapCelulas.atualizarStatusPedidoLocal === 'function') {
        window.PedidoZapCelulas.atualizarStatusPedidoLocal(order.id, orderTenant || 'default', order.status || 'novo');
    }
}

function fetchLocation(forcarFull) {
    const sinceQs = (!forcarFull && lastTrackUpdatedAt) ? ('&since=' + encodeURIComponent(lastTrackUpdatedAt)) : '';
    const tenantQs = orderTenant ? ('&tenant=' + encodeURIComponent(orderTenant)) : '';
    apiFetch(`get_order_status.php?id=${encodeURIComponent(orderId)}&c=${encodeURIComponent(orderCode)}${tenantQs}${sinceQs}`)
        .then(async (res) => {
            if (res.status === 304) return { success: true, changed: false };
            const json = await res.json().catch(() => null);
            if (res.status === 404) return { success: false, notFound: true };
            return json;
        })
        .then(data => {
            if (!data) return;
            if (data.updated_at) lastTrackUpdatedAt = String(data.updated_at);
            if (data.changed === false) return;
            if (data.success && data.order) {
                const currentTrackHash = JSON.stringify(data.order);
                if (currentTrackHash === lastTrackHash) return;
                lastTrackHash = currentTrackHash;

                const order = data.order;
                if (order.codigo && !orderCode) {
                    orderCode = String(order.codigo);
                    sincronizarUrlEStorage();
                }
                persistirSnapshotRastreio(order);

                updateStatusUI(order.status, order);
                atualizarPagamentoRastreio(order);
                mostrarRastreioExterno(order.rastreio_externo);
                if (errorContainer) errorContainer.style.display = 'none';

                if (!destinationCoords && order.endereco) {
                    geocodeAddress(order.endereco);
                }

                if (order.status === 'concluido' || order.status === 'arquivado') {
                    clearTimeout(trackingTimer);
                }

                if (order.location) {
                    const { lat, lng } = order.location;
                    updateMotoboyMarker(lat, lng);
                    esconderLoading();
                } else {
                    if (order.status === 'em-rota') {
                        const pLoad = loading && loading.querySelector('p');
                        if (pLoad) pLoad.innerText = "Aguardando sinal do GPS...";
                    } else {
                        esconderLoading();
                    }
                }
            } else if (data.notFound) {
                if (window.PedidoZapOfflineCache && typeof window.PedidoZapOfflineCache.atualizarStatusRastreio === 'function') {
                    window.PedidoZapOfflineCache.atualizarStatusRastreio(orderId, orderTenant || 'default', 'arquivado').catch(() => {});
                }
                showError("Pedido não encontrado.");
                clearInterval(trackingInterval);
                clearTimeout(trackingTimer);
            }
        })
        .catch(err => {
            console.warn("Sem rede ao atualizar rastreio (mantendo cache):", err);
            esconderLoading();
        });
}

function geocodeAddress(end) {
    if (!end || !end.rua) return;
    const query = [end.rua, end.numero, end.bairro, end.cidade, end.estado, 'Brasil'].filter(Boolean).join(', ');
    fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`)
        .then(res => res.json())
        .then(results => {
            if (results && results.length > 0) {
                destinationCoords = [parseFloat(results[0].lat), parseFloat(results[0].lon)];
                updateDestinationMarker();
                if (window.PedidoZapOfflineCache && typeof window.PedidoZapOfflineCache.atualizarStatusRastreio === 'function') {
                    window.PedidoZapOfflineCache.atualizarStatusRastreio(orderId, orderTenant || 'default', undefined, {
                        destination_coords: destinationCoords
                    }).catch(() => {});
                }
            }
        })
        .catch(err => console.error("Erro no geocoding:", err));
}

function updateDestinationMarker() {
    if (!destinationCoords || !map) return;

    const destIcon = L.divIcon({
        className: 'custom-div-icon',
        html: "<div style='background-color:#10b981; color:white; border-radius:50%; width:34px; height:34px; display:flex; align-items:center; justify-content:center; border:2px solid white; box-shadow:0 0 10px rgba(0,0,0,0.2);'><i class='fa-solid fa-house-user'></i></div>",
        iconSize: [34, 34],
        iconAnchor: [17, 17]
    });

    if (!destinationMarker) {
        destinationMarker = L.marker(destinationCoords, { icon: destIcon }).addTo(map).bindPopup("Seu Endereço");
    } else {
        destinationMarker.setLatLng(destinationCoords);
    }
    fitMap();
}

function mostrarRastreioExterno(url) {
    let el = document.getElementById('rastreio-externo');
    if (!url || !/^https?:\/\//i.test(String(url))) {
        if (el) el.remove();
        return;
    }
    if (!el) {
        el = document.createElement('a');
        el.id = 'rastreio-externo';
        el.target = '_blank';
        el.rel = 'noopener noreferrer';
        el.textContent = 'Acompanhar entrega';
        el.style.cssText = 'display:block;margin:12px auto 0;background:#111827;color:#fff;text-align:center;padding:12px 16px;border-radius:12px;text-decoration:none;font-weight:700;max-width:280px;';
        const overlay = document.querySelector('.overlay') || document.body;
        overlay.appendChild(el);
    }
    el.href = url;
}

function updateStatusUI(status, orderObj) {
    const steps = ['novo', 'preparo', 'em-rota', 'concluido'];
    const currentIdx = steps.indexOf(status);

    const progress = document.getElementById('step-progress');
    const percent = Math.max(0, (currentIdx / (steps.length - 1)) * 100);
    if (progress) progress.style.width = `${percent}%`;

    steps.forEach((s, idx) => {
        const el = document.getElementById(`step-${s}`);
        if (!el) return;
        if (idx < currentIdx) el.className = 'step completed';
        else if (idx === currentIdx) el.className = 'step active';
        else el.className = 'step';
    });

    const texts = {
        'novo': 'Pedido confirmado! Logo entrará em preparo.',
        'preparo': 'Seu pedido está sendo preparado com carinho! 🔥',
        'em-rota': 'O entregador saiu! Acompanhe no mapa. 🛵',
        'concluido': 'Pedido entregue! Obrigado pela preferência! 😋',
        'arquivado': 'Este pedido foi finalizado e arquivado.'
    };
    let msgFinal = texts[status] || 'Aguardando atualização...';
    if (status === 'novo' && orderObj && (orderObj.created_at || orderObj.timestamp)) {
        const dt = new Date(String(orderObj.created_at || orderObj.timestamp).replace(' ', 'T'));
        if (!isNaN(dt.getTime()) && ((Date.now() - dt.getTime()) / 60000) >= 6) {
            msgFinal = '⏳ A loja está com alta demanda para aceitar. Se preferir, fale direto com a loja abaixo.';
        }
    }
    if (statusText) statusText.innerText = msgFinal;

    const mapEl = document.getElementById('map');
    const statusIcon = document.getElementById('status-icon');
    const overlay = document.querySelector('.overlay');
    let privacyMsg = document.getElementById('privacy-msg');

    if (status === 'em-rota') {
        if (mapEl) { mapEl.style.opacity = '1'; mapEl.style.filter = 'none'; }
        if (statusIcon) statusIcon.classList.add('pulse-animation');
    } else if (status === 'concluido' || status === 'arquivado') {
        if (statusIcon) statusIcon.classList.remove('pulse-animation');
        if (mapEl) mapEl.style.display = 'none';

        if (!privacyMsg && overlay) {
            privacyMsg = document.createElement('div');
            privacyMsg.id = 'privacy-msg';
            privacyMsg.style.cssText = 'background: var(--success); color: white; padding: 20px; border-radius: 20px; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.15); animation: fade-in 0.5s ease-out;';
            privacyMsg.innerHTML = `
                <i class="fa-solid fa-shield-halved" style="font-size: 2rem; margin-bottom: 10px;"></i>
                <h3 style="margin:0 0 5px 0;">Rastreio Encerrado</h3>
                <p style="margin:0; font-size: 0.9em;">Por motivos de segurança, o sinal de GPS foi finalizado e os dados do entregador apagados do sistema.</p>
                <div id="rastreio-avaliar-box" style="margin-top:14px;background:rgba(255,255,255,0.96);color:#0f172a;border-radius:14px;padding:14px;text-align:left;pointer-events:auto;">
                    <strong style="display:block;font-size:0.95rem;margin-bottom:6px;">⭐ Avalie seu pedido</strong>
                    <div id="rastreio-av-stars" style="display:flex;gap:6px;margin-bottom:8px;">
                        <button type="button" data-r-star="1" style="border:1px solid #fde68a;background:#fffbeb;color:#f59e0b;font-size:1.35rem;border-radius:8px;padding:4px 9px;cursor:pointer;">★</button>
                        <button type="button" data-r-star="2" style="border:1px solid #fde68a;background:#fffbeb;color:#f59e0b;font-size:1.35rem;border-radius:8px;padding:4px 9px;cursor:pointer;">★</button>
                        <button type="button" data-r-star="3" style="border:1px solid #fde68a;background:#fffbeb;color:#f59e0b;font-size:1.35rem;border-radius:8px;padding:4px 9px;cursor:pointer;">★</button>
                        <button type="button" data-r-star="4" style="border:1px solid #fde68a;background:#fffbeb;color:#f59e0b;font-size:1.35rem;border-radius:8px;padding:4px 9px;cursor:pointer;">★</button>
                        <button type="button" data-r-star="5" style="border:1px solid #fde68a;background:#fffbeb;color:#f59e0b;font-size:1.35rem;border-radius:8px;padding:4px 9px;cursor:pointer;">★</button>
                    </div>
                    <textarea id="rastreio-av-txt" rows="2" placeholder="Como estava o pedido e a entrega?" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;font-family:inherit;"></textarea>
                    <button type="button" id="rastreio-av-enviar" style="margin-top:8px;width:100%;border:none;border-radius:10px;padding:10px;background:#e85d04;color:#fff;font-weight:800;cursor:pointer;">Enviar feedback</button>
                    <p id="rastreio-av-msg" style="margin:6px 0 0;font-size:0.84rem;font-weight:700;"></p>
                </div>
            `;
            overlay.appendChild(privacyMsg);
            let notaR = 5;
            privacyMsg.querySelectorAll('[data-r-star]').forEach((b) => {
                b.addEventListener('click', () => {
                    notaR = Number(b.getAttribute('data-r-star') || 5);
                    privacyMsg.querySelectorAll('[data-r-star]').forEach((x) => {
                        x.style.color = Number(x.getAttribute('data-r-star')) <= notaR ? '#f59e0b' : '#cbd5e1';
                    });
                });
            });
            const btnEnvR = document.getElementById('rastreio-av-enviar');
            if (btnEnvR) {
                btnEnvR.addEventListener('click', () => {
                    const msgR = document.getElementById('rastreio-av-msg');
                    if (msgR) msgR.textContent = 'Publicando...';
                    const baseMkt = (location.pathname.includes('/loja/')) ? '../../marketplace_api.php?action=avaliar' : 'marketplace_api.php?action=avaliar';
                    fetch(baseMkt, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            tenant: orderTenant || ((typeof TENANT !== 'undefined' && TENANT.slug) ? TENANT.slug : 'default'),
                            pedido_id: String(orderId || ''),
                            nota: notaR,
                            comentario: (document.getElementById('rastreio-av-txt') || {}).value || ''
                        })
                    }).then((r) => r.json()).then((d) => {
                        if (msgR) {
                            msgR.style.color = d.success ? '#15803d' : '#b91c1c';
                            msgR.textContent = d.success ? 'Feedback publicado para todos! Obrigado.' : (d.message || 'Erro ao enviar.');
                        }
                    }).catch(() => {
                        if (msgR) msgR.textContent = 'Sem conexão para publicar agora.';
                    });
                });
            }
        }
    }
}

function updateMotoboyMarker(lat, lng) {
    if (!map) return;
    const pos = [lat, lng];
    const motoboyIcon = L.divIcon({
        className: 'custom-div-icon',
        html: "<div style='background-color:#f97136; color:white; border-radius:50%; width:44px; height:44px; display:flex; align-items:center; justify-content:center; border:3px solid white; box-shadow:0 0 20px rgba(249, 113, 54, 0.5);'><i class='fa-solid fa-motorcycle'></i></div>",
        iconSize: [44, 44],
        iconAnchor: [22, 22]
    });

    if (!motoboyMarker) {
        motoboyMarker = L.marker(pos, { icon: motoboyIcon }).addTo(map).bindPopup("Entregador");
    } else {
        motoboyMarker.setLatLng(pos);
    }
    fitMap();
}

function fitMap() {
    if (!map) return;
    const points = [];
    if (SHOP_COORDS) points.push(SHOP_COORDS);
    if (destinationCoords) points.push(destinationCoords);
    if (motoboyMarker) points.push(motoboyMarker.getLatLng());

    if (points.length > 1) {
        map.fitBounds(L.latLngBounds(points), { padding: [50, 50] });
    } else if (points.length === 1) {
        map.setView(points[0], 16);
    }
}

function atualizarPagamentoRastreio(order) {
    const box = document.getElementById('rastreio-pagamento-box');
    if (!box || !order) return;
    if (!order.pagamento_online && !order.mp_payment_id && !order.mp_init_point) {
        box.hidden = true;
        return;
    }
    box.hidden = false;
    const pago = !!order.pago || order.pagamento_status === 'approved';
    if (pago) {
        box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:#15803d;font-weight:800;font-size:0.9rem;">'
            + '<i class="fa-solid fa-circle-check"></i> Pagamento confirmado via Mercado Pago'
            + '</div>';
        return;
    }
    if (order.pagamento_status === 'refunded') {
        box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;color:#475569;font-weight:700;font-size:0.88rem;">'
            + '<i class="fa-solid fa-rotate-left"></i> Pagamento estornado no Mercado Pago'
            + '</div>';
        return;
    }
    let html = '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">'
        + '<span style="font-size:0.86rem;font-weight:800;color:#b45309;"><i class="fa-solid fa-clock"></i> Pagamento online pendente</span>'
        + '<div style="display:flex;gap:6px;flex-wrap:wrap;">';
    if (order.mp_qr_code) {
        html += '<button type="button" id="rast-btn-copiar-pix" style="border:none;background:#4F46E5;color:#fff;padding:7px 11px;border-radius:9px;font-weight:700;font-size:0.8rem;cursor:pointer;">Copiar PIX</button>';
    }
    if (order.mp_init_point) {
        html += '<a href="' + String(order.mp_init_point).replace(/"/g, '&quot;') + '" style="background:#0284C7;color:#fff;padding:7px 11px;border-radius:9px;font-weight:700;font-size:0.8rem;text-decoration:none;">Pagar no MP</a>';
    }
    html += '<button type="button" id="rast-btn-check-mp" style="border:1px solid #cbd5e1;background:#fff;color:#0f172a;padding:7px 10px;border-radius:9px;font-weight:700;font-size:0.8rem;cursor:pointer;">Verificar</button>';
    html += '</div></div>';
    if (order.mp_qr_code_base64) {
        html += '<details style="margin-top:8px;"><summary style="cursor:pointer;font-size:0.82rem;font-weight:700;color:#4338CA;">Mostrar QR Code PIX</summary>'
            + '<div style="text-align:center;margin-top:8px;"><img src="data:image/png;base64,' + String(order.mp_qr_code_base64).replace(/"/g, '') + '" alt="QR Code PIX" style="width:165px;height:165px;border-radius:10px;border:1px solid #e2e8f0;"></div></details>';
    }
    box.innerHTML = html;

    const bCop = document.getElementById('rast-btn-copiar-pix');
    if (bCop && order.mp_qr_code) {
        bCop.addEventListener('click', () => {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(order.mp_qr_code).then(() => { bCop.textContent = 'PIX copiado!'; });
            }
        });
    }
    const bChk = document.getElementById('rast-btn-check-mp');
    if (bChk) {
        bChk.addEventListener('click', async () => {
            bChk.disabled = true;
            bChk.textContent = '...';
            try {
                await fetch(apiUrl('mercadopago_api.php?action=consultar_status_pedido'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ order_id: orderId, codigo: orderCode })
                });
                fetchOrderStatus();
            } catch (e) { /* */ } finally {
                bChk.disabled = false;
                bChk.textContent = 'Verificar';
            }
        });
    }
}

function showError(msg) {
    if (loading) loading.style.display = 'none';
    if (errorContainer) {
        errorContainer.innerText = msg;
        errorContainer.style.display = 'block';
    }
    const mapEl = document.getElementById('map');
    if (mapEl) mapEl.style.display = 'none';
}

inicializarRastreio();
