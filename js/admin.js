// --- ADMIN LOGIC ---

function adminPreviewKey(name) {
    return (typeof TENANT !== 'undefined') ? TENANT.storageKey(name) : name;
}

async function obterTokenNovo(user, senha) {
    try {
        const url = (typeof TENANT !== 'undefined' && TENANT.apiUrl) ? TENANT.apiUrl('login.php') : 'login.php';
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user, pass: senha, tenant: (typeof TENANT !== 'undefined') ? TENANT.slug : 'default' })
        });
        const data = await res.json();
        return (data && data.success && data.token) ? data.token : senha;
    } catch (e) {
        return senha;
    }
}

let cobrancaIniciada = false;

async function renovarSessaoDemoPainel() {
    const slug = (typeof TENANT !== 'undefined') ? TENANT.slug : 'default';
    if (slug !== 'loja-demonstracao-acheiaki') return false;
    try {
        const loginUrl = (typeof TENANT !== 'undefined' && TENANT.apiUrl) ? TENANT.apiUrl('login.php') : 'login.php';
        const r = await fetch(loginUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user: 'demo', pass: 'Demo@2026', tenant: 'loja-demonstracao-acheiaki' })
        });
        const d = await r.json().catch(() => ({}));
        if (d && d.success && d.token) {
            sessionStorage.setItem('admin_logado', 'true');
            sessionStorage.setItem('admin_user', d.user || 'demo');
            sessionStorage.setItem('admin_pass', d.token);
            return true;
        }
    } catch (e) { /* noop */ }
    return false;
}

async function chamarAssinatura(corpo) {
    const url = (typeof TENANT !== 'undefined' && TENANT.apiUrl) ? TENANT.apiUrl('assinatura.php') : 'assinatura.php';
    const enviar = () => fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({
            auth: { user: sessionStorage.getItem('admin_user') || '', pass: sessionStorage.getItem('admin_pass') || '' },
            tenant: (typeof TENANT !== 'undefined') ? TENANT.slug : 'default'
        }, corpo))
    });
    let res = await enviar();
    if (res.status === 401) {
        const renovado = await renovarSessaoDemoPainel();
        if (renovado) {
            res = await enviar();
        }
    }
    const data = await res.json().catch(() => ({ success: false, message: 'Resposta inválida do servidor.' }));
    if (res.status === 401 && data && !data._http_status) {
        data._http_status = 401;
    }
    return data;
}

function textoAssinatura(assinatura) {
    const diasTrial = Number(assinatura.dias_teste_gratis || 30);
    const rotulos = {
        ativo: 'Mensalidade em dia',
        atrasado: 'Pagamento em atraso (tolerância máx. 2 dias)',
        bloqueado: assinatura.motivo === 'teste_encerrado'
            ? 'Teste de ' + diasTrial + ' dias encerrado (Shadowban)'
            : 'Loja bloqueada / Shadowban ativo',
        pendente: 'Pagamento pendente',
        teste: 'Teste grátis no plano Start (' + diasTrial + ' dias)'
    };
    let extra = '';
    if (assinatura.status === 'atrasado') {
        extra = ' Você está no dia ' + (assinatura.dias_atraso || 1) + ' de 2 da tolerância máxima antes do shadowban + 10%.';
    } else if (assinatura.status === 'bloqueado') {
        extra = assinatura.encargo_reativacao_ativo
            ? ' Sua página desapareceu para os compradores (dados 100% salvos). Para reativar incide +10% sobre o plano.'
            : ' Sua página está oculta para compradores (dados 100% salvos) até a regularização.';
    }
    return 'Plano ' + (assinatura.plano || 'Pro') + (assinatura.vencimento ? ' até ' + assinatura.vencimento.split('-').reverse().join('/') : '')
        + ' — ' + (rotulos[assinatura.status] || assinatura.status) + extra
        + (assinatura.assinatura_status === 'authorized' ? ' Renovação automática ativa.' : '');
}

function mostrarFaixaCobranca(assinatura) {
    let faixa = document.getElementById('faixa-cobranca');
    const avisoSrv = assinatura.cobranca_aviso || null;
    let texto = '';
    let cor = '#d97706';
    let urgente = false;

    const dias = assinatura.vencimento
        ? Math.ceil((new Date(assinatura.vencimento + 'T23:59:59') - new Date()) / 86400000)
        : null;
    const automatica = assinatura.assinatura_status === 'authorized';

    if (avisoSrv && avisoSrv.titulo) {
        const prefixoManual = !automatica && (assinatura.status !== 'bloqueado')
            ? '⚠️ ATENÇÃO (sem débito automático): '
            : '🚨 ';
        texto = prefixoManual + avisoSrv.titulo
            + (avisoSrv.cta_texto ? ' — ' + avisoSrv.cta_texto : '');
        if (assinatura.status === 'bloqueado') { cor = '#991b1b'; urgente = true; }
        else if (assinatura.status === 'atrasado') { cor = '#b91c1c'; urgente = true; }
        else if (avisoSrv.nivel === 'aviso') { cor = '#b45309'; urgente = true; }
        else if (avisoSrv.nivel === 'info') { cor = '#c2410c'; urgente = dias !== null && dias <= 5; }
    } else if (assinatura.status === 'bloqueado') {
        cor = '#991b1b';
        urgente = true;
        texto = '🚨 LOJA FORA DO AR (Shadowban): regularize pelo Mercado Pago para voltar imediatamente (dados 100% salvos).';
    } else if (!automatica && (assinatura.status === 'teste' || assinatura.em_teste) && dias !== null) {
        const diasTrialFx = Number(assinatura.dias_teste_gratis || 30);
        if (dias <= 5) urgente = true;
        texto = dias > 0
            ? '⚠️ Teste grátis: faltam ' + dias + ' dia(s). Não há débito automático — escolha seu plano e pague antes do vencimento!'
            : '🚨 SEU TESTE GRÁTIS DE ' + diasTrialFx + ' DIAS TERMINA HOJE! Pague pelo Mercado Pago para continuar vendendo.';
    } else if (!automatica && dias !== null && dias <= 5) {
        urgente = true;
        cor = dias <= 1 ? '#b91c1c' : '#b45309';
        texto = dias <= 0
            ? '🚨 ATENÇÃO: SUA MENSALIDADE VENCE HOJE! Não há débito automático — clique aqui para pagar via Mercado Pago e não entrar em shadowban.'
            : '⚠️ ATENÇÃO: FALTAM ' + dias + ' DIA(S) PARA VENCER! Não há débito automático — clique aqui para renovar via Mercado Pago (PIX ou Cartão).';
    }

    if (!texto) {
        if (faixa) faixa.remove();
        return;
    }
    if (!faixa) {
        faixa = document.createElement('div');
        faixa.id = 'faixa-cobranca';
        faixa.addEventListener('click', () => {
            const aba = document.querySelector('[data-tab="conta"]');
            if (aba) aba.click();
            const cartao = document.querySelector('[data-painel="conta"]');
            if (cartao) cartao.scrollIntoView({ behavior: 'smooth' });
        });
        document.body.prepend(faixa);
    }
    faixa.style.cssText = 'position:sticky;top:0;z-index:9999;padding:' + (urgente ? '15px 18px' : '12px 16px')
        + ';text-align:center;font-weight:800;color:#fff;cursor:pointer;font-size:' + (urgente ? '1rem' : '0.93rem')
        + ';background:' + cor + ';border-bottom:3px solid rgba(255,255,255,0.45);box-shadow:0 6px 20px rgba(0,0,0,0.22);display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;';
    faixa.innerHTML = '<span>' + texto + '</span>'
        + (assinatura.pagamento_online ? ' <span style="background:#fff;color:' + cor + ';padding:4px 12px;border-radius:999px;font-weight:900;font-size:0.86rem;white-space:nowrap;">PAGAR AGORA →</span>' : '');
}

function iniciarCobrancaOnline(assinatura) {
    if (!assinatura) return;
    mostrarFaixaCobranca(assinatura);
    const bloco = document.getElementById('conta-pagamento');
    if (!bloco || cobrancaIniciada) return;
    cobrancaIniciada = true;

    const resumo = document.getElementById('conta-resumo');
    const avisoBox = document.getElementById('conta-aviso-box');
    const reativBox = document.getElementById('conta-reativacao-aviso');
    const notifBox = document.getElementById('conta-notificacoes-box');
    const notifLista = document.getElementById('conta-notificacoes-lista');
    const botaoAssinar = document.getElementById('btn-assinar');
    const botaoSalvarCobranca = document.getElementById('btn-salvar-cobranca');
    const statusSalvarCobranca = document.getElementById('conta-salvar-status');
    const botaoSync = document.getElementById('btn-sincronizar-assinatura');
    const botaoCancelarRec = document.getElementById('btn-cancelar-recorrencia');
    const campoEmail = document.getElementById('conta-email');
    const gridPlanos = document.getElementById('conta-planos-grid');
    const btnMensal = document.getElementById('conta-ciclo-mensal');
    const btnAnual = document.getElementById('conta-ciclo-anual');
    const boxRede = document.getElementById('conta-rede-box');

    let planoSelecionado = assinatura.plano_escolhido || assinatura.plano_slug || 'start';
    let cicloSelecionado = assinatura.ciclo === 'anual' ? 'anual' : 'mensal';
    let modoSelecionado = 'avulso';
    let dadosAtual = assinatura;

    const fmtBrl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const renderAvisosConta = () => {
        if (avisoBox) {
            const av = dadosAtual.cobranca_aviso;
            if (av && av.titulo) {
                const paletas = {
                    bloqueado: { bg: '#fef2f2', bd: '#ef4444', fg: '#991b1b' },
                    urgente: { bg: '#fff1f2', bd: '#f43f5e', fg: '#9f1239' },
                    aviso: { bg: '#FEF3C7', bd: '#F59E0B', fg: '#78350F' },
                    info: { bg: '#fff7ed', bd: '#fb923c', fg: '#9a3412' },
                };
                const pal = paletas[av.nivel] || paletas.aviso;
                avisoBox.style.display = 'block';
                avisoBox.style.background = pal.bg;
                avisoBox.style.borderColor = pal.bd;
                avisoBox.style.borderWidth = '2px';
                avisoBox.style.color = pal.fg;
                avisoBox.innerHTML = '<strong style="font-size:1.02rem;display:block;margin-bottom:4px;">⚠️ ' + av.titulo + '</strong><span>' + av.mensagem + '</span>';
            } else {
                avisoBox.style.display = 'none';
            }
        }
        if (notifBox && notifLista) {
            const hist = Array.isArray(dadosAtual.cobranca_notificacoes) ? dadosAtual.cobranca_notificacoes : [];
            if (hist.length) {
                notifBox.style.display = 'block';
                notifLista.innerHTML = hist.slice(0, 6).map((n) => '<li><strong>' + (n.data_br || '') + '</strong> — ' + (n.titulo || '') + '</li>').join('');
            } else {
                notifBox.style.display = 'none';
            }
        }
    };

    const renderPlanos = () => {
        const lista = Array.isArray(dadosAtual.planos_catalogo) ? dadosAtual.planos_catalogo : [];
        if (btnAnual && dadosAtual.desconto_anual_pct != null) {
            btnAnual.textContent = 'Anual (' + dadosAtual.desconto_anual_pct + '% OFF)';
        }
        if (btnMensal && btnAnual) {
            const ativoCss = 'background:#ea580c;color:#fff;padding:7px 14px;border-radius:999px;border:none;cursor:pointer;font-weight:700;';
            const inativoCss = 'background:#f1f5f9;color:#0f172a;padding:7px 14px;border-radius:999px;border:1px solid #cbd5e1;cursor:pointer;font-weight:700;';
            btnMensal.style.cssText = cicloSelecionado === 'mensal' ? ativoCss : inativoCss;
            btnAnual.style.cssText = cicloSelecionado === 'anual' ? ativoCss : inativoCss;
        }

        if (gridPlanos && lista.length) {
            gridPlanos.innerHTML = lista.map((p) => {
                const atual = p.slug === (dadosAtual.plano_slug || '');
                const sel = p.slug === planoSelecionado;
                const precoExib = cicloSelecionado === 'anual' ? p.preco_anual_mensal : p.preco_mensal;
                const subPreco = cicloSelecionado === 'anual'
                    ? 'Cobrado ' + fmtBrl(p.preco_anual) + '/ano'
                    : 'Sem fidelidade · 0% comissão';
                const rec = !!p.recomendado;
                const bordaCard = sel
                    ? '2px solid #e85d04'
                    : (rec ? '2px solid #4F46E5' : '1px solid #e2e8f0');
                const fundoCard = sel
                    ? '#fff7ed'
                    : (rec ? '#f5f3ff' : '#fff');
                return '<div data-escolher-plano="' + p.slug + '" style="cursor:pointer;border-radius:14px;padding:14px;background:' + fundoCard
                    + ';border:' + bordaCard + ';display:flex;flex-direction:column;gap:8px;position:relative;'
                    + (rec ? 'box-shadow:0 8px 22px rgba(79,70,229,0.12);' : '') + '">'
                    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">'
                    + '<strong style="font-size:1.05rem;color:#231915;">' + p.nome + '</strong>'
                    + (atual
                        ? '<span style="font-size:0.72rem;background:#15803d;color:#fff;padding:3px 8px;border-radius:999px;font-weight:700;">Plano Atual</span>'
                        : (p.badge ? '<span style="font-size:0.72rem;background:' + (rec ? '#4F46E5' : '#ea580c') + ';color:#fff;padding:3px 8px;border-radius:999px;font-weight:700;">' + p.badge + '</span>' : ''))
                    + '</div>'
                    + '<div style="font-size:1.45rem;font-weight:800;color:#e85d04;">' + fmtBrl(precoExib) + '<span style="font-size:0.78rem;font-weight:600;color:#64748b;">/mês</span></div>'
                    + '<div style="font-size:0.78rem;color:#64748b;margin-top:-4px;">' + subPreco + '</div>'
                    + '<ul style="margin:4px 0 0;padding-left:16px;font-size:0.82rem;color:#334155;line-height:1.45;">'
                    + (p.itens_destaque || []).map((it) => '<li>' + it + '</li>').join('')
                    + '</ul></div>';
            }).join('');

            gridPlanos.querySelectorAll('[data-escolher-plano]').forEach((card) => {
                card.addEventListener('click', () => {
                    planoSelecionado = card.getAttribute('data-escolher-plano') || 'pro';
                    renderPlanos();
                });
            });
        }

        const escolhido = lista.find((p) => p.slug === planoSelecionado) || lista[1] || lista[0];
        const comMulta = !!dadosAtual.encargo_reativacao_ativo;
        const pctMulta = Number(dadosAtual.encargo_reativacao_pct || 10);
        const desc1MesPct = !comMulta && dadosAtual.desconto_primeiro_mes_ativo ? Number(dadosAtual.desconto_primeiro_mes_pct || 0) : 0;
        const comDesc1Mes = desc1MesPct > 0;
        if (escolhido) {
            const valNormal = Number(cicloSelecionado === 'anual' ? escolhido.preco_anual : escolhido.preco_mensal);
            const encargoVal = comMulta ? Math.round(valNormal * (pctMulta / 100) * 100) / 100 : 0;
            const valDesc1Mes = comDesc1Mes ? Math.max(1, Math.round(valNormal * (1 - desc1MesPct / 100) * 100) / 100) : valNormal;
            const valTotal = comMulta ? Math.round((valNormal + encargoVal) * 100) / 100 : valDesc1Mes;

            if (document.getElementById('conta-valor')) {
                document.getElementById('conta-valor').textContent = comMulta
                    ? 'Reativação Plano ' + escolhido.nome + ': ' + fmtBrl(valNormal) + ' + ' + pctMulta + '% (' + fmtBrl(encargoVal) + ') = ' + fmtBrl(valTotal)
                    : (comDesc1Mes
                        ? 'Plano ' + escolhido.nome + ' — Lote 1 (' + desc1MesPct + '% OFF no 1º pagamento): de ' + fmtBrl(valNormal) + ' por ' + fmtBrl(valTotal)
                        : 'Plano ' + escolhido.nome + ': ' + fmtBrl(valNormal)
                        + (cicloSelecionado === 'anual' ? ' / ano (' + fmtBrl(escolhido.preco_anual_mensal) + '/mês)' : ' / mês'));
            }
            if (reativBox) {
                if (comMulta) {
                    reativBox.style.display = 'block';
                    reativBox.style.background = '#fef2f2';
                    reativBox.style.borderColor = '#fca5a5';
                    reativBox.style.color = '#991b1b';
                    reativBox.innerHTML = '<strong>Reativação de Shadowban (+' + pctMulta + '% após 2 dias de atraso):</strong> quite a reativação única (' + fmtBrl(valTotal) + ' via PIX ou Cartão no Mercado Pago) para tirar sua loja do shadowban na hora.';
                } else if (comDesc1Mes) {
                    reativBox.style.display = 'block';
                    reativBox.style.background = '#ecfdf5';
                    reativBox.style.borderColor = '#6ee7b7';
                    reativBox.style.color = '#065f46';
                    reativBox.innerHTML = '<strong>Benefício Primeiros Fundadores (Lote 1) ativo:</strong> você paga <strong>' + desc1MesPct + '% OFF apenas neste 1º pagamento</strong> (' + fmtBrl(valTotal) + ' no PIX/Cartão via Mercado Pago). A partir do 2º ciclo retorna ao valor oficial (' + fmtBrl(valNormal) + ').';
                } else {
                    reativBox.style.display = 'none';
                }
            }
            if (botaoAssinar) {
                botaoAssinar.style.display = 'inline-flex';
                if (comMulta) {
                    botaoAssinar.textContent = 'Pagar ' + fmtBrl(valTotal) + ' e Reativar Loja Agora';
                    botaoAssinar.style.background = '#b91c1c';
                } else if (comDesc1Mes) {
                    botaoAssinar.style.background = '#15803d';
                    botaoAssinar.textContent = 'Pagar 1º Mês com ' + desc1MesPct + '% OFF (' + fmtBrl(valTotal) + ')';
                } else {
                    botaoAssinar.style.background = '';
                    botaoAssinar.textContent = 'Pagar com Mercado Pago · PIX / Cartão (' + fmtBrl(valNormal) + ')';
                }
            }
        }
        if (botaoCancelarRec) {
            botaoCancelarRec.style.display = dadosAtual.assinatura_status === 'authorized' ? 'inline-flex' : 'none';
        }
    };

    const carregarPainelRede = async (dados) => {
        if (!boxRede) return;
        const ehRede = dados.plano_slug === 'scale' || dados.plano_slug === 'enterprise' || sessionStorage.getItem('admin_master') === '1';
        if (!ehRede) {
            boxRede.style.display = 'none';
            return;
        }
        try {
            const url = (typeof TENANT !== 'undefined' && TENANT.apiUrl)
                ? TENANT.apiUrl('gestao_api.php?action=rede_resumo')
                : 'gestao_api.php?action=rede_resumo';
            const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    auth: { user: sessionStorage.getItem('admin_user') || '', pass: sessionStorage.getItem('admin_pass') || '' }
                })
            });
            const d = await r.json();
            if (!d || !d.success || !Array.isArray(d.unidades)) return;
            boxRede.style.display = 'block';
            const c = d.consolidado || {};
            boxRede.innerHTML = '<h4 style="margin:0 0 8px;color:#14532d;"><i class="fa-solid fa-building-flag"></i> Painel Consolidado da Rede' + (d.grupo_rede ? ' (' + d.grupo_rede + ')' : '') + '</h4>'
                + '<p style="margin:0 0 10px;font-size:0.9rem;color:#166534;"><strong>' + (c.total_unidades || 0) + ' unidade(s)</strong> · Pedidos hoje: <strong>' + (c.pedidos_hoje || 0) + '</strong> · Faturamento hoje: <strong>' + fmtBrl(c.faturamento_hoje) + '</strong> · Faturamento mês: <strong>' + fmtBrl(c.faturamento_mes) + '</strong></p>'
                + '<div style="display:grid;gap:8px;">'
                + d.unidades.map((u) => '<div style="background:#fff;border:1px solid #dcfce7;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">'
                    + '<div><strong>' + u.nome + '</strong> <small style="color:#64748b;">(' + (u.cidade || u.slug) + ')</small><br><small>Hoje: ' + u.pedidos_hoje + ' ped. · ' + fmtBrl(u.faturamento_hoje) + ' | Mês: ' + fmtBrl(u.faturamento_mes) + '</small></div>'
                    + '<a href="' + u.url_painel + '" style="background:#231915;color:#fff;padding:6px 12px;border-radius:8px;text-decoration:none;font-size:0.82rem;font-weight:700;">Abrir unidade</a></div>').join('')
                + '</div>';
        } catch (e) { /* silencioso */ }
    };

    const aplicar = (dados) => {
        if (!dados) return;
        dadosAtual = dados;
        if (window.PedidoZapStore) PedidoZapStore.assinatura = dados;
        if (resumo) resumo.textContent = textoAssinatura(dados);
        mostrarFaixaCobranca(dados);
        renderAvisosConta();
        renderPlanos();
        carregarPainelRede(dados);
    };

    if (btnMensal) btnMensal.addEventListener('click', () => { cicloSelecionado = 'mensal'; renderPlanos(); });
    if (btnAnual) btnAnual.addEventListener('click', () => { cicloSelecionado = 'anual'; renderPlanos(); });

    if (assinatura.pagamento_online) {
        bloco.style.display = 'block';
    }
    aplicar(assinatura);

    const tratarSessaoExpirada = (data) => {
        if (!data || data._http_status !== 401) return false;
        alert('Sua sessão expirou por segurança. Faça login novamente para concluir o pagamento.');
        sessionStorage.removeItem('admin_logado');
        window.location.href = (typeof TENANT !== 'undefined' && TENANT.slug !== 'default')
            ? '../../cadastro.html?modo=entrar'
            : 'cadastro.html?modo=entrar';
        return true;
    };

    if (botaoSalvarCobranca) {
        botaoSalvarCobranca.addEventListener('click', async () => {
            const email = campoEmail ? campoEmail.value.trim() : '';
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                alert('Informe um e-mail válido.');
                if (campoEmail) campoEmail.focus();
                return;
            }
            botaoSalvarCobranca.disabled = true;
            if (statusSalvarCobranca) statusSalvarCobranca.textContent = 'Salvando...';
            try {
                const res = await chamarAssinatura({
                    acao: 'salvar_cobranca',
                    email,
                    plano: planoSelecionado,
                    ciclo: cicloSelecionado,
                    modo: modoSelecionado
                });
                if (tratarSessaoExpirada(res)) return;
                if (res && res.success) {
                    if (res.assinatura) aplicar(res.assinatura);
                    if (statusSalvarCobranca) {
                        statusSalvarCobranca.style.color = '#15803d';
                        statusSalvarCobranca.textContent = 'Salvo ✓';
                    }
                } else if (statusSalvarCobranca) {
                    statusSalvarCobranca.style.color = '#b91c1c';
                    statusSalvarCobranca.textContent = (res && res.message) || 'Erro ao salvar.';
                }
            } catch (e) {
                if (statusSalvarCobranca) {
                    statusSalvarCobranca.style.color = '#b91c1c';
                    statusSalvarCobranca.textContent = 'Sem conexão.';
                }
            }
            botaoSalvarCobranca.disabled = false;
        });
    }

    botaoAssinar.addEventListener('click', async () => {
        const email = campoEmail.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            alert('Informe um e-mail válido para a cobrança.');
            campoEmail.focus();
            return;
        }
        botaoAssinar.disabled = true;
        botaoAssinar.textContent = 'Salvando e abrindo Mercado Pago...';
        try {
            const data = await chamarAssinatura({ acao: 'criar', email, plano: planoSelecionado, ciclo: cicloSelecionado, modo: 'avulso' });
            if (tratarSessaoExpirada(data)) return;
            if (data.success && data.url) {
                window.location.href = data.url;
                return;
            }
            alert(data.message || 'Não foi possível iniciar o pagamento.');
        } catch (e) {
            alert('Sem conexão com o servidor.');
        }
        botaoAssinar.disabled = false;
        aplicar(PedidoZapStore && PedidoZapStore.assinatura);
    });

    if (botaoCancelarRec) {
        botaoCancelarRec.addEventListener('click', async () => {
            if (!confirm('Deseja cancelar a renovação automática? Sua loja continua funcionando normalmente até o fim do período já pago.')) return;
            botaoCancelarRec.disabled = true;
            try {
                const data = await chamarAssinatura({ acao: 'cancelar_recorrencia' });
                if (data.assinatura) aplicar(data.assinatura);
                alert(data.message || 'Renovação automática encerrada.');
            } catch (e) {
                alert('Sem conexão com o servidor.');
            }
            botaoCancelarRec.disabled = false;
        });
    }

    const sincronizar = async (preapprovalId, paymentId, silencioso) => {
        botaoSync.disabled = true;
        try {
            const data = await chamarAssinatura({
                acao: 'sincronizar',
                preapproval_id: preapprovalId || '',
                payment_id: paymentId || ''
            });
            if (data.email && !campoEmail.value) campoEmail.value = data.email;
            if (data.assinatura) aplicar(data.assinatura);
            if (!silencioso) {
                if (data.pago) alert('Pagamento confirmado! Sua loja está ativa e visível no Marketplace.');
                else if (data.status === 'authorized' || data.status === 'pending' || data.status === 'in_process') {
                    alert('Pagamento/assinatura registrado. Assim que o Mercado Pago compensar, a loja é liberada automaticamente.');
                } else {
                    alert(data.message || 'Ainda não encontramos pagamento aprovado.');
                }
            }
        } catch (e) {
            if (!silencioso) alert('Sem conexão com o servidor.');
        }
        botaoSync.disabled = false;
    };
    botaoSync.addEventListener('click', () => sincronizar('', '', false));

    const params = new URLSearchParams(window.location.search);
    if (params.get('assinatura') === 'retorno') {
        const abaConta = document.querySelector('[data-tab="conta"]');
        if (abaConta) abaConta.click();
        const pId = params.get('payment_id') || params.get('collection_id') || '';
        const preId = params.get('preapproval_id') || '';
        sincronizar(preId, pId, false);
        ['assinatura', 'preapproval_id', 'payment_id', 'collection_id', 'collection_status', 'status', 'external_reference', 'payment_type', 'merchant_order_id', 'preference_id', 'site_id', 'processing_mode', 'merchant_account_id', 'mp_status'].forEach((k) => params.delete(k));
        const qs = params.toString();
        history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
    } else if (assinatura.pagamento_online) {
        sincronizar('', '', true);
    } else {
        chamarAssinatura({ acao: 'catalogo' }).then((cat) => {
            if (cat && cat.email && campoEmail && !campoEmail.value) campoEmail.value = cat.email;
            if (cat && cat.assinatura) aplicar(cat.assinatura);
        }).catch(() => {});
    }
}

