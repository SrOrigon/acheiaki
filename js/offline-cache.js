/**
 * AcheIAki — Cache Offline do Cardápio e Carrinho (IndexedDB + localStorage + SW).
 * Mantém cardápio, configurações, imagens e carrinho salvos mesmo sem internet.
 */
(function (global) {
    'use strict';

    const DB_NAME = 'acheiaki_offline_v1';
    const STORE_NAME = 'kv';
    const LS_STORE_PREFIX = 'pz_offline_store_';
    const LS_CART_PREFIX = 'pz_offline_cart_';
    const LS_PEND_PREFIX = 'pz_offline_pending_order_';
    const LS_TRACK_LIST = 'pz_rastreio_ativos_v1';
    const TRACK_COOKIE = 'pz_track_active';
    const TRACK_CACHE_NAME = 'acheiaki-track-v1';
    const FINAL_STATUSES = ['concluido', 'entregue', 'finalizado', 'arquivado', 'cancelado'];

    let dbPromise = null;

    function openDb() {
        if (dbPromise) return dbPromise;
        if (typeof indexedDB === 'undefined') return Promise.resolve(null);
        dbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open(DB_NAME, 1);
                req.onupgradeneeded = () => {
                    const db = req.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        db.createObjectStore(STORE_NAME);
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => resolve(null);
            } catch (e) {
                resolve(null);
            }
        });
        return dbPromise;
    }

    async function idbSet(key, value) {
        const db = await openDb();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).put(value, key);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            } catch (e) {
                resolve(false);
            }
        });
    }

    async function idbGet(key) {
        const db = await openDb();
        if (!db) return null;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readonly');
                const req = tx.objectStore(STORE_NAME).get(key);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            } catch (e) {
                resolve(null);
            }
        });
    }

    async function idbDelete(key) {
        const db = await openDb();
        if (!db) return false;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).delete(key);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            } catch (e) {
                resolve(false);
            }
        });
    }

    function lsSetJson(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
            return true;
        } catch (e) {
            return false;
        }
    }

    function lsGetJson(key) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function coletarImagensLoja(config, cardapio) {
        const urls = new Set();
        const add = (u) => {
            if (!u || typeof u !== 'string') return;
            const t = u.trim();
            if (!t || t.startsWith('data:')) return;
            urls.add(t);
        };
        if (config && config.IDENTIDADE) {
            add(config.IDENTIDADE.LOGO);
            add(config.IDENTIDADE.FAVICON);
            add(config.IDENTIDADE.HERO);
        }
        if (config && config.UPSELL) add(config.UPSELL.imagem);
        if (cardapio && typeof cardapio === 'object') {
            Object.keys(cardapio).forEach((cat) => {
                const arr = Array.isArray(cardapio[cat]) ? cardapio[cat] : [];
                arr.forEach((item) => add(item && item.imagem));
            });
        }
        return Array.from(urls).slice(0, 120);
    }

    function preCachearImagensNoSw(urls) {
        if (!urls || !urls.length) return;
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.controller) {
                navigator.serviceWorker.controller.postMessage({
                    type: 'CACHE_STORE_ASSETS',
                    urls: urls
                });
            }
        } catch (e) { /* noop */ }
    }

    async function salvarLoja(slug, payload) {
        const s = slug || 'default';
        const registro = {
            slug: s,
            config: (payload && payload.config) || {},
            cardapio: (payload && payload.cardapio) || {},
            assinatura: (payload && payload.assinatura) || null,
            loja_bloqueada: !!(payload && payload.loja_bloqueada),
            version: (payload && payload.version) || 0,
            savedAt: Date.now()
        };
        lsSetJson(LS_STORE_PREFIX + s, registro);
        await idbSet('store:' + s, registro);
        preCachearImagensNoSw(coletarImagensLoja(registro.config, registro.cardapio));
        return registro;
    }

    async function lerLoja(slug) {
        const s = slug || 'default';
        const idb = await idbGet('store:' + s);
        if (idb && idb.config && idb.cardapio) return idb;
        const ls = lsGetJson(LS_STORE_PREFIX + s);
        if (ls && ls.config && ls.cardapio) return ls;
        return null;
    }

    function salvarCarrinho(cartKey, estado) {
        const k = cartKey || 'carrinhoAcheIAki';
        const snapshot = {
            carrinho: Array.isArray(estado && estado.carrinho) ? estado.carrinho : [],
            enderecoCliente: (estado && estado.enderecoCliente) || {},
            cupomAplicado: (estado && estado.cupomAplicado) || { codigo: '', desconto: 0 },
            modoRecebimento: (estado && estado.modoRecebimento) || 'entrega',
            savedAt: Date.now()
        };
        lsSetJson(LS_CART_PREFIX + k, snapshot);
        idbSet('cart:' + k, snapshot);
    }

    async function lerCarrinho(cartKey) {
        const k = cartKey || 'carrinhoAcheIAki';
        const idb = await idbGet('cart:' + k);
        const ls = lsGetJson(LS_CART_PREFIX + k);
        if (idb && ls) {
            return (Number(idb.savedAt || 0) >= Number(ls.savedAt || 0)) ? idb : ls;
        }
        return idb || ls || null;
    }

    async function salvarPedidoPendente(slug, item) {
        const s = slug || 'default';
        const payload = Object.assign({ savedAt: Date.now(), tenant: s }, item || {});
        lsSetJson(LS_PEND_PREFIX + s, payload);
        await idbSet('pending_order:' + s, payload);
        return payload;
    }

    async function lerPedidoPendente(slug) {
        const s = slug || 'default';
        const idb = await idbGet('pending_order:' + s);
        if (idb && idb.pedidoData) return idb;
        const ls = lsGetJson(LS_PEND_PREFIX + s);
        return (ls && ls.pedidoData) ? ls : null;
    }

    async function limparPedidoPendente(slug) {
        const s = slug || 'default';
        try { localStorage.removeItem(LS_PEND_PREFIX + s); } catch (e) { /* noop */ }
        await idbDelete('pending_order:' + s);
    }

    function ehStatusFinal(status) {
        return FINAL_STATUSES.indexOf(String(status || '').toLowerCase().trim()) !== -1;
    }

    function setTrackCookie(entry) {
        if (typeof document === 'undefined') return;
        try {
            if (!entry || !entry.id) {
                document.cookie = TRACK_COOKIE + '=; Path=/; Max-Age=0; SameSite=Lax';
                return;
            }
            const compact = JSON.stringify({
                id: String(entry.id),
                c: String(entry.codigo || ''),
                t: String(entry.tenant || 'default')
            });
            document.cookie = TRACK_COOKIE + '=' + encodeURIComponent(compact) + '; Path=/; Max-Age=604800; SameSite=Lax';
        } catch (e) { /* noop */ }
    }

    function getTrackCookie() {
        if (typeof document === 'undefined') return null;
        try {
            const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + TRACK_COOKIE + '=([^;]*)'));
            if (!m || !m[1]) return null;
            const obj = JSON.parse(decodeURIComponent(m[1]));
            return (obj && obj.id) ? { id: String(obj.id), codigo: String(obj.c || ''), tenant: String(obj.t || 'default'), status: 'novo' } : null;
        } catch (e) {
            return null;
        }
    }

    async function cacheApiSetTrack(lista) {
        if (typeof caches === 'undefined') return;
        try {
            const c = await caches.open(TRACK_CACHE_NAME);
            await c.put('/_pz_track_cache/active.json', new Response(JSON.stringify(lista || []), {
                headers: { 'Content-Type': 'application/json' }
            }));
        } catch (e) { /* noop */ }
    }

    async function cacheApiGetTrack() {
        if (typeof caches === 'undefined') return [];
        try {
            const c = await caches.open(TRACK_CACHE_NAME);
            const hit = await c.match('/_pz_track_cache/active.json');
            if (!hit) return [];
            const arr = await hit.json();
            return Array.isArray(arr) ? arr : [];
        } catch (e) {
            return [];
        }
    }

    function lerListaTrackSync() {
        const arr = lsGetJson(LS_TRACK_LIST);
        return Array.isArray(arr) ? arr : [];
    }

    function construirUrlRastreio(id, codigo, tenant) {
        const t = tenant || 'default';
        return '/rastreio.html?id=' + encodeURIComponent(String(id))
            + (codigo ? '&c=' + encodeURIComponent(String(codigo)) : '')
            + (t !== 'default' ? '&tenant=' + encodeURIComponent(String(t)) : '');
    }

    async function salvarRastreio(entrada) {
        if (!entrada || !entrada.id) return null;
        const id = String(entrada.id);
        const tenant = String(entrada.tenant || 'default');
        const lista = lerListaTrackSync();
        const idx = lista.findIndex((x) => x && String(x.id) === id && String(x.tenant || 'default') === tenant);
        const anterior = idx !== -1 ? lista[idx] : {};

        const statusFinal = String(entrada.status || anterior.status || 'novo').toLowerCase();
        const finalizado = ehStatusFinal(statusFinal);
        const codigo = String(entrada.codigo || anterior.codigo || '');
        const registro = Object.assign({}, anterior, entrada, {
            id: id,
            codigo: codigo,
            tenant: tenant,
            status: statusFinal,
            loja_nome: entrada.loja_nome || anterior.loja_nome || tenant,
            rastreio_url: entrada.rastreio_url || anterior.rastreio_url || construirUrlRastreio(id, codigo, tenant),
            createdAt: Number(anterior.createdAt || entrada.createdAt || Date.now()),
            updatedAt: Date.now(),
            concluidoEm: finalizado ? Number(anterior.concluidoEm || Date.now()) : 0
        });

        const filtrada = lista.filter((x) => x && !(String(x.id) === id && String(x.tenant || 'default') === tenant));
        filtrada.unshift(registro);
        const cortada = filtrada.slice(0, 12);

        lsSetJson(LS_TRACK_LIST, cortada);
        try {
            if (!finalizado) {
                localStorage.setItem('ultimoPedidoId', id);
                if (codigo) localStorage.setItem('ultimoPedidoCodigo', codigo);
                localStorage.setItem('ultimoPedidoTenant', tenant);
            }
        } catch (e) { /* noop */ }

        const primeiroAtivo = cortada.find((x) => x && !ehStatusFinal(x.status)) || null;
        setTrackCookie(primeiroAtivo);

        await idbSet('rastreio:' + tenant + ':' + id, registro);
        await idbSet('rastreio:lista', cortada);
        await cacheApiSetTrack(cortada);
        return registro;
    }

    async function lerRastreio(id, tenant) {
        const sId = String(id || '');
        const t = String(tenant || 'default');
        if (!sId) return null;
        const lista = lerListaTrackSync();
        const hitLs = lista.find((x) => x && String(x.id) === sId && (!tenant || String(x.tenant || 'default') === t));
        const hitIdb = await idbGet('rastreio:' + t + ':' + sId);
        if (hitLs && hitIdb) {
            return Number(hitIdb.updatedAt || 0) >= Number(hitLs.updatedAt || 0) ? hitIdb : hitLs;
        }
        if (hitIdb || hitLs) return hitIdb || hitLs;
        const cArr = await cacheApiGetTrack();
        return cArr.find((x) => x && String(x.id) === sId && (!tenant || String(x.tenant || 'default') === t)) || null;
    }

    async function lerTodosRastreios() {
        const ls = lerListaTrackSync();
        const idb = await idbGet('rastreio:lista');
        const cArr = (!ls.length && !Array.isArray(idb)) ? await cacheApiGetTrack() : [];
        const mapa = new Map();
        [ls, Array.isArray(idb) ? idb : [], cArr].forEach((arr) => {
            arr.forEach((item) => {
                if (!item || !item.id) return;
                const k = String(item.tenant || 'default') + ':' + String(item.id);
                const prev = mapa.get(k);
                if (!prev || Number(item.updatedAt || 0) > Number(prev.updatedAt || 0)) {
                    mapa.set(k, item);
                }
            });
        });
        if (!mapa.size) {
            try {
                const lid = localStorage.getItem('ultimoPedidoId');
                const lcod = localStorage.getItem('ultimoPedidoCodigo') || '';
                const lten = localStorage.getItem('ultimoPedidoTenant') || 'default';
                if (lid) {
                    mapa.set(lten + ':' + lid, { id: lid, codigo: lcod, tenant: lten, status: 'novo', updatedAt: 0 });
                } else {
                    const ck = getTrackCookie();
                    if (ck) mapa.set(ck.tenant + ':' + ck.id, ck);
                }
            } catch (e) { /* noop */ }
        }
        return Array.from(mapa.values()).sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0));
    }

    async function lerRastreiosAtivos() {
        const todos = await lerTodosRastreios();
        const limite7d = Date.now() - (7 * 86400 * 1000);
        return todos.filter((x) => x && !ehStatusFinal(x.status) && Number(x.createdAt || x.updatedAt || Date.now()) > limite7d);
    }

    async function lerUltimoRastreio() {
        const ativos = await lerRastreiosAtivos();
        if (ativos.length) return ativos[0];
        const todos = await lerTodosRastreios();
        return todos.length ? todos[0] : null;
    }

    async function atualizarStatusRastreio(id, tenant, status, extra) {
        if (!id) return null;
        return salvarRastreio(Object.assign({
            id: String(id),
            tenant: String(tenant || 'default'),
            status: String(status || 'novo')
        }, extra || {}));
    }

    function mostrarFaixaOffline(ativo, textoCustom) {
        if (typeof document === 'undefined' || !document.body) return;
        let el = document.getElementById('pz-offline-status-bar');
        if (!ativo) {
            if (el) el.remove();
            return;
        }
        if (!el) {
            el = document.createElement('div');
            el.id = 'pz-offline-status-bar';
            el.setAttribute('role', 'status');
            el.style.cssText = 'position:sticky;top:0;z-index:9998;background:#0f172a;color:#fde68a;padding:8px 14px;font-size:0.86rem;font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;text-align:center;border-bottom:1px solid rgba(251,191,36,0.35);';
            document.body.prepend(el);
        }
        el.innerHTML = '<i class="fa-solid fa-wifi"></i> <span>' + (textoCustom || 'Modo offline: cardápio e carrinho salvos nesta página.') + '</span>';
    }

    function registrarServiceWorker() {
        if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
        if (!global.location || !global.location.protocol.startsWith('http')) return;
        try {
            const path = global.location.pathname || '/';
            const swPath = path.includes('/loja/') ? '/sw.js' : 'sw.js';
            navigator.serviceWorker.register(swPath, { scope: '/' }).catch(() => {
                navigator.serviceWorker.register('sw.js').catch(() => {});
            });
        } catch (e) { /* noop */ }
    }

    registrarServiceWorker();

    global.PedidoZapOfflineCache = {
        salvarLoja,
        lerLoja,
        salvarCarrinho,
        lerCarrinho,
        salvarPedidoPendente,
        lerPedidoPendente,
        limparPedidoPendente,
        salvarRastreio,
        lerRastreio,
        lerTodosRastreios,
        lerRastreiosAtivos,
        lerUltimoRastreio,
        atualizarStatusRastreio,
        ehStatusFinal,
        mostrarFaixaOffline,
        registrarServiceWorker
    };
})(typeof window !== 'undefined' ? window : globalThis);