function adminPageUrl(page) {
    if (typeof TENANT !== 'undefined' && TENANT.apiUrl) {
        return TENANT.apiUrl(page);
    }
    return page;
}

async function iniciarAdmin() {

    // 1. Verificação de Segurança (Client-Side)
    if (!sessionStorage.getItem('admin_logado')) {
        const destinoLogin = location.pathname.indexOf('/loja/') !== -1
            ? '../../cadastro.html?modo=entrar'
            : 'cadastro.html?modo=entrar';
        window.location.href = destinoLogin;
        return;
    }

    try {
        if (typeof PedidoZapStore !== 'undefined') {
            await PedidoZapStore.load({ fallbackStatic: true, allowEmptyTenant: true });
        }
    } catch (err) {
        console.error('Admin: falha ao carregar dados da loja', err);
        alert('Não foi possível carregar os dados deste estabelecimento. Verifique o slug (?tenant=) e o servidor PHP.');
        return;
    }

    // --- ELEMENTS ---
    const listaEditor = document.getElementById('lista-editor');
    const chkAltaDemanda = document.getElementById('chk-alta-demanda');
    const btnBaixarConfig = document.getElementById('btn-baixar-config');
    const btnGerarArquivo = document.getElementById('btn-gerar-arquivo');
    const btnLogout = document.getElementById('btn-logout');

    const tenantAtualBoot = (typeof TENANT !== 'undefined' && TENANT.slug) ? TENANT.slug : 'default';
    if (tenantAtualBoot === 'loja-demonstracao-acheiaki' && !document.getElementById('aki-demo-admin-guia')) {
        const guiaDemo = document.createElement('div');
        guiaDemo.id = 'aki-demo-admin-guia';
        guiaDemo.style.cssText = 'margin:0 0 14px;padding:14px 16px;border-radius:14px;background:linear-gradient(90deg,#ecfdf5,#fff7ed);border:1px solid #86efac;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;';
        guiaDemo.innerHTML = '<div style="flex:1;min-width:240px;">'
            + '<strong style="color:#14532d;font-size:0.98rem;">🎯 Loja Demonstração Interativa (Somente prévia local)</strong><br>'
            + '<span style="font-size:0.86rem;color:#334155;">O cardápio de exemplo é o da lanchonete de demonstração. O que você mudar aqui vale só até recarregar a página e não afeta lojas reais.</span>'
            + '</div>'
            + '<div style="display:flex;gap:8px;flex-wrap:wrap;">'
            + '<button type="button" onclick="var t=document.querySelector(\'#admin-tabs [data-tab=cardapio]\');if(t)t.click();" style="background:#ea580c;color:#fff;border:none;border-radius:9px;padding:8px 12px;font-weight:700;cursor:pointer;font-size:0.84rem;">📸 Testar Produtos</button>'
            + '<a href="' + (window.location.pathname.indexOf('/loja/') !== -1 ? '../../cadastro.html?modo=cadastrar' : 'cadastro.html?modo=cadastrar') + '" style="background:#15803d;color:#fff;border-radius:9px;padding:8px 14px;font-weight:700;text-decoration:none;font-size:0.84rem;display:inline-flex;align-items:center;">Criar minha loja — 30 dias grátis</a>'
            + '</div>';
        const headerEl = document.querySelector('.admin-header');
        if (headerEl && headerEl.parentNode) headerEl.parentNode.insertBefore(guiaDemo, headerEl.nextSibling);
        if (headerEl && !document.getElementById('aki-demo-selo-perm')) {
            const h1 = headerEl.querySelector('h1');
            if (h1) {
                const badgeDemo = document.createElement('span');
                badgeDemo.id = 'aki-demo-selo-perm';
                badgeDemo.style.cssText = 'display:inline-block;margin-left:8px;padding:3px 10px;border-radius:999px;background:#EEF2FF;color:#3730A3;border:1px solid #C7D2FE;font-size:0.75rem;font-weight:800;vertical-align:middle;';
                badgeDemo.textContent = 'Demonstração · Comece pelos 4 botões';
                h1.appendChild(badgeDemo);
            }
        }
    }

    // --- DATA ---
    const dadosSalvosPreview = localStorage.getItem(adminPreviewKey('dados_cardapio_preview'));
    const configSalvaPreview = localStorage.getItem(adminPreviewKey('config_preview'));

    const dadosIniciais = (typeof CARDAPIO_DADOS !== 'undefined') ? CARDAPIO_DADOS : { hamburgueres: [], porcoes: [], bebidas: [], acai: [], combos: [], promocoes: [] };
    const configIniciais = (typeof APP_CONFIG !== 'undefined') ? APP_CONFIG : {};

    function arredondarPreco(valor) {
        const n = Number(String(valor == null ? '' : valor).replace(',', '.'));
        if (!Number.isFinite(n)) return 0;
        return Math.round(n * 100) / 100;
    }

    function precoCampo(valor) {
        const n = arredondarPreco(valor);
        return n > 0 ? n.toFixed(2) : '';
    }

    function arredondarPrecosCardapio(menu) {
        Object.keys(menu || {}).forEach((chave) => {
            if (!Array.isArray(menu[chave])) return;
            menu[chave].forEach((item) => {
                if (!item || typeof item !== 'object') return;
                ['preco', 'precoOriginal'].forEach((campo) => {
                    if (item[campo] === '' || item[campo] == null) return;
                    item[campo] = arredondarPreco(item[campo]);
                });
                ['tamanhos', 'opcionais'].forEach((lista) => {
                    (item[lista] || []).forEach((op) => {
                        if (op && op.preco != null && op.preco !== '') op.preco = arredondarPreco(op.preco);
                    });
                });
                (item.grupos || []).forEach((grupo) => {
                    (grupo.itens || []).forEach((op) => {
                        if (op && op.preco != null && op.preco !== '') op.preco = arredondarPreco(op.preco);
                    });
                });
            });
        });
    }

    const slugAdminBoot = (typeof TENANT !== 'undefined' && TENANT.slug) ? TENANT.slug : 'default';
    const usarPreviewLocal = slugAdminBoot !== 'loja-demonstracao-acheiaki';
    if (!usarPreviewLocal) {
        try {
            localStorage.removeItem(adminPreviewKey('dados_cardapio_preview'));
            localStorage.removeItem(adminPreviewKey('config_preview'));
        } catch (e) { /* segue o cardápio oficial da demonstração */ }
    }
    let dadosLocais = (usarPreviewLocal && dadosSalvosPreview) ? JSON.parse(dadosSalvosPreview) : JSON.parse(JSON.stringify(dadosIniciais));
    arredondarPrecosCardapio(dadosLocais);
    let configLocais = (usarPreviewLocal && configSalvaPreview) ? JSON.parse(configSalvaPreview) : JSON.parse(JSON.stringify(configIniciais));

    // --- INIT ---
    const inputTempoEspera = document.getElementById('input-tempo-espera');
    const inputWhatsApp = document.getElementById('input-whatsapp');
    const inputNomeLoja = document.getElementById('input-nome-loja');
    const inputTenantSlug = document.getElementById('input-tenant-slug');
    const tenantBadge = document.getElementById('tenant-badge');
    const linkVerSite = document.getElementById('link-ver-site');
    const linkKanban = document.getElementById('link-kanban');
    const inputAdminUser = document.getElementById('input-admin-user');
    const inputAdminPass = document.getElementById('input-admin-pass');

    const tenantAtual = (typeof TENANT !== 'undefined') ? TENANT.slug : 'default';
    configLocais.TENANT_SLUG = tenantAtual;

    if (tenantBadge) {
        tenantBadge.textContent = tenantAtual === 'default' ? 'default (loja principal)' : tenantAtual;
    }
    if (inputTenantSlug) {
        inputTenantSlug.value = tenantAtual;
        inputTenantSlug.readOnly = true;
    }
    if (linkVerSite) linkVerSite.href = tenantAtual === 'default' ? 'index.html?tenant=default' : adminPageUrl('index.html');
    if (linkKanban) linkKanban.href = adminPageUrl('painel.html');
    const linkCozinha = document.getElementById('link-cozinha');
    if (linkCozinha) linkCozinha.href = adminPageUrl('cozinha.html');
    const linkMotoboy = document.getElementById('link-motoboy');
    if (linkMotoboy) linkMotoboy.href = adminPageUrl('motoboy.html');

    // --- INIT CONFIG FIELDS ---
    if (chkAltaDemanda) {
        chkAltaDemanda.checked = configLocais.ALTA_DEMANDA || false;
        chkAltaDemanda.addEventListener('change', (e) => {
            configLocais.ALTA_DEMANDA = e.target.checked;
            salvarAlteracoesNoNavegador();
        });
    }

    if (inputTempoEspera) {
        inputTempoEspera.value = configLocais.TEMPO_ESPERA || "60-90 min";
        inputTempoEspera.addEventListener('input', (e) => {
            configLocais.TEMPO_ESPERA = e.target.value;
            salvarAlteracoesNoNavegador();
        });
    }

    if (inputNomeLoja) {
        inputNomeLoja.value = configLocais.NOME_LOJA || '';
        inputNomeLoja.addEventListener('input', (e) => {
            configLocais.NOME_LOJA = e.target.value.trim();
            salvarAlteracoesNoNavegador();
        });
    }

    function atualizarPreviaContatoCliente() {
        const prevLink = document.getElementById('aki-wpp-preview-link');
        const prevBox = document.getElementById('aki-contato-preview-texto');
        const raw = String((inputWhatsApp && inputWhatsApp.value) || configLocais.WHATSAPP_NUMBER || '').replace(/\D/g, '');
        const norm = raw.length >= 10 ? (raw.startsWith('55') ? raw : ('55' + raw)) : '';
        if (prevLink) {
            prevLink.textContent = norm ? ('Os pedidos e dúvidas vão abrir em: wa.me/' + norm) : 'Digite DDD + número para ativar os pedidos no WhatsApp.';
        }
        if (prevBox) {
            const tempo = (inputTempoEspera && inputTempoEspera.value) || configLocais.TEMPO_ESPERA || '35-50 min';
            const pags = configLocais.PAGAMENTOS || {};
            const formas = [];
            if (pags.pix !== false) formas.push('PIX' + (pags.chave_pix ? ' (' + pags.chave_pix + ')' : ''));
            if (pags.credito !== false) formas.push('Crédito');
            if (pags.debito !== false) formas.push('Débito');
            if (pags.dinheiro !== false) formas.push('Dinheiro');
            prevBox.innerHTML = '<strong>WhatsApp destino:</strong> ' + (norm ? '+' + norm : '<em>Não configurado</em>')
                + ' · <strong>Prazo exibido:</strong> ' + tempo
                + '<br><strong>Pagamentos exibidos na loja:</strong> ' + (formas.join(', ') || 'Definir em Pagamentos')
                + '<br><span style="color:#14532D;">Obs.: Alterações neste número passam a valer para todos os pedidos após salvar e podem ser testadas com o botão "Enviar mensagem de teste".</span>';
        }
    }

    if (inputWhatsApp) {
        inputWhatsApp.value = configLocais.WHATSAPP_NUMBER || "";
        let timerWppConfirm = null;
        inputWhatsApp.addEventListener('input', (e) => {
            // Trava: Apenas números
            let val = e.target.value.replace(/\D/g, '');
            if (val.length > 13) val = val.slice(0, 13);
            e.target.value = val;
            configLocais.WHATSAPP_NUMBER = val;
            salvarAlteracoesNoNavegador();
            atualizarPreviaContatoCliente();
            clearTimeout(timerWppConfirm);
            if (val.length >= 10) {
                timerWppConfirm = setTimeout(() => {
                    showToast('Número ajustado para +' + (val.startsWith('55') ? val : ('55' + val)) + '. Use "Enviar mensagem de teste" para validar!', 'info');
                }, 900);
            }
        });
        atualizarPreviaContatoCliente();
    }

    // --- DIAS FECHADO E HORÁRIOS ---
    if (!configLocais.HORARIOS) configLocais.HORARIOS = {};
    if (!configLocais.HORARIOS.FECHADO) configLocais.HORARIOS.FECHADO = [];
    if (!configLocais.HORARIOS.SEMANA) configLocais.HORARIOS.SEMANA = { inicio: "18:00", fim: "23:30" };
    if (!configLocais.HORARIOS.FIM_DE_SEMANA) configLocais.HORARIOS.FIM_DE_SEMANA = { inicio: "18:00", fim: "00:00" };

    const inputHsIni = document.getElementById('input-horario-semana-inicio');
    const inputHsFim = document.getElementById('input-horario-semana-fim');
    const inputHfdsIni = document.getElementById('input-horario-fds-inicio');
    const inputHfdsFim = document.getElementById('input-horario-fds-fim');

    function formatTimeVal(val, defaultVal) {
        if (val === undefined || val === null) return defaultVal;
        if (typeof val === 'number') return (val < 10 ? '0' + val : val) + ':00';
        return val;
    }

    if (inputHsIni) {
        inputHsIni.value = formatTimeVal(configLocais.HORARIOS.SEMANA.inicio, "18:00");
        inputHsIni.addEventListener('change', (e) => {
            configLocais.HORARIOS.SEMANA.inicio = e.target.value;
            salvarAlteracoesNoNavegador();
        });
    }
    if (inputHsFim) {
        inputHsFim.value = formatTimeVal(configLocais.HORARIOS.SEMANA.fim, "23:30");
        inputHsFim.addEventListener('change', (e) => {
            configLocais.HORARIOS.SEMANA.fim = e.target.value;
            salvarAlteracoesNoNavegador();
        });
    }
    if (inputHfdsIni) {
        inputHfdsIni.value = formatTimeVal(configLocais.HORARIOS.FIM_DE_SEMANA.inicio, "18:00");
        inputHfdsIni.addEventListener('change', (e) => {
            configLocais.HORARIOS.FIM_DE_SEMANA.inicio = e.target.value;
            salvarAlteracoesNoNavegador();
        });
    }
    if (inputHfdsFim) {
        inputHfdsFim.value = formatTimeVal(configLocais.HORARIOS.FIM_DE_SEMANA.fim, "00:00");
        inputHfdsFim.addEventListener('change', (e) => {
            configLocais.HORARIOS.FIM_DE_SEMANA.fim = e.target.value;
            salvarAlteracoesNoNavegador();
        });
    }

    const chksDiasFechado = document.querySelectorAll('.chk-dia-fechado');
    if (chksDiasFechado.length > 0) {
        chksDiasFechado.forEach(chk => {
            const dia = parseInt(chk.value);
            // Marca se já estiver na config
            if (configLocais.HORARIOS.FECHADO.includes(dia)) {
                chk.checked = true;
                chk.parentElement.style.background = '#fee2e2'; // Vermelho claro p/ fechado
            }

            chk.addEventListener('change', (e) => {
                const diaVal = parseInt(e.target.value);
                if (e.target.checked) {
                    if (!configLocais.HORARIOS.FECHADO.includes(diaVal)) {
                        configLocais.HORARIOS.FECHADO.push(diaVal);
                    }
                    e.target.parentElement.style.background = '#fee2e2';
                } else {
                    configLocais.HORARIOS.FECHADO = configLocais.HORARIOS.FECHADO.filter(d => d !== diaVal);
                    e.target.parentElement.style.background = '#f3f4f6';
                }
                salvarAlteracoesNoNavegador();
            });
        });
    }

    const credenciaisAtuais = {
        user: sessionStorage.getItem('admin_user') || '',
        pass: sessionStorage.getItem('admin_pass') || ''
    };
    if (inputAdminUser) inputAdminUser.value = credenciaisAtuais.user;
    if (inputAdminPass) inputAdminPass.value = '';

    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            sessionStorage.removeItem('admin_logado');
            sessionStorage.removeItem('admin_user');
            sessionStorage.removeItem('admin_pass');
            window.location.href = tenantAtual === 'default' ? 'marketplace.html' : adminPageUrl('index.html');
        });
    }

    const btnVerSite = document.getElementById('btn-ver-site');
    if (btnVerSite) {
        btnVerSite.addEventListener('click', () => {
            window.open(tenantAtual === 'default' ? 'index.html?tenant=default' : adminPageUrl('index.html'), '_blank');
        });
    }

    // Botão Resetar Preview (Novo)
    const btnResetPreview = document.createElement('button');
    btnResetPreview.innerText = "Desfazer o que ainda não foi salvo";
    btnResetPreview.className = "btn-mini btn-delete";
    btnResetPreview.style.marginTop = "10px";
    btnResetPreview.onclick = () => {
        if (confirm("Isso apagará suas edições temporárias e voltará ao que está no arquivo original. Confirmar?")) {
            localStorage.removeItem(adminPreviewKey('dados_cardapio_preview'));
            localStorage.removeItem(adminPreviewKey('config_preview'));
            gravarEstadoAdminUi();
            location.reload();
        }
    };
    document.querySelector('.admin-header > div').appendChild(btnResetPreview);


    // --- TOAST FUNCTION ---
    function showToast(msg, type = 'success') {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.style.cssText = "position: fixed; top: 20px; right: 20px; z-index: 9999; display: flex; flex-direction: column; gap: 10px;";
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.innerText = msg;
        toast.style.cssText = `
            background: ${type === 'error' ? '#ef4444' : (type === 'warning' ? '#f59e0b' : '#10b981')};
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
            font-family: 'Roboto', sans-serif;
            font-weight: 500;
            opacity: 0;
            transform: translateX(100%);
            transition: all 0.3s ease;
        `;
        container.appendChild(toast);

        // Animate in
        requestAnimationFrame(() => {
            toast.style.opacity = '1';
            toast.style.transform = 'translateX(0)';
        });

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    function chaveEstadoAdminUi() {
        return (typeof TENANT !== 'undefined' && TENANT.storageKey)
            ? TENANT.storageKey('admin_ui')
            : 'admin_ui';
    }

    function gravarEstadoAdminUi() {
        try {
            const btn = document.querySelector('#admin-tabs button.ativo');
            const tab = btn ? btn.dataset.tab : 'identidade';
            let foco = '';
            if (tab === 'cardapio') {
                const pratos = document.getElementById('secao-pratos-precos');
                if (pratos && pratos.getBoundingClientRect().top < window.innerHeight * 0.5) {
                    foco = '#secao-pratos-precos';
                }
            }
            sessionStorage.setItem(chaveEstadoAdminUi(), JSON.stringify({
                tab,
                scroll: window.scrollY || 0,
                foco
            }));
        } catch (e) { /* sessionStorage */ }
    }

    function restaurarEstadoAdminUi() {
        try {
            const params = new URLSearchParams(window.location.search);
            if (params.get('tab')) return;
            const raw = sessionStorage.getItem(chaveEstadoAdminUi());
            if (!raw) return;
            const st = JSON.parse(raw);
            if (st.tab && typeof window.__pzAtivarAbaAdmin === 'function') {
                window.__pzAtivarAbaAdmin(st.tab);
            }
            if (st.scroll) {
                requestAnimationFrame(() => {
                    window.scrollTo(0, Number(st.scroll) || 0);
                });
            }
            if (st.foco) {
                const alvo = document.querySelector(st.foco);
                if (alvo) alvo.scrollIntoView({ block: 'start' });
            }
        } catch (e) { /* ignore */ }
    }

    window.gravarEstadoAdminUi = gravarEstadoAdminUi;
    window.restaurarEstadoAdminUi = restaurarEstadoAdminUi;

    // --- SYNC FUNCTION ---
    function salvarAlteracoesNoNavegador() {
        configLocais.TENANT_SLUG = tenantAtual;
        localStorage.setItem(adminPreviewKey('dados_cardapio_preview'), JSON.stringify(dadosLocais));
        localStorage.setItem(adminPreviewKey('config_preview'), JSON.stringify(configLocais));

        // Atualiza campos de exportação manual
        const rawCardapio = document.getElementById('raw-cardapio');
        const rawConfig = document.getElementById('raw-config');
        if (rawCardapio) rawCardapio.value = `const CARDAPIO_DADOS = ${JSON.stringify(dadosLocais, null, 4)};`;
        if (rawConfig) rawConfig.value = `const APP_CONFIG = ${JSON.stringify(configLocais, null, 4)};`;

        // Visualmente Feedback
        const btn = document.getElementById('btn-gerar-arquivo');
        if (btn) {
            btn.innerHTML = '<i class="fa-solid fa-save"></i> Salvar agora';
            btn.style.backgroundColor = '#eab308'; // Amarelo alerta
        }
        if (typeof window.__akiAtualizarChecklist === 'function') {
            window.__akiAtualizarChecklist();
        }
        if (typeof atualizarPreviaContatoCliente === 'function') {
            atualizarPreviaContatoCliente();
        }
    }


    // --- RENDER ---
    function renderizarEditor() {
        if (!listaEditor) return;
        listaEditor.innerHTML = '';

        // 1. Promoções (Combos do Dia)
        const sectionPromos = document.createElement('div');
        sectionPromos.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center;">
            <h4 style="margin: 20px 0 10px; color: #f97136; text-transform: uppercase; font-size: 0.9em;">Promoções / Combos do Dia</h4>
            <button onclick="adicionarPromocao()" class="btn-mini btn-edit" style="height:fit-content;">+ Nova Promoção</button>
        </div>`;
        listaEditor.appendChild(sectionPromos);

        const divPromosList = document.createElement('div');
        divPromosList.id = 'lista-promocoes-editor';
        listaEditor.appendChild(divPromosList);

        if (dadosLocais.promocoes) {
            dadosLocais.promocoes.forEach((item, index) => {
                const row = createItemRow('promocoes', item, index, true);
                divPromosList.appendChild(row);
            });
        }

        // 2. Outras Categorias
        const labelsCategorias = {
            'hamburgueres': '🍔 Hambúrgueres',
            'porcoes': '🍟 Porções',
            'bebidas': '🥤 Bebidas',
            'acai': '🫐 Açaís',
            'combos': '📦 Combos'
        };

        const chavesCategorias = Object.keys((configLocais && configLocais.CATEGORIAS) || {}).filter((cat) => cat !== 'promocoes');
        Object.keys(dadosLocais).forEach((cat) => {
            if (cat !== 'promocoes' && Array.isArray(dadosLocais[cat]) && chavesCategorias.indexOf(cat) === -1) chavesCategorias.push(cat);
        });
        chavesCategorias.forEach(cat => {
            const sectionCat = document.createElement('div');
            const meta = (configLocais.CATEGORIAS || {})[cat] || {};
            const label = (meta.emoji ? meta.emoji + ' ' : '') + (meta.nome || labelsCategorias[cat] || cat);
            const itensCat = Array.isArray(dadosLocais[cat]) ? dadosLocais[cat] : [];
            const qtdAtivosCat = itensCat.filter((it) => it && it.ativo !== false).length;
            const todosAtivos = itensCat.length > 0 && qtdAtivosCat === itensCat.length;
            sectionCat.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <h4 style="margin: 20px 0 10px; color: #f97136; text-transform: uppercase; font-size: 0.9em;">${label}</h4>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                    ${itensCat.length ? `<button type="button" onclick="window.alternarMassaCategoria('${cat}')" class="btn-mini" style="background:${todosAtivos ? '#FEF3C7' : '#DCFCE7'};color:#0F172A;height:fit-content;">${todosAtivos ? 'Pausar todos (' + itensCat.length + ')' : 'Ativar todos (' + itensCat.length + ')'}</button>` : ''}
                    <button onclick="window.adicionarItem('${cat}')" class="btn-mini btn-edit" style="height:fit-content;">+ Novo Item</button>
                </div>
            </div>`;
            listaEditor.appendChild(sectionCat);

            if (dadosLocais[cat]) {
                dadosLocais[cat].forEach((item, index) => {
                    listaEditor.appendChild(createItemRow(cat, item, index, false));
                });
            }
        });
        if (typeof window.__akiAtualizarChecklist === 'function') window.__akiAtualizarChecklist();
    }

    function createItemRow(category, item, index, isPromo) {
        const row = document.createElement('div');
        row.className = 'item-row';
        row.style.alignItems = "flex-start";

        const safeVal = (val) => val || '';

        let extraFieldsHtml = '';
        let deleteBtnHtml = '';
        let imageControlHtml = '';

        const previewSrc = safeVal(item.imagem) || 'assets/images/placeholder-logo.svg';
        const isBase64 = item.imagem && item.imagem.startsWith('data:');
        const valImagem = (isBase64 ? '' : safeVal(item.imagem)).replace(/"/g, '&quot;');
        imageControlHtml = `
                <label for="upload-${category}-${index}" class="btn-foto-produto" title="Enviar foto do celular ou computador">
                    <i class="fa-solid fa-camera"></i> Enviar foto
                </label>
                <input type="file" id="upload-${category}-${index}" accept="image/*" capture="environment" style="display:none;" onchange="window.uploadImagem('${category}', ${index}, this)">
                <input type="text" value="${valImagem}" style="width:100%; font-size:0.95rem; padding:10px; border:2px solid #d1d5db; border-radius:10px; box-sizing:border-box;" onchange="window.atualizarItem('${category}', ${index}, 'imagem', this.value); window.__pzRenderEditor && window.__pzRenderEditor();" placeholder="ou cole link https://...">
        `;

        if (isPromo) {
            extraFieldsHtml = `
                <textarea placeholder="Descrição da Promoção" style="width:100%; margin-bottom:5px; font-size:0.85em; resize:vertical; height:60px;" onchange="window.atualizarItem('${category}', ${index}, 'descricao', this.value)">${safeVal(item.descricao)}</textarea>
                <div style="display:flex; gap:10px;">
                     <input type="number" step="0.01" min="0" inputmode="decimal" placeholder="Preço Original (R$)" value="${precoCampo(item.precoOriginal)}" style="width: 120px; padding: 5px; border: 1px solid #ddd; border-radius: 4px; font-size:0.8em;" onchange="window.atualizarItem('${category}', ${index}, 'precoOriginal', this.value)" title="Preço 'De'">
                </div>
                <div style="margin-top:5px;">
                    <label style="font-size:0.8em;"><input type="checkbox" ${item.ativo !== false ? 'checked' : ''} onchange="window.atualizarItem('${category}', ${index}, 'ativo', this.checked)"> Ativo no Site</label>
                </div>
            `;
        } else {
            // Descrição simples para itens comuns + botão 1-clique Otimizador IA
            extraFieldsHtml = `
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:5px;">
                    <input type="text" data-desc-input="${category}:${index}" value="${safeVal(item.descricao)}" placeholder="Descrição do item (detalhes, cor, marca ou ingredientes)" style="flex:1 1 200px; min-width:0; border:1px solid #eee; padding:6px; color:#666; font-size:0.9em;" onchange="window.atualizarItem('${category}', ${index}, 'descricao', this.value)">
                    <button type="button" class="btn-mini" style="background:#f5f3ff;color:#5b21b6;border:1px solid #ddd6fe;font-weight:700;min-height:36px;padding:6px 10px;" onclick="window.melhorarDescricaoIA && window.melhorarDescricaoIA('${category}', ${index}, this)">✨ Melhorar descrição (IA)</button>
                </div>
            `;
        }

        const gruposTexto = (item.grupos && item.grupos.length)
            ? item.grupos.map((g) => '# ' + (g.nome || 'Complementos') + '|' + (g.min || 0) + '|' + (g.max || 1) + '\n' + (g.itens || []).map((op) => op.nome + '|' + (op.preco || 0)).join('\n')).join('\n')
            : (item.opcionais || []).map((op) => op.nome + '|' + (op.preco || 0)).join('\n');
        const tamanhosTexto = (item.tamanhos || []).map((t) => t.nome + '|' + (t.preco || 0)).join('\n');
        const temAvancado = Boolean(gruposTexto || tamanhosTexto || Number(item.peso || 0) > 0);
        extraFieldsHtml += `
            <details ${temAvancado ? 'open' : ''} style="margin-top:6px; border:1px dashed #cbd5e1; border-radius:8px; padding:6px 10px; background:#f8fafc;">
                <summary style="cursor:pointer; font-size:0.84em; font-weight:700; color:#475569;">⚙️ Variações, tamanhos, cores ou opcionais</summary>
                <div style="margin-top:6px;">
                    <textarea placeholder="Ex.: # Cor ou Sabor|1|1&#10;Preto|0&#10;# Adicionais|0|2&#10;Garantia Estendida|15" style="width:100%; font-size:0.8em; height:68px;" onchange="window.atualizarGrupos('${category}', ${index}, this.value)">${gruposTexto}</textarea>
                    <textarea placeholder="Tamanhos / variações de preço (ex.: P|69.90&#10;M|69.90)" style="width:100%; margin-top:6px; font-size:0.8em; height:48px;" onchange="window.atualizarTamanhos('${category}', ${index}, this.value)">${tamanhosTexto}</textarea>
                    <label style="display:inline-block; margin-top:6px; font-size:0.8em;">Peso para frete (g) <input type="number" value="${item.peso || 0}" style="width:80px;" onchange="window.atualizarItem('${category}', ${index}, 'peso', this.value)"></label>
                </div>
            </details>
            <div style="display:flex; gap:12px; align-items:center; margin-top:6px; flex-wrap:wrap;">
                <label style="font-size:0.8em;"><input type="checkbox" ${item.destaque ? 'checked' : ''} onchange="window.atualizarItem('${category}', ${index}, 'destaque', this.checked)"> Destaque</label>
                <label style="font-size:0.8em;"><input type="checkbox" ${item.ativo !== false ? 'checked' : ''} onchange="window.atualizarItem('${category}', ${index}, 'ativo', this.checked)"> Ativo</label>
                <label style="font-size:0.82em;background:${item.esgotado ? '#fee2e2' : '#f1f5f9'};color:${item.esgotado ? '#991b1b' : '#334155'};padding:4px 9px;border-radius:999px;font-weight:700;cursor:pointer;"><input type="checkbox" ${item.esgotado ? 'checked' : ''} onchange="window.atualizarItem('${category}', ${index}, 'esgotado', this.checked); window.__pzToggleEsgotadoServidor && window.__pzToggleEsgotadoServidor('${String(item.id || '')}', this.checked);"> ${item.esgotado ? 'ESGOTADO HOJE' : 'Marcar Esgotado'}</label>
            </div>`;

        // Botão de duplicar e excluir para todos
        const semPrecoBadge = Number(item.preco || 0) <= 0 ? '<span style="background:#FEF3C7;color:#92400E;font-size:0.74rem;font-weight:700;padding:2px 8px;border-radius:999px;">⚠️ Sem preço</span>' : '';
        const semFotoBadge = (!item.imagem || String(item.imagem).includes('placeholder-logo.svg')) ? '<span style="background:#F1F5F9;color:#475569;font-size:0.74rem;font-weight:700;padding:2px 8px;border-radius:999px;">📷 Sem foto</span>' : '';
        deleteBtnHtml = `<button type="button" class="btn-mini" style="background:#EEF2FF;color:#4338CA;margin-right:6px;" onclick="window.duplicarItem('${category}', ${index})" title="Duplicar item"><i class="fa-regular fa-copy"></i></button><button type="button" class="btn-mini btn-delete" onclick="window.removerItem('${category}', ${index})" title="Apagar Item"><i class="fa-solid fa-trash"></i></button>`;

        row.innerHTML = `
            <div class="produto-foto-col" style="width:140px;">
                <img src="${previewSrc.replace(/"/g, '&quot;')}" class="item-img" alt="Foto do produto" onerror="this.onerror=null;this.src='assets/images/placeholder-logo.svg'">
                ${imageControlHtml}
            </div>
            <div class="item-details" style="margin-left: 15px;">
                <input type="text" value="${item.nome}" placeholder="Nome do Produto" style="font-weight: bold; border:1px solid #eee; padding:5px; width: 100%; margin-bottom: 5px;" onchange="window.atualizarItem('${category}', ${index}, 'nome', this.value)">
                ${(semPrecoBadge || semFotoBadge) ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:5px;">${semPrecoBadge}${semFotoBadge}</div>` : ''}
                ${extraFieldsHtml}
                <div style="display:flex; gap: 10px; align-items:center; margin-top: 5px;">
                    <span style="color:#888; font-size:0.9em;">R$</span>
                    <input type="number" step="0.01" min="0" inputmode="decimal" value="${precoCampo(item.preco)}" style="width: 96px; padding: 5px; border: 1px solid #ddd; border-radius: 4px;" onchange="window.atualizarItem('${category}', ${index}, 'preco', this.value)">
                </div>
            </div>
            <div class="item-actions">
                ${deleteBtnHtml}
            </div>
        `;
        return row;
    }

    // --- GLOBAL SCOPE FUNCTIONS ---
    async function enviarFotoServidor(dataUrl, imagemAnterior) {
        const saveUrl = (typeof TENANT !== 'undefined' && TENANT.apiUrl)
            ? TENANT.apiUrl('upload_produto_imagem.php')
            : 'upload_produto_imagem.php';
        const res = await fetch(saveUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                auth: { user: credenciaisAtuais.user, pass: credenciaisAtuais.pass },
                tenant: tenantAtual,
                imagem: dataUrl,
                imagem_anterior: imagemAnterior || ''
            })
        });
        const result = await res.json().catch(() => ({}));
        if (!res.ok || !result.success) {
            throw new Error(result.message || 'Não foi possível enviar a foto.');
        }
        return result.url;
    }

    window.melhorarDescricaoIA = async function (cat, index, btnEl) {
        const item = (dadosLocais[cat] && dadosLocais[cat][index]) || null;
        if (!item) return;
        const nome = (item.nome || '').trim();
        if (!nome) {
            showToast('Digite primeiro o nome do produto.', 'error');
            return;
        }
        const origHtml = btnEl ? btnEl.innerHTML : '';
        if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Gerando...'; }
        try {
            const urlAg = (typeof TENANT !== 'undefined' && TENANT.apiUrl)
                ? TENANT.apiUrl('agente_api.php?action=melhorar_descricao')
                : 'agente_api.php?action=melhorar_descricao';
            const r = await fetch(urlAg, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    auth: { user: sessionStorage.getItem('admin_user') || '', pass: sessionStorage.getItem('admin_pass') || '' },
                    nome: nome,
                    categoria: cat,
                    preco: item.preco || 0,
                    descricao: item.descricao || ''
                })
            });
            const d = await r.json();
            if (d && d.codigo_erro === 'upgrade_plano') {
                showToast(d.message || 'Recurso exclusivo do Plano Scale IA (R$ 169,90/mês).', 'error');
                const abaConta = document.querySelector('#admin-tabs [data-tab="conta"]');
                if (abaConta) abaConta.click();
                return;
            }
            if (d && d.success && d.descricao_sugerida) {
                dadosLocais[cat][index].descricao = d.descricao_sugerida;
                const inp = document.querySelector('[data-desc-input="' + cat + ':' + index + '"]');
                if (inp) inp.value = d.descricao_sugerida;
                salvarAlteracoesNoNavegador();
                showToast('Descrição melhorada pela IA! Toque em Salvar para publicar.', 'success');
            } else {
                showToast((d && d.message) || 'Não foi possível gerar descrição agora.', 'error');
            }
        } catch (e) {
            showToast('Erro de conexão com a IA.', 'error');
        } finally {
            if (btnEl) { btnEl.disabled = false; btnEl.innerHTML = origHtml; }
        }
    };

    (function initExpressChecklist() {
        const box = document.getElementById('aki-express-checklist');
        if (!box) return;
        const slugAtual = (typeof TENANT !== 'undefined') ? TENANT.slug : 'default';
        const chaveOk = 'aki_express_ok_' + slugAtual;
        const chaveLinkCopiado = 'aki_express_link_' + slugAtual;
        if (localStorage.getItem(chaveOk) === '1') return;
        const linkCurto = window.location.origin + (slugAtual === 'default' ? '/index.html' : ('/loja/' + encodeURIComponent(slugAtual) + '/'));
        const prev = document.getElementById('aki-exp-link-preview');
        if (prev) prev.textContent = linkCurto.replace(/^https?:\/\//, '');
        box.hidden = false;

        function itemTemPreco(item) {
            if (!item || typeof item !== 'object') return false;
            if (arredondarPreco(item.preco) > 0) return true;
            const listasPreco = [];
            if (Array.isArray(item.tamanhos)) listasPreco.push(item.tamanhos);
            if (Array.isArray(item.opcionais)) listasPreco.push(item.opcionais);
            if (Array.isArray(item.grupos)) {
                item.grupos.forEach((grupo) => {
                    if (grupo && Array.isArray(grupo.itens)) listasPreco.push(grupo.itens);
                });
            }
            return listasPreco.some((lista) => lista.some((op) => op && arredondarPreco(op.preco) > 0));
        }

        function atualizarProgresso5Passos() {
            const totalListados = Object.keys(dadosLocais || {}).reduce((acc, k) => {
                const arr = Array.isArray(dadosLocais[k]) ? dadosLocais[k] : [];
                return acc + arr.filter((it) => it).length;
            }, 0);
            const totalComPreco = Object.keys(dadosLocais || {}).reduce((acc, k) => {
                const arr = Array.isArray(dadosLocais[k]) ? dadosLocais[k] : [];
                return acc + arr.filter((it) => itemTemPreco(it)).length;
            }, 0);
            const hors = configLocais.HORARIOS || {};
            const temHorarioAtivo = Object.keys(hors).some((k) => /^\d$/.test(k) && hors[k] && hors[k].ativo)
                || Boolean((hors.TEXTO || configLocais.HORARIO || '').trim());
            const numWpp = String((inputWhatsApp && inputWhatsApp.value) || configLocais.WHATSAPP_NUMBER || configLocais.WHATSAPP || '').replace(/\D/g, '');
            const pags = configLocais.PAGAMENTOS || {};
            const temPag = Boolean((pags.chave_pix || configLocais.CHAVE_PIX || '').trim() || pags.pix || pags.credito || pags.debito || pags.dinheiro || (Array.isArray(configLocais.FORMAS_PAGAMENTO) && configLocais.FORMAS_PAGAMENTO.length));
            const p1 = totalComPreco >= 3;
            const p2 = temHorarioAtivo;
            const p3 = numWpp.length >= 10;
            const p4 = temPag;
            const p5 = localStorage.getItem(chaveLinkCopiado) === '1';
            const checks = [p1, p2, p3, p4, p5];
            const feitos = checks.filter(Boolean).length;
            checks.forEach((ok, idx) => {
                const stepEl = document.getElementById('aki-onb-step-' + (idx + 1));
                const icoEl = document.getElementById('aki-onb-ico-' + (idx + 1));
                if (stepEl) stepEl.style.borderColor = ok ? '#22C55E' : '#C7D2FE';
                if (icoEl) icoEl.textContent = ok ? '✅' : ((idx + 1) + '.');
            });
            const prodCnt = document.getElementById('aki-onb-prod-cnt');
            if (prodCnt) {
                prodCnt.textContent = totalListados + ' produto(s) cadastrado(s)'
                    + (p1 ? '.' : (' — faltam ' + Math.max(1, 3 - totalComPreco) + ' com preço, ou peça a montagem em 24h.'));
            }
            const txt = document.getElementById('aki-onb-progresso-txt');
            const bar = document.getElementById('aki-onb-progresso-bar');
            if (txt) txt.textContent = feitos + ' de 5 concluídos' + (feitos === 5 ? ' 🎉 Loja pronta para receber pedidos!' : '');
            if (bar) bar.style.width = Math.round((feitos / 5) * 100) + '%';
        }
        window.__akiAtualizarChecklist = atualizarProgresso5Passos;
        if (!window.__akiChecklistStoreReadyListener) {
            window.__akiChecklistStoreReadyListener = true;
            window.addEventListener('pedidozap:store-ready', () => {
                if (typeof window.__akiAtualizarChecklist === 'function') window.__akiAtualizarChecklist();
            });
        }
        atualizarProgresso5Passos();

        const bDisp = document.getElementById('aki-express-dispensar');
        const stepsGrid = document.getElementById('aki-onb-steps-grid');
        if (bDisp && stepsGrid) {
            bDisp.addEventListener('click', () => {
                const oculto = stepsGrid.style.display === 'none';
                stepsGrid.style.display = oculto ? 'grid' : 'none';
                bDisp.textContent = oculto ? 'Minimizar' : 'Mostrar 5 passos';
            });
        }

        const bZap = document.getElementById('aki-exp-wpp');
        if (bZap) bZap.addEventListener('click', () => {
            const t = document.querySelector('#admin-tabs [data-tab="contato"]');
            if (t) { t.click(); t.scrollIntoView({ behavior: 'smooth' }); }
        });
        const bTestWpp = document.getElementById('aki-btn-testar-wpp');
        if (bTestWpp) bTestWpp.addEventListener('click', () => {
            const num = String((inputWhatsApp && inputWhatsApp.value) || configLocais.WHATSAPP_NUMBER || configLocais.WHATSAPP || '').replace(/\D/g, '');
            if (num.length < 10) {
                showToast('Informe um WhatsApp válido com DDD antes de testar.', 'error');
                return;
            }
            const norm = num.startsWith('55') ? num : ('55' + num);
            if (!confirm('Confirmar envio de mensagem de teste para +' + norm + '?')) return;
            window.open('https://wa.me/' + norm + '?text=' + encodeURIComponent('✅ Teste de recebimento do seu painel AcheIAki! Se esta mensagem chegou, seu número está configurado corretamente.'), '_blank', 'noopener');
        });
        const bCop = document.getElementById('aki-exp-copiar');
        if (bCop) bCop.addEventListener('click', () => {
            localStorage.setItem(chaveLinkCopiado, '1');
            atualizarProgresso5Passos();
            const finalizarCopia = () => {
                const orig = bCop.textContent;
                bCop.textContent = '✓ Link copiado!';
                setTimeout(() => { bCop.textContent = orig; }, 2200);
                showToast('Link da loja copiado: ' + linkCurto, 'success');
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(linkCurto).then(finalizarCopia).catch(() => {
                    const ta = document.createElement('textarea');
                    ta.value = linkCurto; ta.style.position = 'fixed'; ta.style.opacity = '0';
                    document.body.appendChild(ta); ta.select();
                    try { document.execCommand('copy'); finalizarCopia(); } catch (e) { prompt('Copie o link:', linkCurto); }
                    document.body.removeChild(ta);
                });
            } else {
                const ta = document.createElement('textarea');
                ta.value = linkCurto; ta.style.position = 'fixed'; ta.style.opacity = '0';
                document.body.appendChild(ta); ta.select();
                try { document.execCommand('copy'); finalizarCopia(); } catch (e) { prompt('Copie o link:', linkCurto); }
                document.body.removeChild(ta);
            }
        });
    })();

    window.uploadImagem = function (cat, index, input) {
        if (!input.files || !input.files[0]) return;
        const file = input.files[0];
        const label = input.parentElement && input.parentElement.querySelector('.btn-foto-produto');
        if (label) {
            label.disabled = true;
            label.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando...';
        }
        const reader = new FileReader();
        reader.onload = function (e) {
            const img = new Image();
            img.src = e.target.result;
            img.onload = async function () {
                const canvas = document.createElement('canvas');
                const ctx2 = canvas.getContext('2d');
                const MAX_WIDTH = 1200;
                let width = img.width;
                let height = img.height;
                if (width > MAX_WIDTH) {
                    height *= MAX_WIDTH / width;
                    width = MAX_WIDTH;
                }
                canvas.width = width;
                canvas.height = height;
                ctx2.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
                const imagemAnterior = (dadosLocais[cat][index] && dadosLocais[cat][index].imagem) || '';
                try {
                    const urlFinal = await enviarFotoServidor(dataUrl, imagemAnterior);
                    dadosLocais[cat][index].imagem = urlFinal;
                    salvarAlteracoesNoNavegador();
                    gravarEstadoAdminUi();
                    renderizarEditor();
                    showToast('Foto do item atualizada. Toque em Salvar para publicar na loja.', 'success');
                } catch (err) {
                    showToast(err.message || 'Erro ao processar a foto.', 'error');
                } finally {
                    if (label) {
                        label.disabled = false;
                        label.innerHTML = '<i class="fa-solid fa-camera"></i> Enviar foto';
                    }
                    input.value = '';
                }
            };
        };
        reader.readAsDataURL(file);
    };

    window.atualizarItem = function (cat, index, field, value) {
        if (field === 'preco' || field === 'precoOriginal') {
            value = (value !== '' && value !== null && typeof value !== 'boolean') ? arredondarPreco(value) : value;
        } else if (field === 'peso') {
            value = (value !== '' && value !== null && typeof value !== 'boolean') ? parseFloat(value) : value;
        }
        dadosLocais[cat][index][field] = value;
        salvarAlteracoesNoNavegador();
    };

    window.atualizarGrupos = function (cat, index, texto) {
        const grupos = [];
        let atual = null;
        String(texto || '').split('\n').forEach((linha) => {
            const t = linha.trim();
            if (!t) return;
            if (t.charAt(0) === '#') {
                const cabeca = t.replace(/^#\s*/, '').split('|');
                atual = {
                    nome: (cabeca[0] || 'Complementos').trim(),
                    min: parseInt(cabeca[1], 10) || 0,
                    max: parseInt(cabeca[2], 10) || 20,
                    itens: []
                };
                grupos.push(atual);
                return;
            }
            if (!atual) {
                atual = { nome: 'Complementos', min: 0, max: 20, itens: [] };
                grupos.push(atual);
            }
            const partes = t.split('|');
            atual.itens.push({
                nome: (partes[0] || '').trim(),
                preco: parseFloat(String(partes[1] || '0').replace(',', '.')) || 0
            });
        });
        dadosLocais[cat][index].grupos = grupos;
        dadosLocais[cat][index].opcionais = grupos.reduce((acc, g) => acc.concat(g.itens), []);
        salvarAlteracoesNoNavegador();
    };

    window.atualizarTamanhos = function (cat, index, texto) {
        dadosLocais[cat][index].tamanhos = String(texto || '').split('\n').map((linha) => linha.trim()).filter(Boolean).map((linha) => {
            const partes = linha.split('|');
            return { nome: (partes[0] || '').trim(), preco: parseFloat(String(partes[1] || '0').replace(',', '.')) || 0 };
        }).filter((t) => t.nome);
        salvarAlteracoesNoNavegador();
    };

    window.alternarMassaCategoria = function (cat) {
        const arr = Array.isArray(dadosLocais[cat]) ? dadosLocais[cat] : [];
        if (!arr.length) return;
        const todosAtivos = arr.every((it) => it && it.ativo !== false);
        arr.forEach((it) => {
            if (it) it.ativo = !todosAtivos;
        });
        salvarAlteracoesNoNavegador();
        renderizarEditor();
        showToast(!todosAtivos ? ('Todos os itens de ' + cat + ' foram ativados.') : ('Categoria ' + cat + ' pausada temporariamente.'), 'success');
    };

    window.duplicarItem = function (cat, index) {
        const orig = dadosLocais[cat] && dadosLocais[cat][index];
        if (!orig) return;
        const copia = JSON.parse(JSON.stringify(orig));
        copia.id = Date.now();
        copia.nome = (copia.nome || 'Item') + ' (cópia)';
        dadosLocais[cat].splice(index + 1, 0, copia);
        salvarAlteracoesNoNavegador();
        renderizarEditor();
        showToast('Item duplicado! Ajuste nome ou preço e toque em Salvar.', 'success');
    };

    window.removerItem = function (cat, index) {
        if (confirm('Tem certeza que deseja apagar este item permanentemente?')) {
            dadosLocais[cat].splice(index, 1);
            salvarAlteracoesNoNavegador();
            renderizarEditor();
            showToast('Item removido. Toque em Salvar para liberar a foto antiga no servidor.', 'success');
        }
    };

    window.adicionarPromocao = function () {
        const novaPromo = {
            id: Date.now(),
            nome: "Novo Combo",
            descricao: "Descreva o combo aqui",
            preco: 0.00,
            precoOriginal: 0.00,
            imagem: "assets/images/placeholder-logo.svg",
            ehPromocao: true,
            ativo: true
        };
        if (!dadosLocais.promocoes) dadosLocais.promocoes = [];
        dadosLocais.promocoes.unshift(novaPromo);
        salvarAlteracoesNoNavegador();
        renderizarEditor();
    };

    window.adicionarItem = function (cat) {
        const novoItem = {
            id: Date.now(),
            nome: "Novo Item",
            descricao: "Descrição do item",
            preco: 0.00,
            imagem: "assets/images/placeholder-logo.svg"
        };
        if (!dadosLocais[cat]) dadosLocais[cat] = [];
        dadosLocais[cat].unshift(novoItem);
        salvarAlteracoesNoNavegador();
        renderizarEditor();
    };

    // --- ACTIONS ---

    if (btnGerarArquivo) {
        btnGerarArquivo.addEventListener('click', async () => {
            if (tenantAtual === 'loja-demonstracao-acheiaki') {
                salvarAlteracoesNoNavegador();
                showToast('Modo Demonstração: alterações salvas apenas na prévia do seu navegador. Crie sua loja grátis para publicar!', 'success');
                return;
            }
            // --- TRAVA DE SEGURANÇA FINAL ---
            const adminUser = sessionStorage.getItem('admin_user');
            const adminPass = sessionStorage.getItem('admin_pass');

            if (!adminUser || !adminPass) {
                showToast("Erro: Credenciais de autenticação não encontradas. Tente logar novamente.", "error");
                return;
            }

            gravarEstadoAdminUi();
            btnGerarArquivo.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvando Online...';
            btnGerarArquivo.disabled = true;

            const novaSenha = (inputAdminPass && inputAdminPass.value || '').trim();
            const novoUsuario = (inputAdminUser && inputAdminUser.value || '').trim();
            if (novoUsuario && novoUsuario !== credenciaisAtuais.user && !novaSenha) {
                showToast('Informe a nova senha junto com o novo usuário.', 'error');
                btnGerarArquivo.disabled = false;
                btnGerarArquivo.innerHTML = '<i class="fa-solid fa-save"></i> Salvar';
                return;
            }
            arredondarPrecosCardapio(dadosLocais);
            const payloadStr = JSON.stringify(dadosLocais);
            if (payloadStr.length > 4_500_000) {
                showToast('O catálogo ficou muito pesado (fotos). Envie as fotos de novo pelo botão de foto ou use links de imagem.', 'error');
                btnGerarArquivo.disabled = false;
                btnGerarArquivo.innerHTML = '<i class="fa-solid fa-save"></i> Salvar';
                return;
            }
            if (payloadStr.indexOf('data:image') !== -1) {
                showToast('Há foto que não foi para o servidor. Use "Enviar foto" em cada produto antes de Salvar.', 'error');
                btnGerarArquivo.disabled = false;
                btnGerarArquivo.innerHTML = '<i class="fa-solid fa-save"></i> Salvar';
                return;
            }

            const payload = {
                auth: {
                    user: credenciaisAtuais.user || adminUser,
                    pass: credenciaisAtuais.pass || adminPass
                },
                tenant: (typeof TENANT !== 'undefined') ? TENANT.slug : 'default',
                cardapio: dadosLocais,
                config: configLocais
            };
            if (novaSenha) {
                payload.auth_update = {
                    user: novoUsuario || credenciaisAtuais.user,
                    pass: novaSenha
                };
            }

            try {
                const saveUrl = (typeof TENANT !== 'undefined' && TENANT.apiUrl)
                    ? TENANT.apiUrl('save_data.php')
                    : 'save_data.php';
                const response = await fetch(saveUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                const result = await response.json();

                if (result.success) {
                    const destino = result.tenant && result.tenant !== 'default'
                        ? 'tenant: ' + result.tenant
                        : 'loja principal';
                    showToast('✅ Salvo no servidor (' + destino + ')', 'success');
                    if (window.PedidoZapCelulas && window.PedidoZapCelulas.emitir) {
                        window.PedidoZapCelulas.emitir('loja_atualizada', { tenant: tenantAtual });
                    }
                    btnGerarArquivo.innerHTML = '<i class="fa-solid fa-check"></i> Salvo!';
                    btnGerarArquivo.style.backgroundColor = '#10b981';

                    localStorage.removeItem(adminPreviewKey('dados_cardapio_preview'));
                    localStorage.removeItem(adminPreviewKey('config_preview'));

                    if (typeof PedidoZapStore !== 'undefined') {
                        await PedidoZapStore.load({ fallbackStatic: tenantAtual === 'default' });
                        dadosLocais = JSON.parse(JSON.stringify(window.CARDAPIO_DADOS || dadosLocais));
                        configLocais = JSON.parse(JSON.stringify(window.APP_CONFIG || configLocais));
                        if (novaSenha) {
                            credenciaisAtuais.user = novoUsuario || credenciaisAtuais.user;
                            credenciaisAtuais.pass = await obterTokenNovo(credenciaisAtuais.user, novaSenha);
                            sessionStorage.setItem('admin_pass', credenciaisAtuais.pass);
                            sessionStorage.setItem('admin_user', credenciaisAtuais.user);
                        }
                        renderizarEditor();
                    }
                    if (window.__pzMontarCategorias) window.__pzMontarCategorias();
                    gravarEstadoAdminUi();
                    setTimeout(restaurarEstadoAdminUi, 50);
                } else {
                    showToast('❌ Erro: ' + result.message, 'error');
                    btnGerarArquivo.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Tentar Novamente';
                    btnGerarArquivo.style.backgroundColor = '#ef4444';
                }
            } catch (error) {
                console.error(error);
                showToast('❌ Erro de conexão com o servidor.', 'error');
                btnGerarArquivo.innerHTML = '<i class="fa-solid fa-wifi"></i> Erro de Rede';
            } finally {
                btnGerarArquivo.disabled = false;
                setTimeout(() => {
                    btnGerarArquivo.innerHTML = '<i class="fa-solid fa-save"></i> Salvar';
                    btnGerarArquivo.style.backgroundColor = '';
                }, 3000);
            }
        });
    }

    function aplicarSugestaoNicho() {
        const select = document.getElementById('input-nicho');
        const preset = NICHOS_LOJA[select ? select.value : ''] || NICHOS_LOJA.lanchonete;
        const temItens = Object.keys(dadosLocais).some((chave) => chave !== 'promocoes' && (dadosLocais[chave] || []).length);
        if (temItens && !confirm('A loja já tem produtos. As categorias sugeridas serão acrescentadas e os produtos atuais continuam.')) return;
        if (!configLocais.CATEGORIAS) configLocais.CATEGORIAS = {};
        if (!temItens) {
            const promos = configLocais.CATEGORIAS.promocoes;
            configLocais.CATEGORIAS = promos ? { promocoes: promos } : {};
        }
        const mapIconeAdmin = {
            promocoes: 'fa-tags', destaques: 'fa-tags', ofertas: 'fa-tags', combos: 'fa-box-open', kits: 'fa-box-open',
            novidades: 'fa-star', catalogo: 'fa-bag-shopping', acessorios: 'fa-bag-shopping', servicos: 'fa-briefcase',
            lanches: 'fa-burger', hamburgueres: 'fa-burger', porcoes: 'fa-bowl-food', guarnicoes: 'fa-bowl-food',
            bebidas: 'fa-martini-glass-citrus', refrigerantes: 'fa-martini-glass-citrus', cervejas: 'fa-beer-mug-empty',
            destilados: 'fa-wine-glass', conveniencia: 'fa-snowflake', sobremesas: 'fa-cake-candles', bolos: 'fa-cake-candles',
            doces: 'fa-candy-cane', pizzas: 'fa-pizza-slice', bordas: 'fa-pizza-slice', acai: 'fa-ice-cream',
            complementos: 'fa-ice-cream', pratos: 'fa-utensils', marmitas: 'fa-utensils', executivos: 'fa-utensils',
            sopas: 'fa-mug-hot', hortifruti: 'fa-carrot', mercearia: 'fa-basket-shopping', acougue: 'fa-drumstick-bite',
            limpeza: 'fa-pump-soap', higiene: 'fa-pump-soap', medicamentos: 'fa-pills', bebe: 'fa-baby',
            suplementos: 'fa-heart-pulse', caes: 'fa-paw', gatos: 'fa-paw', petiscos: 'fa-paw', higiene_pet: 'fa-paw',
            feminino: 'fa-shirt', masculino: 'fa-shirt', calcados: 'fa-shoe-prints', celulares: 'fa-mobile-screen-button',
            audio: 'fa-headphones', informatica: 'fa-laptop', energia: 'fa-bolt', maquiagem: 'fa-wand-magic-sparkles',
            skincare: 'fa-wand-magic-sparkles', cabelos: 'fa-wand-magic-sparkles', perfumes: 'fa-gift', presentes: 'fa-gift',
            flores: 'fa-seedling', escolar: 'fa-pen-ruler', brinquedos: 'fa-puzzle-piece', ferramentas: 'fa-screwdriver-wrench',
            eletrica: 'fa-lightbulb', hidraulica: 'fa-faucet', utilidades: 'fa-house'
        };
        preset.categorias.forEach((cat) => {
            configLocais.CATEGORIAS[cat.slug] = {
                nome: cat.nome, subtitulo: cat.subtitulo, emoji: cat.emoji, icone: mapIconeAdmin[cat.slug] || 'fa-store', cor: cat.cor, ativo: true
            };
            if (!dadosLocais[cat.slug]) dadosLocais[cat.slug] = [];
            if (!configLocais.TEXTOS.PAGINAS) configLocais.TEXTOS.PAGINAS = {};
            configLocais.TEXTOS.PAGINAS[cat.slug] = configLocais.TEXTOS.PAGINAS[cat.slug] || { titulo: cat.nome, subtitulo: cat.subtitulo };
        });
        configLocais.NICHO = preset.id;
        salvarAlteracoesNoNavegador();
        if (window.__pzMontarCategorias) window.__pzMontarCategorias();
        renderizarEditor();
        showToast('Sugestões do segmento aplicadas. Salve para publicar.', 'success');
    }

    renderizarEditor();

    // Initialize
    window.__pzAdmin = {
        get config() { return configLocais; },
        set config(v) { configLocais = v; },
        getCardapio() { return dadosLocais; },
        setCardapio(v) { dadosLocais = v; },
        salvar: salvarAlteracoesNoNavegador,
        credenciais: credenciaisAtuais,
        toast: showToast,
        tenant: tenantAtual
    };
    window.__pzRenderEditor = renderizarEditor;
    window.__pzToggleEsgotadoServidor = async function (prodId, esgotado) {
        if (!prodId || !credenciaisAtuais.user || !credenciaisAtuais.pass) return;
        try {
            const url = (typeof TENANT !== 'undefined' && TENANT.apiUrl)
                ? TENANT.apiUrl('gestao_api.php?action=produto_esgotado_rapido')
                : 'gestao_api.php?action=produto_esgotado_rapido';
            const r = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    auth: { user: credenciaisAtuais.user, pass: credenciaisAtuais.pass },
                    id: prodId,
                    esgotado: Boolean(esgotado)
                })
            });
            const d = await r.json();
            if (d && d.success) {
                showToast(esgotado ? 'Item marcado como ESGOTADO hoje no catálogo!' : 'Item reativado no catálogo!', 'success');
                renderizarEditor();
            }
        } catch (e) { /* usuário ainda pode salvar completo */ }
    };
    ligarWhiteLabel();
    const btnNovaCat = document.getElementById('btn-nova-categoria');
    if (btnNovaCat) btnNovaCat.addEventListener('click', () => {
        const slug = (document.getElementById('input-nova-cat-slug').value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        const nome = (document.getElementById('input-nova-cat-nome').value || '').trim();
        if (!slug || !nome) {
            showToast('Informe o identificador e o nome da categoria.', 'error');
            return;
        }
        if (!configLocais.CATEGORIAS) configLocais.CATEGORIAS = {};
        configLocais.CATEGORIAS[slug] = configLocais.CATEGORIAS[slug] || { nome: nome, subtitulo: '', emoji: '', icone: 'fa-store', cor: '#f97136', ativo: true };
        configLocais.CATEGORIAS[slug].nome = nome;
        if (!dadosLocais[slug]) dadosLocais[slug] = [];
        salvarAlteracoesNoNavegador();
        if (window.__pzMontarCategorias) window.__pzMontarCategorias();
        renderizarEditor();
    });
    const btnNicho = document.getElementById('btn-aplicar-nicho');
    if (btnNicho) btnNicho.addEventListener('click', aplicarSugestaoNicho);

    window.addEventListener('scroll', () => {
        clearTimeout(window.__pzScrollSaveTimer);
        window.__pzScrollSaveTimer = setTimeout(gravarEstadoAdminUi, 400);
    }, { passive: true });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarAdmin);
} else {
    iniciarAdmin();
}

const NICHOS_LOJA = {
    lanchonete: { id: 'lanchonete', categorias: [
        { slug: 'lanches', nome: 'Lanches', subtitulo: 'Os mais pedidos', emoji: '🍔', cor: '#f97136' },
        { slug: 'porcoes', nome: 'Porções', subtitulo: 'Para acompanhar', emoji: '🍟', cor: '#f59e0b' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Geladas', emoji: '🥤', cor: '#2563eb' },
        { slug: 'sobremesas', nome: 'Sobremesas', subtitulo: 'Para fechar', emoji: '🍰', cor: '#db2777' }
    ]},
    pensao: { id: 'pensao', categorias: [
        { slug: 'pratos', nome: 'Pratos feitos', subtitulo: 'Almoço do dia', emoji: '🍽️', cor: '#b45309' },
        { slug: 'marmitas', nome: 'Marmitas', subtitulo: 'P, M e G', emoji: '🍱', cor: '#ea580c' },
        { slug: 'guarnicoes', nome: 'Guarnições', subtitulo: 'Acompanhamentos', emoji: '🥗', cor: '#16a34a' },
        { slug: 'sopas', nome: 'Sopas e caldos', subtitulo: 'Quentinhas', emoji: '🥣', cor: '#d97706' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Geladas', emoji: '🥤', cor: '#2563eb' }
    ]},
    marmitaria: { id: 'marmitaria', categorias: [
        { slug: 'marmitas', nome: 'Marmitas', subtitulo: 'Monte a sua', emoji: '🍱', cor: '#ea580c' },
        { slug: 'executivos', nome: 'Executivos', subtitulo: 'Pratos leves', emoji: '🥗', cor: '#15803d' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Geladas', emoji: '🥤', cor: '#2563eb' }
    ]},
    pizzaria: { id: 'pizzaria', categorias: [
        { slug: 'pizzas', nome: 'Pizzas', subtitulo: 'Tradicionais e especiais', emoji: '🍕', cor: '#dc2626' },
        { slug: 'bordas', nome: 'Bordas e adicionais', subtitulo: 'Para incrementar', emoji: '🧀', cor: '#d97706' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Geladas', emoji: '🥤', cor: '#2563eb' }
    ]},
    acai: { id: 'acai', categorias: [
        { slug: 'acai', nome: 'Açaí', subtitulo: 'Tigelas', emoji: '🫐', cor: '#7e22ce' },
        { slug: 'complementos', nome: 'Complementos', subtitulo: 'Monte do seu jeito', emoji: '🍓', cor: '#db2777' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Geladas', emoji: '🥤', cor: '#2563eb' }
    ]},
    confeitaria: { id: 'confeitaria', categorias: [
        { slug: 'bolos', nome: 'Bolos e fatias', subtitulo: 'Encomendas', emoji: '🎂', cor: '#db2777' },
        { slug: 'doces', nome: 'Doces', subtitulo: 'Para presentear', emoji: '🍬', cor: '#f59e0b' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Para acompanhar', emoji: '☕', cor: '#78350f' }
    ]},
    bebidas: { id: 'bebidas', categorias: [
        { slug: 'cervejas', nome: 'Cervejas & Chopp', subtitulo: 'Bem geladas', emoji: '🍺', cor: '#d97706' },
        { slug: 'refrigerantes', nome: 'Refrigerantes & Sucos', subtitulo: '2L, latas e fardos', emoji: '🥤', cor: '#ea580c' },
        { slug: 'destilados', nome: 'Vinhos & Destilados', subtitulo: 'Seleção especial', emoji: '🍷', cor: '#991b1b' },
        { slug: 'conveniencia', nome: 'Água, Gelo & Carvão', subtitulo: 'Para seu churrasco', emoji: '🧊', cor: '#0284c7' }
    ]},
    mercado: { id: 'mercado', categorias: [
        { slug: 'hortifruti', nome: 'Hortifruti Fresco', subtitulo: 'Frutas e verduras', emoji: '🥬', cor: '#15803d' },
        { slug: 'mercearia', nome: 'Mercearia & Despensa', subtitulo: 'Arroz, feijão e básicos', emoji: '🛒', cor: '#ea580c' },
        { slug: 'acougue', nome: 'Carnes & Frios', subtitulo: 'Cortes e queijos', emoji: '🥩', cor: '#b91c1c' },
        { slug: 'limpeza', nome: 'Limpeza & Higiene', subtitulo: 'Para casa toda', emoji: '🧼', cor: '#0f766e' },
        { slug: 'bebidas', nome: 'Bebidas', subtitulo: 'Água, sucos e refri', emoji: '🥤', cor: '#2563eb' }
    ]},
    farmacia: { id: 'farmacia', categorias: [
        { slug: 'medicamentos', nome: 'Saúde & Bem-Estar', subtitulo: 'Uso diário', emoji: '💊', cor: '#dc2626' },
        { slug: 'higiene', nome: 'Higiene Pessoal', subtitulo: 'Cuidados diários', emoji: '🧴', cor: '#15803d' },
        { slug: 'bebe', nome: 'Mamãe & Bebê', subtitulo: 'Fraldas e cuidados', emoji: '🍼', cor: '#d97706' },
        { slug: 'suplementos', nome: 'Vitaminas & Suplementos', subtitulo: 'Energia e imunidade', emoji: '💪', cor: '#ea580c' }
    ]},
    petshop: { id: 'petshop', categorias: [
        { slug: 'caes', nome: 'Rações para Cães', subtitulo: 'Filhotes e adultos', emoji: '🐶', cor: '#ea580c' },
        { slug: 'gatos', nome: 'Rações & Areia Gatos', subtitulo: 'Sabores variados', emoji: '🐱', cor: '#b45309' },
        { slug: 'petiscos', nome: 'Petiscos & Brinquedos', subtitulo: 'Para alegrar o pet', emoji: '🦴', cor: '#15803d' },
        { slug: 'higiene_pet', nome: 'Higiene & Cuidados', subtitulo: 'Shampoo e antipulgas', emoji: '🛁', cor: '#0f766e' }
    ]},
    moda: { id: 'moda', categorias: [
        { slug: 'feminino', nome: 'Moda Feminina', subtitulo: 'Lançamentos e looks', emoji: '👗', cor: '#db2777' },
        { slug: 'masculino', nome: 'Moda Masculina', subtitulo: 'Camisetas, calças e kits', emoji: '👕', cor: '#231915' },
        { slug: 'calcados', nome: 'Calçados & Tênis', subtitulo: 'Conforto e estilo', emoji: '👟', cor: '#ea580c' },
        { slug: 'acessorios', nome: 'Bolsas & Acessórios', subtitulo: 'Para completar o visual', emoji: '👜', cor: '#b45309' }
    ]},
    eletronicos: { id: 'eletronicos', categorias: [
        { slug: 'celulares', nome: 'Acessórios de Celular', subtitulo: 'Capinhas, películas e cabos', emoji: '📱', cor: '#ea580c' },
        { slug: 'audio', nome: 'Fones & Caixas de Som', subtitulo: 'Bluetooth e áudio', emoji: '🎧', cor: '#231915' },
        { slug: 'informatica', nome: 'Informática & Gamer', subtitulo: 'Mouses, teclados e hubs', emoji: '💻', cor: '#b45309' },
        { slug: 'energia', nome: 'Carregadores & Baterias', subtitulo: 'Turbo e portáteis', emoji: '🔋', cor: '#15803d' }
    ]},
    beleza: { id: 'beleza', categorias: [
        { slug: 'maquiagem', nome: 'Maquiagem', subtitulo: 'Bases, batons e paletas', emoji: '💄', cor: '#db2777' },
        { slug: 'skincare', nome: 'Skincare & Rosto', subtitulo: 'Séruns e hidratantes', emoji: '✨', cor: '#ea580c' },
        { slug: 'cabelos', nome: 'Cabelos & Finalizadores', subtitulo: 'Hidratação e brilho', emoji: '💆', cor: '#b45309' },
        { slug: 'perfumes', nome: 'Perfumes & Kits', subtitulo: 'Presentes prontos', emoji: '🎁', cor: '#7e22ce' }
    ]},
    papelaria: { id: 'papelaria', categorias: [
        { slug: 'presentes', nome: 'Presentes & Cestas', subtitulo: 'Prontos para surpreender', emoji: '🎁', cor: '#ea580c' },
        { slug: 'flores', nome: 'Flores & Plantas', subtitulo: 'Buquês e vasos', emoji: '💐', cor: '#15803d' },
        { slug: 'escolar', nome: 'Escolar & Escritório', subtitulo: 'Cadernos, canetas e kits', emoji: '✏️', cor: '#b45309' },
        { slug: 'brinquedos', nome: 'Brinquedos & Jogos', subtitulo: 'Diversão para crianças', emoji: '🧸', cor: '#dc2626' }
    ]},
    ferragens: { id: 'ferragens', categorias: [
        { slug: 'ferramentas', nome: 'Ferramentas', subtitulo: 'Manuais e elétricas', emoji: '🔧', cor: '#b45309' },
        { slug: 'eletrica', nome: 'Elétrica & Iluminação', subtitulo: 'Lâmpadas, fios e tomadas', emoji: '💡', cor: '#f59e0b' },
        { slug: 'hidraulica', nome: 'Hidráulica & Reparos', subtitulo: 'Torneiras e conexões', emoji: '🚿', cor: '#0f766e' },
        { slug: 'utilidades', nome: 'Casa & Jardim', subtitulo: 'Utilidades do dia a dia', emoji: '🏡', cor: '#15803d' }
    ]},
    comercio: { id: 'comercio', categorias: [
        { slug: 'destaques', nome: 'Ofertas & Destaques', subtitulo: 'Melhores preços da loja', emoji: '🏷️', cor: '#ea580c' },
        { slug: 'catalogo', nome: 'Produtos Principais', subtitulo: 'Escolha e peça direto', emoji: '🛍️', cor: '#231915' },
        { slug: 'novidades', nome: 'Novidades', subtitulo: 'Recém-chegados', emoji: '✨', cor: '#b45309' },
        { slug: 'combos', nome: 'Kits & Combos', subtitulo: 'Mais economia juntos', emoji: '📦', cor: '#15803d' }
    ]}
};

function ligarWhiteLabel() {
    const ctx = window.__pzAdmin;
    if (!ctx) return;
    const cfg = ctx.config;

    function preencher(destino, origem) {
        Object.keys(origem).forEach((chave) => {
            const valor = origem[chave];
            if (destino[chave] == null) {
                destino[chave] = Array.isArray(valor) ? [] : (valor && typeof valor === 'object' ? {} : valor);
            }
            if (valor && typeof valor === 'object' && !Array.isArray(valor) && destino[chave] && typeof destino[chave] === 'object') {
                preencher(destino[chave], valor);
            }
        });
    }

    preencher(cfg, {
        IDENTIDADE: { LOGO: '', FAVICON: '', HERO: '', CORES: { primaria: '#f97136', secundaria: '#1f2937', fundo: '#f9fafb' } },
        TEXTOS: { HERO_TITULO: '', HERO_SUBTITULO: '', SECAO_OFERTAS: '', SECAO_DESTAQUES: '', SECAO_CARDAPIO: '', SECAO_AVALIACOES: '', PAGINAS: {} },
        BANNER_WPP: { ativo: false, titulo: '', mensagem: '', botao: '' },
        UPSELL: { ativo: false, produto_id: '', imagem: '', titulo: '', subtitulo: '' },
        AVALIACOES: [],
        CHECKOUT: { aviso_observacoes: '', agendamento_inicio: '', agendamento_fim: '', agendamento_texto: '' },
        ENDERECO: { rua: '', numero: '', bairro: '', cidade: '', estado: '', cep: '', lat: '', lng: '' },
        REDES: { instagram: '', facebook: '', whatsapp: '' },
        HORARIOS: { TEXTO: '', TEXTO_FOLGA: '' },
        RODAPE: { titulo_horario: 'Horário', titulo_contato: 'Fale com a gente', frase: '' },
        FRETE: { modo: 'gratis', faixas: [], bairros: [], usar_faixas: false },
        PAGAMENTOS: { pix: true, debito: true, credito: true, dinheiro: true, chave_pix: '' },
        CATEGORIAS: {},
        NICHO: 'lanchonete',
        LOGISTICA: { modelo: 'propria', aceita_retirada: true, despacho_manual: false },
        ATENDIMENTO: {
            ativo: true,
            titulo_pagina: 'Pedido manual',
            instrucao: 'Informe o cliente e abra o catálogo para montar o pedido.',
            label_nome: 'Nome do cliente',
            label_telefone: 'Telefone (com DDD)',
            btn_abrir_cardapio: 'Abrir catálogo',
            banner_cardapio: 'Modo atendente — pedido manual',
            texto_sucesso: 'Pedido registrado. Confira no painel de pedidos.',
            abrir_whatsapp: false,
            modo_padrao: 'retirada',
            rotulo_entrega_manual: 'Pedido pelo balcão / telefone',
            rotulo_badge_painel: 'Balcão',
            link_voltar_painel: 'Voltar ao painel de pedidos',
            link_novo_pedido: 'Fazer outro pedido',
            btn_confirmar_pedido: 'Registrar pedido',
            btn_confirmar_whatsapp: 'Enviar pedido pelo WhatsApp',
            texto_loja_fechada: 'Loja fechada — agende o pedido'
        },
        COMANDA: {
            titulo_via_cozinha: 'PREPARO / EXPEDIÇÃO',
            texto_canal_balcao: 'Balcão',
            rodape_cozinha: 'Confira os itens antes de enviar.',
            rodape_completa: 'Obrigado pela preferência!',
            cozinha_instrucao: 'Mantenha esta tela aberta na impressora 80 mm. Ao aceitar no painel, a comanda imprime aqui.',
            cozinha_btn_pronto: 'Pronto — sai para entrega',
            cozinha_btn_imprimir: 'Reimprimir comanda',
            cozinha_vazio: 'Nenhum pedido em preparo ou separação no momento.',
            painel_imprimir_ligado: 'Imprimir ao mandar para preparo',
            painel_imprimir_desligado: 'Só imprime na tela de preparo',
            mostrar_telefone_cozinha: true,
            mostrar_pagamento_cozinha: false,
            painel_imprimir_auto: true,
            erro_popup: 'Libere pop-ups neste site para imprimir a comanda.'
        },
        RELATORIO: {
            titulo: 'Relatório mensal',
            subtitulo: 'Quantidade pedida de cada item no período.',
            rotulo_mais_vendidos: 'O que mais saiu',
            rotulo_menos_vendidos: 'O que menos saiu',
            rotulo_tabela: 'Todos os itens do mês',
            coluna_item: 'Item',
            coluna_qtd: 'Quantidade',
            coluna_valor: 'Valor (R$)',
            vazio: 'Nenhum pedido neste mês.'
        },
        TUTORIAL: {
            ativo: true,
            titulo: 'Primeiros passos',
            subtitulo: 'Siga esta ordem na primeira semana com a sua loja.',
            intro: 'Cada etapa leva poucos minutos. Você pode marcar como feito e voltar quando quiser.',
            btn_abrir: 'Abrir tutorial passo a passo',
            btn_ir_passo: 'Ir fazer agora',
            btn_marcar: 'Marcar como feito',
            btn_desmarcar: 'Desmarcar',
            texto_progresso: 'concluídos',
            rotulo_video: 'Vídeo de ajuda (opcional)',
            video_url: '',
            passos: [],
            primeiro_acesso_ativo: true,
            primeiro_acesso_titulo: 'Bem-vindo! Quer um tour rápido?',
            primeiro_acesso_texto: 'Montamos um passo a passo bem simples. Em uns 15 minutos você deixa a loja pronta — sem precisar ligar para ninguém.',
            primeiro_acesso_btn_tutorial: 'Sim, me mostre o passo a passo',
            primeiro_acesso_btn_depois: 'Agora não, quero explorar'
        },
        SIMPLICIDADE: {
            titulo_painel: 'Painel da sua loja',
            subtitulo_painel: 'Toque na parte que quer mudar. Quando terminar, toque no botão verde Salvar lá em cima.',
            dica_abas: 'Escolha um tema abaixo. Não precisa mudar tudo hoje — vá por partes.',
            regra_1: 'Sempre toque em Salvar depois de mudar algo.',
            regra_2: 'Em dúvida? Abra o passo a passo em Primeiros passos.',
            regra_3: 'Pedidos do cliente ficam no botão laranja Ver pedidos.',
            lembrete_salvar_titulo: 'Não esqueça de Salvar',
            lembrete_salvar: 'O cliente só vê as mudanças depois que você tocar em Salvar no topo.',
            painel_instrucao: '',
            login_titulo: 'Entrar no painel da loja',
            login_dica: 'Digite o usuário e a senha que você criou no cadastro.',
            login_btn: 'Entrar no painel',
            login_erro: 'Usuário ou senha incorretos. Confira e tente de novo.'
        }
    });
    if (!cfg.ATENDIMENTO) cfg.ATENDIMENTO = {};
    if (!cfg.RELATORIO) cfg.RELATORIO = {};
    if (!cfg.COMANDA) cfg.COMANDA = {};
    if (!cfg.TUTORIAL) cfg.TUTORIAL = {};
    if (!cfg.SIMPLICIDADE) cfg.SIMPLICIDADE = {};
    if (!cfg.AJUDA) cfg.AJUDA = { admin: {}, painel: { ferramentas: [], colunas: [] }, cozinha: {}, entregador: {}, atendimento: {} };
    if (!cfg.AJUDA.painel) cfg.AJUDA.painel = { ferramentas: [], colunas: [] };
    if (!cfg.AJUDA.cozinha) cfg.AJUDA.cozinha = { ferramentas: [], fichas: [] };
    if (!cfg.AJUDA.cardapio) cfg.AJUDA.cardapio = { passos: [] };
    if (!cfg.AJUDA.admin) cfg.AJUDA.admin = {};
    if (!Array.isArray(cfg.AJUDA.painel.ferramentas)) cfg.AJUDA.painel.ferramentas = [];
    if (!Array.isArray(cfg.AJUDA.painel.colunas)) cfg.AJUDA.painel.colunas = [];
    if (!Array.isArray(cfg.AJUDA.cozinha.ferramentas)) cfg.AJUDA.cozinha.ferramentas = [];
    if (!Array.isArray(cfg.AJUDA.cozinha.fichas)) cfg.AJUDA.cozinha.fichas = [];
    if (!Array.isArray(cfg.AJUDA.cardapio.passos)) cfg.AJUDA.cardapio.passos = [];
    if (!Array.isArray(cfg.TUTORIAL.passos)) cfg.TUTORIAL.passos = [];
    if (!Array.isArray(cfg.AVALIACOES)) cfg.AVALIACOES = [];
    if (!Array.isArray(cfg.FRETE.faixas)) cfg.FRETE.faixas = [];
    if (!Array.isArray(cfg.FRETE.bairros)) cfg.FRETE.bairros = [];

    function bind(id, ler, gravar) {
        const el = document.getElementById(id);
        if (!el) return;
        if (el.type === 'checkbox') el.checked = !!ler();
        else if (ler() != null) el.value = ler();
        const evento = (el.type === 'checkbox' || el.tagName === 'SELECT') ? 'change' : 'input';
        el.addEventListener(evento, () => {
            gravar(el.type === 'checkbox' ? el.checked : el.value);
            ctx.salvar();
        });
    }

    function num(id, ler, gravar) {
        bind(id, () => (ler() == null ? '' : ler()), (valor) => gravar(valor === '' ? 0 : parseFloat(String(valor).replace(',', '.')) || 0));
    }

    bind('input-cnpj', () => cfg.CNPJ || '', (v) => { cfg.CNPJ = v; });
    bind('input-razao-social', () => cfg.RAZAO_SOCIAL || '', (v) => { cfg.RAZAO_SOCIAL = v; });
    bind('input-slogan', () => cfg.SLOGAN, (v) => { cfg.SLOGAN = v; });
    bind('input-seo', () => cfg.DESCRICAO_SEO, (v) => { cfg.DESCRICAO_SEO = v; });
    bind('input-keywords', () => cfg.PALAVRAS_CHAVE, (v) => { cfg.PALAVRAS_CHAVE = v; });
    bind('input-cor-primaria', () => cfg.IDENTIDADE.CORES.primaria, (v) => { cfg.IDENTIDADE.CORES.primaria = v; });
    bind('input-cor-secundaria', () => cfg.IDENTIDADE.CORES.secundaria, (v) => { cfg.IDENTIDADE.CORES.secundaria = v; });
    bind('input-cor-fundo', () => cfg.IDENTIDADE.CORES.fundo, (v) => { cfg.IDENTIDADE.CORES.fundo = v; });
    bind('input-logo', () => cfg.IDENTIDADE.LOGO, (v) => { cfg.IDENTIDADE.LOGO = v; });
    bind('input-favicon', () => cfg.IDENTIDADE.FAVICON, (v) => { cfg.IDENTIDADE.FAVICON = v; });
    bind('input-hero', () => cfg.IDENTIDADE.HERO, (v) => { cfg.IDENTIDADE.HERO = v; });
    bind('input-hero-titulo', () => cfg.TEXTOS.HERO_TITULO, (v) => { cfg.TEXTOS.HERO_TITULO = v; });
    bind('input-hero-sub', () => cfg.TEXTOS.HERO_SUBTITULO, (v) => { cfg.TEXTOS.HERO_SUBTITULO = v; });
    bind('input-sec-ofertas', () => cfg.TEXTOS.SECAO_OFERTAS, (v) => { cfg.TEXTOS.SECAO_OFERTAS = v; });
    bind('input-sec-destaques', () => cfg.TEXTOS.SECAO_DESTAQUES, (v) => { cfg.TEXTOS.SECAO_DESTAQUES = v; });
    bind('input-sec-cardapio', () => cfg.TEXTOS.SECAO_CARDAPIO, (v) => { cfg.TEXTOS.SECAO_CARDAPIO = v; });
    bind('input-sec-avaliacoes', () => cfg.TEXTOS.SECAO_AVALIACOES, (v) => { cfg.TEXTOS.SECAO_AVALIACOES = v; });
    bind('chk-banner-wpp', () => cfg.BANNER_WPP.ativo, (v) => { cfg.BANNER_WPP.ativo = v; });
    bind('input-banner-titulo', () => cfg.BANNER_WPP.titulo, (v) => { cfg.BANNER_WPP.titulo = v; });
    bind('input-banner-botao', () => cfg.BANNER_WPP.botao, (v) => { cfg.BANNER_WPP.botao = v; });
    bind('input-banner-msg', () => cfg.BANNER_WPP.mensagem, (v) => { cfg.BANNER_WPP.mensagem = v; });
    bind('chk-upsell', () => cfg.UPSELL.ativo, (v) => { cfg.UPSELL.ativo = v; });
    bind('input-upsell-produto', () => cfg.UPSELL.produto_id, (v) => { cfg.UPSELL.produto_id = v; });
    bind('input-upsell-titulo', () => cfg.UPSELL.titulo, (v) => { cfg.UPSELL.titulo = v; });
    bind('input-upsell-sub', () => cfg.UPSELL.subtitulo, (v) => { cfg.UPSELL.subtitulo = v; });
    bind('input-upsell-img', () => cfg.UPSELL.imagem, (v) => { cfg.UPSELL.imagem = v; });
    bind('input-end-rua', () => cfg.ENDERECO.rua, (v) => { cfg.ENDERECO.rua = v; });
    bind('input-end-numero', () => cfg.ENDERECO.numero, (v) => { cfg.ENDERECO.numero = v; });
    bind('input-end-bairro', () => cfg.ENDERECO.bairro, (v) => { cfg.ENDERECO.bairro = v; });
    bind('input-end-cidade', () => cfg.ENDERECO.cidade, (v) => { cfg.ENDERECO.cidade = v; });
    bind('input-end-estado', () => cfg.ENDERECO.estado, (v) => { cfg.ENDERECO.estado = v; });
    bind('input-end-cep', () => cfg.ENDERECO.cep, (v) => { cfg.ENDERECO.cep = v; });
    bind('input-end-lat', () => cfg.ENDERECO.lat ?? '', (v) => { cfg.ENDERECO.lat = v === '' ? null : parseFloat(v); });
    bind('input-end-lng', () => cfg.ENDERECO.lng ?? '', (v) => { cfg.ENDERECO.lng = v === '' ? null : parseFloat(v); });
    bind('input-instagram', () => cfg.REDES.instagram, (v) => { cfg.REDES.instagram = v; });
    bind('input-facebook', () => cfg.REDES.facebook, (v) => { cfg.REDES.facebook = v; });
    bind('input-horario-texto', () => cfg.HORARIOS.TEXTO, (v) => { cfg.HORARIOS.TEXTO = v; });
    bind('input-horario-folga', () => cfg.HORARIOS.TEXTO_FOLGA, (v) => { cfg.HORARIOS.TEXTO_FOLGA = v; });
    bind('input-rodape-horario', () => cfg.RODAPE.titulo_horario, (v) => { cfg.RODAPE.titulo_horario = v; });
    bind('input-rodape-contato', () => cfg.RODAPE.titulo_contato, (v) => { cfg.RODAPE.titulo_contato = v; });
    bind('input-rodape-frase', () => cfg.RODAPE.frase, (v) => { cfg.RODAPE.frase = v; });
    bind('input-frete-modo', () => cfg.FRETE.modo, (v) => { cfg.FRETE.modo = v; });
    bind('input-frete-unidade', () => cfg.FRETE.unidade_distancia, (v) => { cfg.FRETE.unidade_distancia = v; });
    bind('input-peso-unidade', () => cfg.FRETE.peso_unidade, (v) => { cfg.FRETE.peso_unidade = v; });
    bind('chk-usar-faixas', () => cfg.FRETE.usar_faixas, (v) => { cfg.FRETE.usar_faixas = v; });
    num('input-taxa-fixa', () => cfg.FRETE.taxa_fixa, (v) => { cfg.FRETE.taxa_fixa = v; });
    num('input-taxa-base', () => cfg.FRETE.taxa_base, (v) => { cfg.FRETE.taxa_base = v; });
    num('input-valor-unidade', () => cfg.FRETE.valor_unidade, (v) => { cfg.FRETE.valor_unidade = v; });
    num('input-raio-max', () => cfg.FRETE.raio_max_km, (v) => { cfg.FRETE.raio_max_km = v; });
    num('input-pedido-minimo', () => cfg.FRETE.pedido_minimo, (v) => { cfg.FRETE.pedido_minimo = v; });
    num('input-frete-gratis', () => cfg.FRETE.frete_gratis_acima, (v) => { cfg.FRETE.frete_gratis_acima = v; });
    num('input-peso-base', () => cfg.FRETE.peso_taxa_base, (v) => { cfg.FRETE.peso_taxa_base = v; });
    num('input-peso-valor', () => cfg.FRETE.peso_valor_unidade, (v) => { cfg.FRETE.peso_valor_unidade = v; });
    bind('chk-pay-pix', () => cfg.PAGAMENTOS.pix !== false, (v) => { cfg.PAGAMENTOS.pix = v; });
    bind('chk-pay-debito', () => cfg.PAGAMENTOS.debito !== false, (v) => { cfg.PAGAMENTOS.debito = v; });
    bind('chk-pay-credito', () => cfg.PAGAMENTOS.credito !== false, (v) => { cfg.PAGAMENTOS.credito = v; });
    bind('chk-pay-dinheiro', () => cfg.PAGAMENTOS.dinheiro !== false, (v) => { cfg.PAGAMENTOS.dinheiro = v; });
    bind('input-chave-pix', () => cfg.PAGAMENTOS.chave_pix, (v) => { cfg.PAGAMENTOS.chave_pix = v; });
    bind('input-agenda-ini', () => cfg.CHECKOUT.agendamento_inicio, (v) => { cfg.CHECKOUT.agendamento_inicio = v; });
    bind('input-agenda-fim', () => cfg.CHECKOUT.agendamento_fim, (v) => { cfg.CHECKOUT.agendamento_fim = v; });
    bind('input-agenda-texto', () => cfg.CHECKOUT.agendamento_texto, (v) => { cfg.CHECKOUT.agendamento_texto = v; });
    bind('input-aviso-obs', () => cfg.CHECKOUT.aviso_observacoes, (v) => { cfg.CHECKOUT.aviso_observacoes = v; });
    bind('input-nicho', () => cfg.NICHO || 'lanchonete', (v) => { cfg.NICHO = v; });
    bind('input-logistica', () => (cfg.LOGISTICA && cfg.LOGISTICA.modelo) || 'propria', (v) => { cfg.LOGISTICA.modelo = v; });
    bind('chk-aceita-retirada', () => cfg.LOGISTICA.aceita_retirada !== false, (v) => { cfg.LOGISTICA.aceita_retirada = v; });
    bind('chk-despacho-manual', () => !!cfg.LOGISTICA.despacho_manual, (v) => { cfg.LOGISTICA.despacho_manual = v; });

    const assinatura = window.PedidoZapStore && PedidoZapStore.assinatura;
    const resumoConta = document.getElementById('conta-resumo');
    if (resumoConta) {
        if (!assinatura) resumoConta.textContent = 'O status do plano aparece quando o servidor da loja responde.';
        else resumoConta.textContent = textoAssinatura(assinatura);
    }
    const linkSuporte = document.getElementById('conta-suporte');
    if (linkSuporte && assinatura && assinatura.suporte_whatsapp) {
        linkSuporte.href = 'https://wa.me/' + String(assinatura.suporte_whatsapp).replace(/\D/g, '');
        linkSuporte.style.display = 'inline-flex';
    }
    if (sessionStorage.getItem('admin_master') === '1') {
        const volta = document.getElementById('link-painel-master');
        if (volta) volta.style.display = 'block';
    }
    iniciarCobrancaOnline(assinatura);

    const faixas = document.getElementById('input-faixas');
    if (faixas) {
        faixas.value = (cfg.FRETE.faixas || []).map((f) => (f.ate_km || '') + '|' + (f.valor || 0)).join('\n');
        faixas.addEventListener('change', () => {
            cfg.FRETE.faixas = faixas.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
                const partes = l.split('|');
                return { ate_km: parseFloat(partes[0]) || 0, valor: parseFloat(String(partes[1] || '0').replace(',', '.')) || 0 };
            });
            ctx.salvar();
        });
    }
    const bairros = document.getElementById('input-bairros');
    if (bairros) {
        bairros.value = (cfg.FRETE.bairros || []).map((b) => (b.nome || '') + '|' + (b.valor || 0)).join('\n');
        bairros.addEventListener('change', () => {
            cfg.FRETE.bairros = bairros.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
                const partes = l.split('|');
                return { nome: (partes[0] || '').trim(), valor: parseFloat(String(partes[1] || '0').replace(',', '.')) || 0 };
            });
            ctx.salvar();
        });
    }

    function lerArquivoImagem(input, destino) {
        input.addEventListener('change', () => {
            const file = input.files && input.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const max = 900;
                    let w = img.width;
                    let h = img.height;
                    if (w > max) { h *= max / w; w = max; }
                    canvas.width = w;
                    canvas.height = h;
                    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                    destino(canvas.toDataURL('image/jpeg', 0.72));
                    ctx.salvar();
                };
                img.src = reader.result;
            };
            reader.readAsDataURL(file);
        });
    }
    const fileLogo = document.getElementById('file-logo');
    const fileFav = document.getElementById('file-favicon');
    const fileHero = document.getElementById('file-hero');
    if (fileLogo) lerArquivoImagem(fileLogo, (url) => { cfg.IDENTIDADE.LOGO = url; const campo = document.getElementById('input-logo'); if (campo) campo.value = '[imagem enviada]'; });
    if (fileFav) lerArquivoImagem(fileFav, (url) => { cfg.IDENTIDADE.FAVICON = url; });
    if (fileHero) lerArquivoImagem(fileHero, (url) => { cfg.IDENTIDADE.HERO = url; });

    const boxCat = document.getElementById('lista-categorias-admin');
    function desenharCategorias() {
        if (!boxCat || !cfg.CATEGORIAS) return;
        boxCat.innerHTML = Object.keys(cfg.CATEGORIAS).map((chave) => {
            const cat = cfg.CATEGORIAS[chave];
            const pagina = (cfg.TEXTOS.PAGINAS && cfg.TEXTOS.PAGINAS[chave]) || { titulo: '', subtitulo: '' };
            return '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin-bottom:8px;">'
                + '<strong>' + chave + '</strong>'
                + '<div class="grade-admin" style="margin-top:8px;">'
                + '<input data-c="' + chave + '" data-f="nome" value="' + String(cat.nome || '').replace(/"/g, '&quot;') + '" placeholder="Nome">'
                + '<input data-c="' + chave + '" data-f="subtitulo" value="' + String(cat.subtitulo || '').replace(/"/g, '&quot;') + '" placeholder="Subtítulo do card">'
                + '<input data-c="' + chave + '" data-f="emoji" value="' + String(cat.emoji || '').replace(/"/g, '&quot;') + '" placeholder="Emoji">'
                + '<input data-c="' + chave + '" data-f="cor" type="color" value="' + (cat.cor || '#f97136') + '">'
                + '<label><input data-c="' + chave + '" data-f="ativo" type="checkbox" ' + (cat.ativo !== false ? 'checked' : '') + '> Visível</label>'
                + '<input data-c="' + chave + '" data-f="pagina-titulo" value="' + String(pagina.titulo || '').replace(/"/g, '&quot;') + '" placeholder="Título da página">'
                + '<input data-c="' + chave + '" data-f="pagina-sub" value="' + String(pagina.subtitulo || '').replace(/"/g, '&quot;') + '" placeholder="Subtítulo da página">'
                + '</div></div>';
        }).join('');
    }
    window.__pzMontarCategorias = desenharCategorias;
    desenharCategorias();
    if (boxCat) {
        boxCat.addEventListener('input', (e) => {
            const el = e.target;
            const chave = el.dataset.c;
            const campo = el.dataset.f;
            if (!chave || !cfg.CATEGORIAS[chave]) return;
            if (campo === 'ativo') cfg.CATEGORIAS[chave].ativo = el.checked;
            else if (campo === 'pagina-titulo' || campo === 'pagina-sub') {
                if (!cfg.TEXTOS.PAGINAS[chave]) cfg.TEXTOS.PAGINAS[chave] = { titulo: '', subtitulo: '', hero: '' };
                cfg.TEXTOS.PAGINAS[chave][campo === 'pagina-titulo' ? 'titulo' : 'subtitulo'] = el.value;
            } else cfg.CATEGORIAS[chave][campo] = campo === 'ativo' ? el.checked : el.value;
            ctx.salvar();
        });
        boxCat.addEventListener('change', (e) => {
            if (e.target.dataset.f === 'ativo') {
                cfg.CATEGORIAS[e.target.dataset.c].ativo = e.target.checked;
                ctx.salvar();
            }
        });
    }

    const boxAv = document.getElementById('lista-avaliacoes-admin');
    function desenharAvaliacoes() {
        if (!boxAv) return;
        boxAv.innerHTML = cfg.AVALIACOES.map((av, i) => {
            return '<div style="display:grid;gap:6px;margin-bottom:10px;border-bottom:1px solid #eee;padding-bottom:8px;">'
                + '<input data-av="' + i + '" data-f="nome" value="' + String(av.nome || '').replace(/"/g, '&quot;') + '" placeholder="Nome">'
                + '<textarea data-av="' + i + '" data-f="texto" rows="2" placeholder="Depoimento">' + String(av.texto || '') + '</textarea>'
                + '<input data-av="' + i + '" data-f="foto" value="' + String(av.foto || '').replace(/"/g, '&quot;') + '" placeholder="URL da foto">'
                + '<button type="button" data-rm-av="' + i + '">Remover</button></div>';
        }).join('');
    }
    desenharAvaliacoes();
    if (boxAv) {
        boxAv.addEventListener('input', (e) => {
            const i = e.target.dataset.av;
            if (i == null || !cfg.AVALIACOES[i]) return;
            cfg.AVALIACOES[i][e.target.dataset.f] = e.target.value;
            ctx.salvar();
        });
        boxAv.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-rm-av]');
            if (!btn) return;
            cfg.AVALIACOES.splice(Number(btn.dataset.rmAv), 1);
            desenharAvaliacoes();
            ctx.salvar();
        });
    }
    const addAv = document.getElementById('btn-add-avaliacao');
    if (addAv) addAv.addEventListener('click', () => {
        cfg.AVALIACOES.push({ nome: '', texto: '', foto: '' });
        desenharAvaliacoes();
        ctx.salvar();
    });

    bind('chk-atendimento-ativo', () => cfg.ATENDIMENTO.ativo !== false, (v) => { cfg.ATENDIMENTO.ativo = v; });
    bind('input-atd-titulo', () => cfg.ATENDIMENTO.titulo_pagina, (v) => { cfg.ATENDIMENTO.titulo_pagina = v; });
    bind('input-atd-instrucao', () => cfg.ATENDIMENTO.instrucao, (v) => { cfg.ATENDIMENTO.instrucao = v; });
    bind('input-atd-nome', () => cfg.ATENDIMENTO.label_nome, (v) => { cfg.ATENDIMENTO.label_nome = v; });
    bind('input-atd-tel', () => cfg.ATENDIMENTO.label_telefone, (v) => { cfg.ATENDIMENTO.label_telefone = v; });
    bind('input-atd-btn', () => cfg.ATENDIMENTO.btn_abrir_cardapio, (v) => { cfg.ATENDIMENTO.btn_abrir_cardapio = v; });
    bind('input-atd-banner', () => cfg.ATENDIMENTO.banner_cardapio, (v) => { cfg.ATENDIMENTO.banner_cardapio = v; });
    bind('input-atd-sucesso', () => cfg.ATENDIMENTO.texto_sucesso, (v) => { cfg.ATENDIMENTO.texto_sucesso = v; });
    bind('input-atd-entrega', () => cfg.ATENDIMENTO.rotulo_entrega_manual, (v) => { cfg.ATENDIMENTO.rotulo_entrega_manual = v; });
    bind('input-atd-badge', () => cfg.ATENDIMENTO.rotulo_badge_painel, (v) => { cfg.ATENDIMENTO.rotulo_badge_painel = v; });
    bind('input-atd-voltar', () => cfg.ATENDIMENTO.link_voltar_painel, (v) => { cfg.ATENDIMENTO.link_voltar_painel = v; });
    bind('input-atd-novo', () => cfg.ATENDIMENTO.link_novo_pedido, (v) => { cfg.ATENDIMENTO.link_novo_pedido = v; });
    bind('input-atd-btn-registrar', () => cfg.ATENDIMENTO.btn_confirmar_pedido, (v) => { cfg.ATENDIMENTO.btn_confirmar_pedido = v; });
    bind('input-atd-btn-zap', () => cfg.ATENDIMENTO.btn_confirmar_whatsapp, (v) => { cfg.ATENDIMENTO.btn_confirmar_whatsapp = v; });
    bind('input-atd-modo', () => cfg.ATENDIMENTO.modo_padrao || 'retirada', (v) => { cfg.ATENDIMENTO.modo_padrao = v; });
    bind('chk-atd-whatsapp', () => !!cfg.ATENDIMENTO.abrir_whatsapp, (v) => { cfg.ATENDIMENTO.abrir_whatsapp = v; });

    bind('input-cmd-via', () => cfg.COMANDA.titulo_via_cozinha, (v) => { cfg.COMANDA.titulo_via_cozinha = v; });
    bind('input-cmd-balcao', () => cfg.COMANDA.texto_canal_balcao, (v) => { cfg.COMANDA.texto_canal_balcao = v; });
    bind('input-cmd-rodape-cozinha', () => cfg.COMANDA.rodape_cozinha, (v) => { cfg.COMANDA.rodape_cozinha = v; });
    bind('input-cmd-rodape-completa', () => cfg.COMANDA.rodape_completa, (v) => { cfg.COMANDA.rodape_completa = v; });
    bind('input-cmd-instrucao', () => cfg.COMANDA.cozinha_instrucao, (v) => { cfg.COMANDA.cozinha_instrucao = v; });
    bind('input-cmd-btn-pronto', () => cfg.COMANDA.cozinha_btn_pronto, (v) => { cfg.COMANDA.cozinha_btn_pronto = v; });
    bind('input-cmd-btn-reimp', () => cfg.COMANDA.cozinha_btn_imprimir, (v) => { cfg.COMANDA.cozinha_btn_imprimir = v; });
    bind('input-cmd-painel-on', () => cfg.COMANDA.painel_imprimir_ligado, (v) => { cfg.COMANDA.painel_imprimir_ligado = v; });
    bind('input-cmd-painel-off', () => cfg.COMANDA.painel_imprimir_desligado, (v) => { cfg.COMANDA.painel_imprimir_desligado = v; });
    bind('chk-cmd-tel-cozinha', () => cfg.COMANDA.mostrar_telefone_cozinha !== false, (v) => { cfg.COMANDA.mostrar_telefone_cozinha = v; });
    bind('chk-cmd-pag-cozinha', () => !!cfg.COMANDA.mostrar_pagamento_cozinha, (v) => { cfg.COMANDA.mostrar_pagamento_cozinha = v; });
    bind('chk-cmd-painel-auto', () => cfg.COMANDA.painel_imprimir_auto !== false, (v) => { cfg.COMANDA.painel_imprimir_auto = v; });

    bind('input-rel-titulo', () => cfg.RELATORIO.titulo, (v) => { cfg.RELATORIO.titulo = v; aplicarRotulosRelatorio(); });
    bind('input-rel-sub', () => cfg.RELATORIO.subtitulo, (v) => { cfg.RELATORIO.subtitulo = v; aplicarRotulosRelatorio(); });
    bind('input-rel-mais', () => cfg.RELATORIO.rotulo_mais_vendidos, (v) => { cfg.RELATORIO.rotulo_mais_vendidos = v; aplicarRotulosRelatorio(); });
    bind('input-rel-menos', () => cfg.RELATORIO.rotulo_menos_vendidos, (v) => { cfg.RELATORIO.rotulo_menos_vendidos = v; aplicarRotulosRelatorio(); });
    bind('input-rel-tabela', () => cfg.RELATORIO.rotulo_tabela, (v) => { cfg.RELATORIO.rotulo_tabela = v; aplicarRotulosRelatorio(); });
    bind('input-rel-vazio', () => cfg.RELATORIO.vazio, (v) => { cfg.RELATORIO.vazio = v; });

    const linkAtd = document.getElementById('link-abrir-atendimento');
    if (linkAtd) linkAtd.href = adminPageUrl('atendimento.html');
    const linkAtdTopo = document.getElementById('link-atendimento');
    if (linkAtdTopo) linkAtdTopo.href = adminPageUrl('atendimento.html');

    const ABAS_TUTORIAL = [
        { id: '', rotulo: '— usar só o link —' },
        { id: 'identidade', rotulo: 'Minha loja' },
        { id: 'textos', rotulo: 'Frases' },
        { id: 'contato', rotulo: 'Endereço / WhatsApp' },
        { id: 'frete', rotulo: 'Entrega' },
        { id: 'pagamentos', rotulo: 'Pagamento' },
        { id: 'cardapio', rotulo: 'Cardápio' },
        { id: 'segmento', rotulo: 'Tipo de comida' },
        { id: 'relatorios', rotulo: 'O que vendeu' },
        { id: 'comandas', rotulo: 'Preparo / Comanda' },
        { id: 'equipe', rotulo: 'Equipe & Funcionários (RBAC)' },
        { id: 'entregadores', rotulo: 'Entregadores & GPS' },
        { id: 'financeiro', rotulo: 'Caixa & DRE' },
        { id: 'clientes', rotulo: 'Clientes, Cupons & Recuperação' },
        { id: 'estoque', rotulo: 'Estoque & CMV' },
        { id: 'territorio', rotulo: 'Território & Avaliações' },
        { id: 'integracoes', rotulo: 'PDV, Fiscal & Escala' },
        { id: 'atendimento', rotulo: 'Atendimento' },
        { id: 'tutorial', rotulo: 'Primeiros passos (edição)' },
        { id: 'conta', rotulo: 'Meu Plano' },
        { id: 'seguranca', rotulo: 'Senha e Assistente IA' }
    ];

    function slugPassoTutorial(texto, fallback) {
        const base = String(texto || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 48);
        return base || fallback || 'passo';
    }

    function chaveProgressoTutorial() {
        return (typeof TENANT !== 'undefined' && TENANT.storageKey)
            ? TENANT.storageKey('tutorial_progress')
            : 'tutorial_progress';
    }

    function lerProgressoTutorial() {
        try {
            const raw = localStorage.getItem(chaveProgressoTutorial());
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            return {};
        }
    }

    function atualizarGuiaInicio() {
        const tut = cfg.TUTORIAL || {};
        const card = document.getElementById('card-guia-inicio');
        if (!card) return;
        const ativo = tut.ativo !== false;
        card.hidden = !ativo;
        if (!ativo) return;

        const elTit = document.getElementById('guia-titulo');
        const elSub = document.getElementById('guia-subtitulo');
        const elProg = document.getElementById('guia-progresso');
        const elLista = document.getElementById('guia-lista-resumo');
        const linkTut = document.getElementById('link-tutorial-interativo');

        if (elTit) elTit.innerHTML = '<i class="fa-solid fa-route"></i> ' + String(tut.titulo || 'Primeiros passos');
        if (elSub) elSub.textContent = tut.subtitulo || '';
        if (linkTut) {
            linkTut.href = adminPageUrl('tutorial.html');
            linkTut.textContent = tut.btn_abrir || 'Abrir tutorial passo a passo';
        }

        const passos = Array.isArray(tut.passos) ? tut.passos : [];
        const prog = lerProgressoTutorial();
        let feitos = 0;
        passos.forEach((p, i) => {
            const id = p.id || slugPassoTutorial(p.titulo, 'p' + i);
            if (prog[id]) feitos += 1;
        });
        const rotulo = tut.texto_progresso || 'concluídos';
        if (elProg) {
            elProg.textContent = passos.length
                ? (feitos + ' de ' + passos.length + ' ' + rotulo)
                : 'Configure os passos na aba Primeiros passos.';
        }
        if (elLista) {
            elLista.innerHTML = passos.map((p) =>
                '<li><strong>' + String(p.titulo || 'Passo').replace(/</g, '&lt;') + '</strong> — '
                + String(p.texto || '').replace(/</g, '&lt;') + '</li>'
            ).join('');
        }
    }

    const boxPassosTut = document.getElementById('lista-passos-tutorial');
    function desenharPassosTutorial() {
        if (!boxPassosTut) return;
        const passos = cfg.TUTORIAL.passos;
        boxPassosTut.innerHTML = passos.map((p, i) => {
            const opts = ABAS_TUTORIAL.map((a) => {
                const sel = (p.aba || '') === a.id ? ' selected' : '';
                return '<option value="' + a.id + '"' + sel + '>' + a.rotulo + '</option>';
            }).join('');
            return '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin-bottom:10px;background:#f9fafb;">'
                + '<p style="margin:0 0 8px;font-size:0.85rem;color:#6b7280;">Passo ' + (i + 1) + ' · id: ' + String(p.id || '').replace(/</g, '&lt;') + '</p>'
                + '<input data-pt="' + i + '" data-f="titulo" value="' + String(p.titulo || '').replace(/"/g, '&quot;') + '" placeholder="Título" style="width:100%;margin-bottom:6px;padding:10px;border-radius:8px;border:1px solid #d1d5db;">'
                + '<textarea data-pt="' + i + '" data-f="texto" rows="2" placeholder="Explicação" style="width:100%;margin-bottom:6px;padding:10px;border-radius:8px;border:1px solid #d1d5db;">' + String(p.texto || '') + '</textarea>'
                + '<label style="display:block;margin-bottom:4px;font-weight:600;">Aba do painel</label>'
                + '<select data-pt="' + i + '" data-f="aba" style="width:100%;margin-bottom:6px;padding:10px;border-radius:8px;border:1px solid #d1d5db;">' + opts + '</select>'
                + '<input data-pt="' + i + '" data-f="link" value="' + String(p.link || '').replace(/"/g, '&quot;') + '" placeholder="Link (ex.: painel.html)" style="width:100%;margin-bottom:8px;padding:10px;border-radius:8px;border:1px solid #d1d5db;">'
                + '<button type="button" data-rm-pt="' + i + '" style="background:#ef4444;color:#fff;border:none;border-radius:8px;padding:8px 12px;cursor:pointer;">Remover passo</button>'
                + '</div>';
        }).join('');
        atualizarGuiaInicio();
    }
    desenharPassosTutorial();

    if (boxPassosTut) {
        boxPassosTut.addEventListener('input', (e) => {
            const i = e.target.dataset.pt;
            if (i == null || !cfg.TUTORIAL.passos[i]) return;
            const campo = e.target.dataset.f;
            cfg.TUTORIAL.passos[i][campo] = e.target.value;
            if (campo === 'titulo' && !cfg.TUTORIAL.passos[i].id) {
                cfg.TUTORIAL.passos[i].id = slugPassoTutorial(e.target.value, 'passo-' + i);
            }
            ctx.salvar();
            atualizarGuiaInicio();
        });
        boxPassosTut.addEventListener('change', (e) => {
            const i = e.target.dataset.pt;
            if (i == null || !cfg.TUTORIAL.passos[i] || e.target.dataset.f !== 'aba') return;
            cfg.TUTORIAL.passos[i].aba = e.target.value;
            ctx.salvar();
        });
        boxPassosTut.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-rm-pt]');
            if (!btn) return;
            cfg.TUTORIAL.passos.splice(Number(btn.dataset.rmPt), 1);
            desenharPassosTutorial();
            ctx.salvar();
        });
    }

    const addPasso = document.getElementById('btn-add-passo-tutorial');
    if (addPasso) addPasso.addEventListener('click', () => {
        const n = cfg.TUTORIAL.passos.length + 1;
        cfg.TUTORIAL.passos.push({
            id: 'novo-' + n,
            titulo: 'Novo passo ' + n,
            texto: '',
            aba: 'identidade',
            link: ''
        });
        desenharPassosTutorial();
        ctx.salvar();
    });

    bind('chk-tutorial-ativo', () => cfg.TUTORIAL.ativo !== false, (v) => { cfg.TUTORIAL.ativo = v; atualizarGuiaInicio(); });
    bind('input-tut-titulo', () => cfg.TUTORIAL.titulo, (v) => { cfg.TUTORIAL.titulo = v; atualizarGuiaInicio(); });
    bind('input-tut-sub', () => cfg.TUTORIAL.subtitulo, (v) => { cfg.TUTORIAL.subtitulo = v; atualizarGuiaInicio(); });
    bind('input-tut-intro', () => cfg.TUTORIAL.intro, (v) => { cfg.TUTORIAL.intro = v; });
    bind('input-tut-btn-abrir', () => cfg.TUTORIAL.btn_abrir, (v) => { cfg.TUTORIAL.btn_abrir = v; atualizarGuiaInicio(); });
    bind('input-tut-btn-ir', () => cfg.TUTORIAL.btn_ir_passo, (v) => { cfg.TUTORIAL.btn_ir_passo = v; });
    bind('input-tut-btn-marca', () => cfg.TUTORIAL.btn_marcar, (v) => { cfg.TUTORIAL.btn_marcar = v; });
    bind('input-tut-btn-desmarca', () => cfg.TUTORIAL.btn_desmarcar, (v) => { cfg.TUTORIAL.btn_desmarcar = v; });
    bind('input-tut-progresso', () => cfg.TUTORIAL.texto_progresso, (v) => { cfg.TUTORIAL.texto_progresso = v; atualizarGuiaInicio(); });
    bind('input-tut-video-rotulo', () => cfg.TUTORIAL.rotulo_video, (v) => { cfg.TUTORIAL.rotulo_video = v; });
    bind('input-tut-video', () => cfg.TUTORIAL.video_url, (v) => { cfg.TUTORIAL.video_url = v; });

    const linkPreviewTut = document.getElementById('link-preview-tutorial');
    if (linkPreviewTut) linkPreviewTut.href = adminPageUrl('tutorial.html');

    function aplicarSimplicidadeNaTela() {
        const sim = cfg.SIMPLICIDADE || {};
        const tut = cfg.TUTORIAL || {};
        const mapTexto = {
            'admin-titulo-principal': sim.titulo_painel,
            'admin-subtitulo-principal': sim.subtitulo_painel,
            'admin-dica-abas': sim.dica_abas,
            'sim-regra-1': sim.regra_1,
            'sim-regra-2': sim.regra_2,
            'sim-regra-3': sim.regra_3,
            'sim-lem-texto-dom': sim.lembrete_salvar
        };
        Object.keys(mapTexto).forEach((id) => {
            const el = document.getElementById(id);
            if (el && mapTexto[id]) el.textContent = mapTexto[id];
        });
        const lemTit = document.getElementById('sim-lem-titulo-dom');
        if (lemTit && sim.lembrete_salvar_titulo) {
            lemTit.innerHTML = '<i class="fa-solid fa-cloud-check"></i> ' + String(sim.lembrete_salvar_titulo).replace(/</g, '&lt;');
        }
        const paTitulo = tut.primeiro_acesso_titulo || 'Bem-vindo!';
        const elBvTit = document.getElementById('modal-bv-titulo');
        const elBvTxt = document.getElementById('modal-bv-texto');
        const elBvBtnT = document.getElementById('modal-bv-btn-tutorial');
        const elBvBtnD = document.getElementById('modal-bv-btn-depois');
        if (elBvTit) elBvTit.textContent = paTitulo;
        if (elBvTxt) elBvTxt.textContent = tut.primeiro_acesso_texto || '';
        if (elBvBtnT) {
            elBvBtnT.textContent = tut.primeiro_acesso_btn_tutorial || 'Abrir passo a passo';
            elBvBtnT.href = adminPageUrl('tutorial.html');
        }
        if (elBvBtnD) elBvBtnD.textContent = tut.primeiro_acesso_btn_depois || 'Agora não';
    }

    function chaveBoasVindas() {
        return (typeof TENANT !== 'undefined' && TENANT.storageKey)
            ? TENANT.storageKey('admin_boas_vindas_visto')
            : 'admin_boas_vindas_visto';
    }

    function fecharBoasVindas(marcarVisto) {
        const modal = document.getElementById('modal-boas-vindas');
        if (modal) modal.hidden = true;
        if (marcarVisto) {
            try { localStorage.setItem(chaveBoasVindas(), '1'); } catch (e) { /* */ }
        }
    }

    function tentarBoasVindas() {
        const modalNivel = document.getElementById('modal-nivel-boas-vindas');
        if (modalNivel && !modalNivel.hidden) return;
        const tut = cfg.TUTORIAL || {};
        if (tut.primeiro_acesso_ativo === false) return;
        try {
            if (localStorage.getItem(chaveBoasVindas()) === '1') return;
        } catch (e) { return; }
        const modal = document.getElementById('modal-boas-vindas');
        if (!modal) return;
        aplicarSimplicidadeNaTela();
        modal.hidden = false;
        const btnDepois = document.getElementById('modal-bv-btn-depois');
        if (btnDepois && !btnDepois.dataset.ouvinte) {
            btnDepois.dataset.ouvinte = '1';
            btnDepois.addEventListener('click', () => {
                fecharBoasVindas(true);
                const ir = window.__pzAtivarAbaAdmin || ativarAbaAdmin;
                if (typeof ir === 'function') ir('tutorial');
            });
        }
        const btnTut = document.getElementById('modal-bv-btn-tutorial');
        if (btnTut && !btnTut.dataset.ouvinte) {
            btnTut.dataset.ouvinte = '1';
            btnTut.addEventListener('click', () => fecharBoasVindas(true));
        }
    }

    aplicarSimplicidadeNaTela();

    bind('chk-primeiro-acesso', () => cfg.TUTORIAL.primeiro_acesso_ativo !== false, (v) => { cfg.TUTORIAL.primeiro_acesso_ativo = v; });
    bind('input-pa-titulo', () => cfg.TUTORIAL.primeiro_acesso_titulo, (v) => { cfg.TUTORIAL.primeiro_acesso_titulo = v; aplicarSimplicidadeNaTela(); });
    bind('input-pa-texto', () => cfg.TUTORIAL.primeiro_acesso_texto, (v) => { cfg.TUTORIAL.primeiro_acesso_texto = v; aplicarSimplicidadeNaTela(); });
    bind('input-pa-btn-tut', () => cfg.TUTORIAL.primeiro_acesso_btn_tutorial, (v) => { cfg.TUTORIAL.primeiro_acesso_btn_tutorial = v; aplicarSimplicidadeNaTela(); });
    bind('input-pa-btn-depois', () => cfg.TUTORIAL.primeiro_acesso_btn_depois, (v) => { cfg.TUTORIAL.primeiro_acesso_btn_depois = v; aplicarSimplicidadeNaTela(); });

    bind('input-sim-titulo', () => cfg.SIMPLICIDADE.titulo_painel, (v) => { cfg.SIMPLICIDADE.titulo_painel = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-sub', () => cfg.SIMPLICIDADE.subtitulo_painel, (v) => { cfg.SIMPLICIDADE.subtitulo_painel = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-abas', () => cfg.SIMPLICIDADE.dica_abas, (v) => { cfg.SIMPLICIDADE.dica_abas = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-regra1', () => cfg.SIMPLICIDADE.regra_1, (v) => { cfg.SIMPLICIDADE.regra_1 = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-regra2', () => cfg.SIMPLICIDADE.regra_2, (v) => { cfg.SIMPLICIDADE.regra_2 = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-regra3', () => cfg.SIMPLICIDADE.regra_3, (v) => { cfg.SIMPLICIDADE.regra_3 = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-lem-titulo', () => cfg.SIMPLICIDADE.lembrete_salvar_titulo, (v) => { cfg.SIMPLICIDADE.lembrete_salvar_titulo = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-lem-texto', () => cfg.SIMPLICIDADE.lembrete_salvar, (v) => { cfg.SIMPLICIDADE.lembrete_salvar = v; aplicarSimplicidadeNaTela(); });
    bind('input-sim-login-titulo', () => cfg.SIMPLICIDADE.login_titulo, (v) => { cfg.SIMPLICIDADE.login_titulo = v; });
    bind('input-sim-login-dica', () => cfg.SIMPLICIDADE.login_dica, (v) => { cfg.SIMPLICIDADE.login_dica = v; });
    bind('input-sim-login-btn', () => cfg.SIMPLICIDADE.login_btn, (v) => { cfg.SIMPLICIDADE.login_btn = v; });
    bind('input-sim-painel', () => (cfg.AJUDA.painel && cfg.AJUDA.painel.intro) || cfg.SIMPLICIDADE.painel_instrucao, (v) => {
        if (!cfg.AJUDA.painel) cfg.AJUDA.painel = {};
        cfg.AJUDA.painel.intro = v;
        cfg.SIMPLICIDADE.painel_instrucao = v;
    });

    function aplicarAjudaAdminAbas() {
        const mapa = (cfg.AJUDA && cfg.AJUDA.admin) ? cfg.AJUDA.admin : {};
        document.querySelectorAll('[data-ajuda-aba]').forEach((el) => {
            const chave = el.dataset.ajudaAba;
            if (chave && mapa[chave]) el.textContent = mapa[chave];
        });
    }

    const boxAjudaFerr = document.getElementById('lista-ajuda-painel-ferramentas');
    const boxAjudaCol = document.getElementById('lista-ajuda-painel-colunas');
    const boxAjudaCozFerr = document.getElementById('lista-ajuda-cozinha-ferramentas');
    const boxAjudaCozFichas = document.getElementById('lista-ajuda-cozinha-fichas');
    const boxAjudaCardPassos = document.getElementById('lista-ajuda-cardapio-passos');

    function desenharAjudaPainelListas() {
        const ferr = cfg.AJUDA.painel.ferramentas || [];
        const cols = cfg.AJUDA.painel.colunas || [];
        const cozFerr = cfg.AJUDA.cozinha.ferramentas || [];
        const cozFichas = cfg.AJUDA.cozinha.fichas || [];
        const cardPassos = cfg.AJUDA.cardapio.passos || [];
        if (boxAjudaFerr) {
            boxAjudaFerr.innerHTML = ferr.map((f, i) =>
                '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin-bottom:8px;background:#f9fafb;">'
                + '<input data-af="' + i + '" data-f="titulo" value="' + String(f.titulo || '').replace(/"/g, '&quot;') + '" placeholder="Nome do botão" style="width:100%;margin-bottom:6px;padding:10px;">'
                + '<textarea data-af="' + i + '" data-f="texto" rows="2" placeholder="Explicação simples" style="width:100%;padding:10px;">' + String(f.texto || '') + '</textarea>'
                + '<p style="margin:6px 0 0;font-size:0.85rem;color:#6b7280;">id: ' + String(f.id || '') + '</p></div>'
            ).join('');
        }
        if (boxAjudaCol) {
            boxAjudaCol.innerHTML = cols.map((c, i) =>
                '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin-bottom:8px;background:#f9fafb;">'
                + '<input data-ac="' + i + '" data-f="titulo" value="' + String(c.titulo || '').replace(/"/g, '&quot;') + '" placeholder="Nome da coluna" style="width:100%;margin-bottom:6px;padding:10px;">'
                + '<textarea data-ac="' + i + '" data-f="texto" rows="2" placeholder="O que fazer nesta coluna" style="width:100%;padding:10px;">' + String(c.texto || '') + '</textarea>'
                + '</div>'
            ).join('');
        }
        if (boxAjudaCozFerr) {
            boxAjudaCozFerr.innerHTML = cozFerr.map((f, i) =>
                '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin-bottom:8px;background:#f0fdfa;">'
                + '<input data-cf="' + i + '" data-f="titulo" value="' + String(f.titulo || '').replace(/"/g, '&quot;') + '" style="width:100%;margin-bottom:6px;padding:10px;">'
                + '<textarea data-cf="' + i + '" data-f="texto" rows="2" style="width:100%;padding:10px;">' + String(f.texto || '') + '</textarea>'
                + '<p style="margin:6px 0 0;font-size:0.85rem;color:#6b7280;">id: ' + String(f.id || '') + '</p></div>'
            ).join('');
        }
        if (boxAjudaCozFichas) {
            boxAjudaCozFichas.innerHTML = cozFichas.map((f, i) =>
                '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin-bottom:8px;background:#fff7ed;">'
                + '<input data-cz="' + i + '" data-f="titulo" value="' + String(f.titulo || '').replace(/"/g, '&quot;') + '" style="width:100%;margin-bottom:6px;padding:10px;">'
                + '<textarea data-cz="' + i + '" data-f="texto" rows="2" style="width:100%;padding:10px;">' + String(f.texto || '') + '</textarea></div>'
            ).join('');
        }
        if (boxAjudaCardPassos) {
            boxAjudaCardPassos.innerHTML = cardPassos.map((p, i) =>
                '<div style="border:1px solid #fed7aa;border-radius:10px;padding:10px;margin-bottom:8px;background:#fffbeb;">'
                + '<input data-cp="' + i + '" data-f="titulo" value="' + String(p.titulo || '').replace(/"/g, '&quot;') + '" style="width:100%;margin-bottom:6px;padding:10px;">'
                + '<textarea data-cp="' + i + '" data-f="texto" rows="2" style="width:100%;padding:10px;">' + String(p.texto || '') + '</textarea></div>'
            ).join('');
        }
        aplicarAjudaAdminAbas();
    }
    desenharAjudaPainelListas();

    if (boxAjudaFerr) {
        boxAjudaFerr.addEventListener('input', (e) => {
            const i = e.target.dataset.af;
            if (i == null || !cfg.AJUDA.painel.ferramentas[i]) return;
            cfg.AJUDA.painel.ferramentas[i][e.target.dataset.f] = e.target.value;
            ctx.salvar();
        });
    }
    if (boxAjudaCol) {
        boxAjudaCol.addEventListener('input', (e) => {
            const i = e.target.dataset.ac;
            if (i == null || !cfg.AJUDA.painel.colunas[i]) return;
            cfg.AJUDA.painel.colunas[i][e.target.dataset.f] = e.target.value;
            ctx.salvar();
        });
    }
    if (boxAjudaCozFerr) {
        boxAjudaCozFerr.addEventListener('input', (e) => {
            const i = e.target.dataset.cf;
            if (i == null || !cfg.AJUDA.cozinha.ferramentas[i]) return;
            cfg.AJUDA.cozinha.ferramentas[i][e.target.dataset.f] = e.target.value;
            ctx.salvar();
        });
    }
    if (boxAjudaCozFichas) {
        boxAjudaCozFichas.addEventListener('input', (e) => {
            const i = e.target.dataset.cz;
            if (i == null || !cfg.AJUDA.cozinha.fichas[i]) return;
            cfg.AJUDA.cozinha.fichas[i][e.target.dataset.f] = e.target.value;
            ctx.salvar();
        });
    }
    if (boxAjudaCardPassos) {
        boxAjudaCardPassos.addEventListener('input', (e) => {
            const i = e.target.dataset.cp;
            if (i == null || !cfg.AJUDA.cardapio.passos[i]) return;
            cfg.AJUDA.cardapio.passos[i][e.target.dataset.f] = e.target.value;
            ctx.salvar();
        });
    }

    bind('input-ajuda-cozinha-fichas-tit', () => cfg.AJUDA.cozinha.fichas_titulo || '', (v) => { cfg.AJUDA.cozinha.fichas_titulo = v; });
    bind('chk-ajuda-cardapio-ativo', () => cfg.AJUDA.cardapio.ativo !== false, (v) => { cfg.AJUDA.cardapio.ativo = v; });
    bind('input-ajuda-card-titulo', () => cfg.AJUDA.cardapio.titulo || '', (v) => { cfg.AJUDA.cardapio.titulo = v; });
    bind('input-ajuda-card-intro', () => cfg.AJUDA.cardapio.intro || '', (v) => { cfg.AJUDA.cardapio.intro = v; });
    bind('input-ajuda-card-carrinho', () => cfg.AJUDA.cardapio.carrinho_flutuante || '', (v) => { cfg.AJUDA.cardapio.carrinho_flutuante = v; });
    bind('input-ajuda-card-modal-car', () => cfg.AJUDA.cardapio.modal_carrinho || '', (v) => { cfg.AJUDA.cardapio.modal_carrinho = v; });
    bind('input-ajuda-card-modal-end', () => cfg.AJUDA.cardapio.modal_endereco || '', (v) => { cfg.AJUDA.cardapio.modal_endereco = v; });
    bind('input-ajuda-card-frete', () => cfg.AJUDA.cardapio.checkout_frete || '', (v) => { cfg.AJUDA.cardapio.checkout_frete = v; });
    bind('input-ajuda-card-final', () => cfg.AJUDA.cardapio.checkout_final || '', (v) => { cfg.AJUDA.cardapio.checkout_final = v; });

    bind('input-ajuda-cozinha-intro', () => (cfg.AJUDA.cozinha && cfg.AJUDA.cozinha.intro) || '', (v) => {
        if (!cfg.AJUDA.cozinha) cfg.AJUDA.cozinha = {};
        cfg.AJUDA.cozinha.intro = v;
    });
    bind('input-ajuda-entregador-intro', () => (cfg.AJUDA.entregador && cfg.AJUDA.entregador.intro) || '', (v) => {
        if (!cfg.AJUDA.entregador) cfg.AJUDA.entregador = {};
        cfg.AJUDA.entregador.intro = v;
    });
    bind('input-ajuda-atendimento-extra', () => (cfg.AJUDA.atendimento && cfg.AJUDA.atendimento.extra) || '', (v) => {
        if (!cfg.AJUDA.atendimento) cfg.AJUDA.atendimento = {};
        cfg.AJUDA.atendimento.extra = v;
    });

    function moedaRel(v) {
        return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',');
    }

    function aplicarRotulosRelatorio() {
        const r = cfg.RELATORIO || {};
        const map = {
            'rel-titulo': r.titulo,
            'rel-subtitulo': r.subtitulo,
            'rel-rotulo-mais': r.rotulo_mais_vendidos,
            'rel-rotulo-menos': r.rotulo_menos_vendidos,
            'rel-rotulo-tabela': r.rotulo_tabela,
            'rel-col-item': r.coluna_item,
            'rel-col-qtd': r.coluna_qtd,
            'rel-col-valor': r.coluna_valor,
            'rel-vazio': r.vazio
        };
        Object.keys(map).forEach((id) => {
            const el = document.getElementById(id);
            if (el && map[id]) el.textContent = map[id];
        });
    }
    aplicarRotulosRelatorio();

    const inputMes = document.getElementById('input-relatorio-mes');
    if (inputMes && !inputMes.value) {
        const d = new Date();
        inputMes.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    }

    function desenharListaRel(id, lista) {
        const el = document.getElementById(id);
        if (!el) return;
        if (!lista || !lista.length) {
            el.innerHTML = '<p style="color:#6b7280;margin:0;">—</p>';
            return;
        }
        el.innerHTML = '<ol style="margin:0;padding-left:1.2rem;">' + lista.map((item) =>
            '<li style="margin-bottom:6px;"><strong>' + escaparRel(String(item.nome)) + '</strong> — ' + item.quantidade + ' un.</li>'
        ).join('') + '</ol>';
    }

    function escaparRel(t) {
        return t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    async function carregarRelatorioVendas() {
        const user = sessionStorage.getItem('admin_user') || '';
        const pass = sessionStorage.getItem('admin_pass') || '';
        const mes = (inputMes && inputMes.value) || new Date().toISOString().slice(0, 7);
        const base = (typeof TENANT !== 'undefined' && TENANT.apiUrl) ? TENANT.apiUrl('relatorio_vendas.php') : 'relatorio_vendas.php';
        const url = base + '?user=' + encodeURIComponent(user) + '&pass=' + encodeURIComponent(pass) + '&mes=' + encodeURIComponent(mes)
            + ((typeof TENANT !== 'undefined' && TENANT.slug && TENANT.slug !== 'default') ? '&tenant=' + encodeURIComponent(TENANT.slug) : '');
        try {
            const res = await fetch(url);
            const data = await res.json();
            if (!data.success) {
                ctx.toast(data.message || 'Não foi possível carregar o relatório.', 'error');
                return;
            }
            const resumo = document.getElementById('rel-resumo');
            if (resumo && data.resumo) {
                resumo.innerHTML = '<div><small>Pedidos</small><strong style="display:block;font-size:1.4em;">' + data.resumo.pedidos + '</strong></div>'
                    + '<div><small>Itens</small><strong style="display:block;font-size:1.4em;">' + data.resumo.itens + '</strong></div>'
                    + '<div><small>Faturamento</small><strong style="display:block;font-size:1.4em;">' + moedaRel(data.resumo.faturamento) + '</strong></div>';
            }
            desenharListaRel('rel-mais', data.mais_vendidos);
            desenharListaRel('rel-menos', data.menos_vendidos);
            const corpo = document.getElementById('rel-corpo');
            const vazio = document.getElementById('rel-vazio');
            const tabela = document.getElementById('rel-tabela');
            if (!data.itens || !data.itens.length) {
                if (corpo) corpo.innerHTML = '';
                if (tabela) tabela.style.display = 'none';
                if (vazio) { vazio.style.display = 'block'; vazio.textContent = (cfg.RELATORIO.vazio || ''); }
                return;
            }
            if (tabela) tabela.style.display = '';
            if (vazio) vazio.style.display = 'none';
            if (corpo) {
                corpo.innerHTML = data.itens.map((item) =>
                    '<tr><td style="padding:8px;border-bottom:1px solid #eee;">' + escaparRel(item.nome) + '</td>'
                    + '<td style="padding:8px;text-align:right;border-bottom:1px solid #eee;">' + item.quantidade + '</td>'
                    + '<td style="padding:8px;text-align:right;border-bottom:1px solid #eee;">' + moedaRel(item.faturamento) + '</td></tr>'
                ).join('');
            }
        } catch (e) {
            ctx.toast('Erro de conexão ao carregar relatório.', 'error');
        }
    }

    const btnRel = document.getElementById('btn-carregar-relatorio');
    if (btnRel) btnRel.addEventListener('click', carregarRelatorioVendas);

    function renderizarPainelExpert() {
        const grid = document.getElementById('expert-resumo-grid');
        const txtCfg = document.getElementById('expert-json-config');
        const txtCard = document.getElementById('expert-json-cardapio');
        if (!grid && !txtCfg && !txtCard) return;

        const c = ctx.config || {};
        const end = c.ENDERECO || {};
        const f = c.FRETE || {};
        const slug = ctx.tenant || 'default';
        const base = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');
        const items = [
            { k: 'Tenant Slug', v: slug },
            { k: 'Nome da Empresa', v: c.NOME_LOJA || '—' },
            { k: 'CNPJ / Razão Social', v: (c.CNPJ || 'Não informado') + (c.RAZAO_SOCIAL ? ' · ' + c.RAZAO_SOCIAL : '') },
            { k: 'WhatsApp / Segmento', v: (c.WHATSAPP_NUMBER || '—') + ' · ' + (c.NICHO || 'lanchonete') },
            { k: 'Endereço Completo', v: [end.rua, end.numero, end.bairro, end.cidade, end.estado, end.cep].filter(Boolean).join(', ') || 'Não cadastrado' },
            { k: 'Coordenadas GPS & Raio', v: (end.lat != null ? end.lat : '0') + ', ' + (end.lng != null ? end.lng : '0') + ' · Raio: ' + (f.raio_max_km || 10) + ' km' },
            { k: 'Vitrine Pública', v: slug === 'default' ? base + 'index.html' : base + 'loja/' + encodeURIComponent(slug) + '/' },
            { k: 'Endpoints Principais', v: 'get_public_store.php?tenant=' + slug + ' | save_data.php?tenant=' + slug + ' | agente_api.php?tenant=' + slug }
        ];
        if (grid) {
            grid.innerHTML = items.map((it) =>
                '<div class="pz-expert-kv"><strong>' + String(it.k).replace(/</g, '&lt;') + '</strong><span>' + String(it.v).replace(/</g, '&lt;') + '</span></div>'
            ).join('');
        }
        if (txtCfg) txtCfg.value = JSON.stringify(ctx.config || {}, null, 2);
        if (txtCard) txtCard.value = JSON.stringify(ctx.getCardapio() || {}, null, 2);
    }

    window.__pzRenderPainelExpert = renderizarPainelExpert;

    (function vincularAcoesExpert() {
        document.getElementById('btn-expert-recarregar')?.addEventListener('click', () => {
            renderizarPainelExpert();
            ctx.toast('JSON atualizado com os dados atuais do painel.', 'success');
        });
        document.getElementById('btn-expert-aplicar')?.addEventListener('click', () => {
            try {
                const txtCfg = document.getElementById('expert-json-config');
                const txtCard = document.getElementById('expert-json-cardapio');
                if (txtCfg && txtCfg.value.trim()) {
                    const parsedCfg = JSON.parse(txtCfg.value);
                    if (!parsedCfg || typeof parsedCfg !== 'object' || Array.isArray(parsedCfg)) {
                        throw new Error('config.json precisa ser um objeto JSON válido.');
                    }
                    ctx.config = parsedCfg;
                }
                if (txtCard && txtCard.value.trim()) {
                    const parsedCard = JSON.parse(txtCard.value);
                    if (!parsedCard || typeof parsedCard !== 'object' || Array.isArray(parsedCard)) {
                        throw new Error('cardapio.json precisa ser um objeto JSON válido.');
                    }
                    ctx.setCardapio(parsedCard);
                }
                ctx.salvar();
                if (typeof window.__pzRenderEditor === 'function') window.__pzRenderEditor();
                if (typeof window.__pzMontarCategorias === 'function') window.__pzMontarCategorias();
                renderizarPainelExpert();
                ctx.toast('JSON aplicado! Clique no botão verde Salvar no topo para gravar no servidor.', 'success');
            } catch (err) {
                ctx.toast('Erro no JSON: ' + (err.message || 'sintaxe inválida.'), 'error');
            }
        });
        document.getElementById('btn-expert-baixar')?.addEventListener('click', () => {
            const pacote = {
                exported_at: new Date().toISOString(),
                tenant: ctx.tenant,
                config: ctx.config,
                cardapio: ctx.getCardapio()
            };
            const blob = new Blob([JSON.stringify(pacote, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'expert-' + (ctx.tenant || 'loja') + '.json';
            a.click();
            URL.revokeObjectURL(url);
        });
        document.getElementById('btn-expert-copiar-api')?.addEventListener('click', () => {
            const slug = encodeURIComponent(ctx.tenant || 'default');
            const base = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');
            const texto = [
                'Loja Pública: ' + base + 'loja/' + slug + '/',
                'GET Config/Cardápio: ' + base + 'get_public_store.php?tenant=' + slug,
                'POST Salvar Dados: ' + base + 'save_data.php?tenant=' + slug,
                'POST Agente IA: ' + base + 'agente_api.php?tenant=' + slug
            ].join('\n');
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(texto).then(() => ctx.toast('Endpoints copiados!', 'success'));
            }
        });
    })();

    function ativarAbaAdmin(tab) {
        if (!tab) return;
        const btn = document.querySelector('#admin-tabs [data-tab="' + tab + '"]');
        if (!btn) return;
        document.querySelectorAll('#admin-tabs button').forEach((b) => b.classList.toggle('ativo', b === btn));
        document.querySelectorAll('[data-painel]').forEach((sec) => {
            sec.hidden = sec.dataset.painel !== tab;
        });
        if (tab === 'relatorios') carregarRelatorioVendas();
        if (tab === 'expert-dados') renderizarPainelExpert();
        if (window.FoodGestaoAdmin && window.FoodGestaoAdmin.aoAtivarAba) {
            window.FoodGestaoAdmin.aoAtivarAba(tab);
        }
    }

    (function vincularConfigAgenteIA() {
        if (!cfg.AGENTE_IA) cfg.AGENTE_IA = {};
        const elNome = document.getElementById('input-agente-nome');
        const elMargem = document.getElementById('input-agente-margem');
        const elVitrine = document.getElementById('chk-agente-vitrine');
        if (elNome) {
            elNome.value = cfg.AGENTE_IA.nome || 'Copiloto Food IA';
            elNome.addEventListener('input', () => { cfg.AGENTE_IA.nome = elNome.value.trim() || 'Copiloto Food IA'; });
        }
        if (elMargem) {
            elMargem.value = cfg.AGENTE_IA.alerta_margem_minima != null ? cfg.AGENTE_IA.alerta_margem_minima : 25;
            elMargem.addEventListener('input', () => { cfg.AGENTE_IA.alerta_margem_minima = parseFloat(elMargem.value) || 25; });
        }
        if (elVitrine) {
            elVitrine.checked = cfg.AGENTE_IA.vitrine_ativo !== false;
            elVitrine.addEventListener('change', () => { cfg.AGENTE_IA.vitrine_ativo = !!elVitrine.checked; });
        }
    })();

    window.__pzAtivarAbaAdmin = ativarAbaAdmin;

    document.querySelectorAll('#admin-tabs button').forEach((btn) => {
        btn.addEventListener('click', () => {
            ativarAbaAdmin(btn.dataset.tab);
            if (typeof window.gravarEstadoAdminUi === 'function') window.gravarEstadoAdminUi();
        });
    });

    const tabUrlInicial = (function () {
        try { return new URLSearchParams(window.location.search).get('tab') || ''; } catch (e) { return ''; }
    })();

    (function tentarEscolhaNivelInicial() {
        const slug = ctx.tenant || 'default';
        const chaveConf = slug + '_nivel_confirmado';
        let confLocal = false;
        try { confLocal = localStorage.getItem(chaveConf) === '1'; } catch (e) { /* */ }
        if (window.PedidoZapModoAdmin && typeof window.PedidoZapModoAdmin.set === 'function') {
            let salvo = cfg.NIVEL_EXPERIENCIA || 'basico';
            try { salvo = localStorage.getItem(slug + '_modo_admin') || salvo; } catch (e) { /* */ }
            if (tabUrlInicial) {
                const btnAlvo = document.querySelector('#admin-tabs [data-tab="' + tabUrlInicial + '"]');
                const modoAlvo = btnAlvo ? (btnAlvo.getAttribute('data-modo') || '') : '';
                if (modoAlvo === 'expert') salvo = 'expert';
                else if (modoAlvo === 'avancado' && salvo === 'basico') salvo = 'avancado';
            }
            window.PedidoZapModoAdmin.set(salvo, { silenciarConfig: true, naoMarcarConfirmado: true });
        }
        if (!confLocal && !cfg.NIVEL_EXPERIENCIA_CONFIRMADO && !tabUrlInicial) {
            const modalNivel = document.getElementById('modal-nivel-boas-vindas');
            if (modalNivel) modalNivel.hidden = false;
        }
    })();

    try {
        if (tabUrlInicial) ativarAbaAdmin(tabUrlInicial);
        else if (typeof window.restaurarEstadoAdminUi === 'function') window.restaurarEstadoAdminUi();
    } catch (e) { /* URL inválida */ }

    tentarBoasVindas();

    async function restaurar(tipo) {
        const confirmacao = prompt('Digite ZERAR para confirmar: ' + tipo);
        if (confirmacao !== 'ZERAR') return;
        const saveUrl = (typeof TENANT !== 'undefined' && TENANT.apiUrl) ? TENANT.apiUrl('save_data.php') : 'save_data.php';
        const response = await fetch(saveUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                auth: { user: ctx.credenciais.user, pass: ctx.credenciais.pass },
                tenant: ctx.tenant,
                reset: tipo
            })
        });
        const result = await response.json();
        ctx.toast(result.success ? 'Restauração concluída.' : (result.message || 'Falha ao restaurar.'), result.success ? 'success' : 'error');
        if (result.success) setTimeout(() => location.reload(), 700);
    }
    const mapReset = { 'btn-reset-cardapio': 'cardapio', 'btn-reset-pedidos': 'pedidos', 'btn-reset-config': 'config' };
    Object.keys(mapReset).forEach((id) => {
        const btn = document.getElementById(id);
        if (btn) btn.addEventListener('click', () => restaurar(mapReset[id]));
    });
}
