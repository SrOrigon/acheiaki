(function () {
    if (sessionStorage.getItem('admin_master') !== '1' || !sessionStorage.getItem('admin_pass')) {
        window.location.href = 'index.html';
        return;
    }

    const auth = {
        user: sessionStorage.getItem('admin_user') || '',
        pass: sessionStorage.getItem('admin_pass') || ''
    };
    let lojas = [];
    let nichos = {};

    function api(body) {
        return fetch('saas_admin.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign({ auth: auth }, body))
        }).then((res) => res.json());
    }

    function escapar(texto) {
        return String(texto || '').replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[c]));
    }

    function fmtBrl(v) {
        return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    function rotuloStatusLoja(loja) {
        if (loja.status_efetivo === 'atrasado') return 'atraso ' + (loja.dias_atraso || 1) + '/2d';
        if (loja.status_efetivo === 'bloqueado') {
            if (loja.motivo === 'teste_encerrado') return 'teste acabou (shadowban)';
            if (loja.motivo === 'vencido') return 'shadowban (>2d)';
            return 'bloqueada';
        }
        return loja.status || 'ativo';
    }

    function desenhar() {
        const filtro = document.getElementById('filtro-status').value;
        const linhas = lojas.filter((loja) => !filtro || loja.status_efetivo === filtro || loja.status === filtro);
        document.getElementById('tabela-lojas').innerHTML = linhas.map((loja) => {
            const stEf = loja.status_efetivo || loja.status || 'ativo';
            const temZap = String(loja.whatsapp || '').replace(/\D/g, '').length >= 10;
            const precisaCobrar = stEf === 'atrasado' || stEf === 'bloqueado' || (loja.dias_restantes !== null && loja.dias_restantes <= 2);
            return '<tr>'
                + '<td><strong>' + escapar(loja.nome_empresa) + '</strong><br><code>' + escapar(loja.slug) + '</code><br>'
                + escapar(loja.nicho || '') + (loja.login ? '<br>Login: ' + escapar(loja.login) : '') + '</td>'
                + '<td><strong>' + escapar(loja.plano || 'Pro') + '</strong>' + (loja.ciclo_cobranca === 'anual' ? ' (anual)' : '')
                + (loja.grupo_rede ? '<br><small>Rede: ' + escapar(loja.grupo_rede) + '</small>' : '')
                + '<br>Venc.: ' + escapar(loja.vencimento || 'sem data')
                + (loja.encargo_reativacao_ativo ? '<br><small style="color:#b91c1c;font-weight:700;">Reativação (+10%): ' + fmtBrl(loja.valor_total_cobrar) + '</small>' : '')
                + '</td>'
                + '<td><span class="pill ' + escapar(stEf) + '">' + escapar(rotuloStatusLoja(loja)) + '</span>'
                + (loja.em_teste ? '<br>teste 30d' : '')
                + (loja.assinatura_status === 'authorized' ? '<br>💳 automática ativa' : '<br>⚡ ' + escapar(loja.modo_cobranca_preferido === 'recorrente' ? 'recorrente' : 'avulso'))
                + (loja.ultimo_pagamento ? '<br>pago em ' + escapar(loja.ultimo_pagamento) : '') + '</td>'
                + '<td class="acoes">'
                + '<button type="button" data-acao="entrar" data-slug="' + escapar(loja.slug) + '">Acessar painel</button>'
                + '<button type="button" class="sec" data-acao="clonar" data-slug="' + escapar(loja.slug) + '">🧬 Clonar</button>'
                + (temZap && precisaCobrar ? '<button type="button" class="sec" data-acao="cobrar" data-slug="' + escapar(loja.slug) + '">💬 Cobrar WhatsApp</button>' : '')
                + '<button type="button" class="sec" data-acao="plano" data-slug="' + escapar(loja.slug) + '">Trocar plano</button>'
                + '<button type="button" class="sec" data-acao="destaque" data-slug="' + escapar(loja.slug) + '">'
                + (loja.destaque ? '★ Destacada' : '☆ Destacar Mkt') + '</button>'
                + '<button type="button" class="sec" data-acao="senha" data-slug="' + escapar(loja.slug) + '">Nova senha</button>'
                + '<button type="button" class="' + (stEf === 'bloqueado' ? 'sec' : 'perigo') + '" data-acao="bloquear" data-slug="' + escapar(loja.slug) + '">'
                + (stEf === 'bloqueado' ? 'Reativar por 30 dias' : 'Bloquear') + '</button>'
                + (loja.slug !== 'default' && loja.slug !== 'loja-demonstracao-acheiaki'
                    ? '<button type="button" class="perigo" data-acao="excluir" data-slug="' + escapar(loja.slug) + '" style="background:#7f1d1d;">🗑️ Excluir</button>'
                    : '')
                + '</td></tr>';
        }).join('') || '<tr><td colspan="4">Nenhuma loja neste filtro.</td></tr>';
    }

    function carregar() {
        return api({ acao: 'listar' }).then((data) => {
            if (!data.success) {
                alert(data.message || 'Não foi possível carregar as lojas.');
                return;
            }
            lojas = data.lojas || [];
            nichos = data.nichos || {};
            const select = document.getElementById('novo-nicho');
            const optsNichos = Object.keys(nichos).map((chave) => {
                return '<option value="' + chave + '">' + escapar(nichos[chave].rotulo || chave) + '</option>';
            }).join('');
            select.innerHTML = optsNichos;
            const selClonarNicho = document.getElementById('clonar-nicho');
            if (selClonarNicho) selClonarNicho.innerHTML = optsNichos;
            const selOrigem = document.getElementById('clonar-origem');
            if (selOrigem) {
                selOrigem.innerHTML = '<option value="">-- Usar só categorias / itens digitados --</option>'
                    + '<option value="loja-demonstracao-acheiaki">Loja Demonstração AcheIAki (Multissetor pronta)</option>'
                    + lojas.filter((l) => l.slug && l.slug !== 'loja-demonstracao-acheiaki').map((l) => (
                        '<option value="' + escapar(l.slug) + '">' + escapar(l.nome_empresa || l.slug) + ' (' + escapar(l.slug) + ')</option>'
                    )).join('');
            }
            const saas = data.saas || {};
            document.getElementById('saas-nome').value = saas.nome_plataforma || '';
            document.getElementById('saas-zap').value = saas.suporte_whatsapp || '';
            const campoDominio = document.getElementById('saas-dominio');
            if (campoDominio) campoDominio.value = saas.dominio_base || '';
            const campoGsc = document.getElementById('saas-gsc-token');
            if (campoGsc) campoGsc.value = saas.google_site_verification || '';
            const baseAtual = window.location.origin;
            const elSitemap = document.getElementById('aki-seo-sitemap-url');
            if (elSitemap) elSitemap.textContent = baseAtual + '/sitemap.xml';
            const elRobots = document.getElementById('aki-seo-robots-url');
            if (elRobots) elRobots.textContent = baseAtual + '/robots.txt';
            const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val || ''; };
            setVal('saas-razao-social', saas.razao_social);
            setVal('saas-email-comercial', saas.email_comercial || 'contato@acheiakionline.com');
            setVal('saas-endereco-comercial', saas.endereco_comercial);
            setVal('saas-cidade-atendimento', saas.cidade_atendimento);
            setVal('saas-horario-atendimento', saas.horario_atendimento);
            const campoDpo = document.getElementById('saas-dpo-email');
            if (campoDpo) campoDpo.value = saas.dpo_email || 'privacidade@acheiakionline.com';
            const campoCnpj = document.getElementById('saas-cnpj');
            if (campoCnpj) campoCnpj.value = saas.cnpj_plataforma || '';
            mostrarCobranca(saas);
            mostrarIntegracoes(data.integracoes || {});
            mostrarBanco(data.db_config || {});
            desenhar();
            desenharFunil(data.funil || null);
            desenharIndicacoes(data.indicacoes || []);
        });
    }

    function desenharFunil(funil) {
        const tb = document.getElementById('tabela-funil');
        if (!tb) return;
        if (!funil) {
            tb.innerHTML = '<tr><td colspan="4">Nenhum evento do funil registrado ainda.</td></tr>';
            return;
        }
        const rotulos = [
            ['visita_vender', '1. Visitas na página de vendas'],
            ['clique_demo', '2. Cliques na demo do painel'],
            ['uso_simulador', '3. Uso do simulador de economia'],
            ['cad_inicio', '4a. Início de cadastro'],
            ['cad_etapa_1', '4b. Cadastro — Etapa 1 (Conta)'],
            ['cad_etapa_2', '4c. Cadastro — Etapa 2 (Loja)'],
            ['cad_etapa_3', '4d. Cadastro — Etapa 3 (Endereço)'],
            ['cad_etapa_4', '4e. Cadastro — Etapa 4 (Plano/Aceite)'],
            ['cad_concluido', '5. Cadastros concluídos'],
            ['primeiro_produto', '6. Lojas com 1º produto salvo'],
            ['primeiro_pedido', '7. Lojas com 1º pedido recebido'],
        ];
        const u7 = funil.ultimos_7_dias || {};
        const sa = funil.semana_atual_contagens || {};
        const tot = funil.totais || {};
        tb.innerHTML = rotulos.map(([k, nome]) => (
            '<tr><td><strong>' + escapar(nome) + '</strong></td>'
            + '<td>' + Number(u7[k] || 0) + '</td>'
            + '<td>' + Number(sa[k] || 0) + '</td>'
            + '<td>' + Number(tot[k] || 0) + '</td></tr>'
        )).join('');
    }

    function desenharIndicacoes(lista) {
        const tb = document.getElementById('tabela-indicacoes');
        if (!tb) return;
        if (!Array.isArray(lista) || !lista.length) {
            tb.innerHTML = '<tr><td colspan="4">Nenhuma indicação recebida dos moradores ainda.</td></tr>';
            return;
        }
        tb.innerHTML = lista.map((ind) => {
            const st = ind.status || 'pendente';
            const votos = Number(ind.pedidos_indicacao || 1);
            const telLimpo = String(ind.contato || '').replace(/\D/g, '');
            const msgConv = 'Olá, pessoal da ' + (ind.nome_loja || 'loja') + '! ' + votos + ' morador(es) de ' + (ind.bairro || 'sua região') + ' indicaram vocês no AcheIAki para pedir direto sem taxa de aplicativo! Querem testar 30 dias grátis no plano Start com tudo pronto? ' + window.location.origin + '/cadastro.html';
            const waUrl = telLimpo.length >= 10
                ? 'https://wa.me/' + (telLimpo.length <= 11 ? '55' + telLimpo : telLimpo) + '?text=' + encodeURIComponent(msgConv)
                : 'https://wa.me/?text=' + encodeURIComponent(msgConv);
            return '<tr>'
                + '<td><strong>' + escapar(ind.nome_loja) + '</strong><br><small>Por: ' + escapar(ind.quem_indicou || 'Morador') + '</small></td>'
                + '<td>' + escapar(ind.bairro || '—') + '<br><small>' + escapar(ind.contato || 'sem contato') + '</small></td>'
                + '<td><strong>' + votos + ' voto(s)</strong></td>'
                + '<td class="acoes">'
                + '<span class="pill ' + escapar(st) + '">' + escapar(st) + '</span> '
                + '<a href="' + waUrl + '" target="_blank" rel="noopener" class="sec" style="display:inline-block;padding:6px 10px;border-radius:8px;background:#15803d;color:#fff;text-decoration:none;font-size:0.82rem;font-weight:700;">💬 Convidar no Zap</a> '
                + '<button type="button" class="sec" data-ind-status="' + escapar(ind.id) + '" data-next="' + (st === 'abordada' ? 'cadastrada' : 'abordada') + '">' + (st === 'abordada' ? 'Marcar Cadastrada' : 'Marcar Abordada') + '</button>'
                + '</td></tr>';
        }).join('');
        tb.querySelectorAll('[data-ind-status]').forEach((b) => {
            b.addEventListener('click', () => {
                api({ acao: 'indicar_status', id: b.dataset.indStatus, status: b.dataset.next }).then((r) => {
                    if (r && r.indicacoes) desenharIndicacoes(r.indicacoes);
                });
            });
        });
    }

    function mostrarBanco(db) {
        const st = document.getElementById('db-status');
        if (!st) return;
        const set = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.value = v; };
        set('db-driver', db.driver || 'mysql');
        set('db-host', db.host || 'localhost');
        set('db-port', db.port || (db.driver === 'pgsql' ? '5432' : '3306'));
        set('db-name', db.database || '');
        set('db-user', db.username || '');
        const chk = document.getElementById('db-enabled');
        if (chk) chk.checked = Boolean(db.enabled);
        const inpPass = document.getElementById('db-pass');
        if (inpPass) {
            inpPass.value = '';
            inpPass.placeholder = db.password_configurada ? 'Senha salva. Deixe em branco para manter.' : 'Senha do banco';
        }
        if (db.conectado) {
            st.textContent = 'Conectado com sucesso' + (db.env_managed ? ' (via variáveis do Railway)' : '') + ' (' + (db.driver === 'pgsql' ? 'PostgreSQL' : 'MySQL/MariaDB') + ': ' + db.database + ').';
            st.style.color = '#166534';
        } else if (db.enabled) {
            st.textContent = 'Falha ao conectar: ' + (db.erro_conexao || 'verifique host, banco, usuário e senha.') + ' (fallback JSON em uso).';
            st.style.color = '#b91c1c';
        } else {
            st.textContent = 'Modo atual: JSON atômico em disco (conecte MySQL ou PostgreSQL no Railway para persistência em nuvem).';
            st.style.color = '#374151';
        }
    }

    function mostrarIntegracoes(integracoes) {
        const st = document.getElementById('int-status');
        if (!st) return;
        const okMaps = integracoes.google_maps_configurado && integracoes.google_maps_habilitado;
        const provIa = integracoes.ia_provider || 'local';
        const okGemini = !!integracoes.gemini_configurado;
        const okWpp = !!integracoes.wpp_configurado;
        const provWpp = integracoes.wpp_provider || 'evolution';
        st.textContent = 'CNPJ: ' + (integracoes.cnpj_habilitado ? 'ativo' : 'off')
            + ' · Google Maps: ' + (okMaps ? 'configurado' : 'pendente')
            + ' · Agente IA: ' + (provIa === 'gemini' ? (okGemini ? 'Gemini híbrido ativo' : 'Gemini selecionado (falta chave)') : '100% local')
            + ' · WhatsApp API (' + provWpp + '): ' + (okWpp ? 'conectado' : 'aguardando URL/Token');
        const campo = document.getElementById('int-google-key');
        if (campo) campo.placeholder = okMaps ? 'Chave salva. Digite outra para trocar.' : 'Cole a chave aqui';
        const selIa = document.getElementById('int-ia-provider');
        if (selIa) selIa.value = provIa;
        const campoIa = document.getElementById('int-ia-key');
        if (campoIa) campoIa.placeholder = okGemini ? 'Chave Gemini salva. Deixe em branco para manter.' : 'Opcional (AIza...)';
        const selWpp = document.getElementById('int-wpp-provider');
        if (selWpp) selWpp.value = provWpp;
        const inpWppUrl = document.getElementById('int-wpp-url');
        if (inpWppUrl) inpWppUrl.value = integracoes.wpp_api_url || '';
        const inpWppKey = document.getElementById('int-wpp-key');
        if (inpWppKey) inpWppKey.placeholder = integracoes.wpp_api_key_configurada ? 'Chave WhatsApp salva. Deixe em branco para manter.' : 'Global API Key ou Bearer Token';
        const inpWppSec = document.getElementById('int-wpp-secret');
        if (inpWppSec) inpWppSec.placeholder = integracoes.wpp_webhook_secret_configurado ? 'Segredo salvo. Deixe em branco para manter.' : 'Opcional (recomendado para Meta/Evolution)';
        const inpWppPid = document.getElementById('int-wpp-phone-id');
        if (inpWppPid) inpWppPid.value = integracoes.wpp_phone_id || '';
        const codeWppWh = document.getElementById('int-wpp-webhook');
        if (codeWppWh) codeWppWh.textContent = integracoes.wpp_webhook_url || (window.location.origin + '/whatsapp_webhook.php');
    }

    function mostrarCobranca(saas) {
        const precos = saas.planos_precos || {};
        const fmt = (v, def) => String((v && Number(v) > 0) ? v : def).replace('.', ',');
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal('saas-preco-essencial', fmt(precos.start || precos.essencial, 49.9));
        setVal('saas-preco-pro', fmt(precos.pro, 99.9));
        setVal('saas-preco-enterprise', fmt(precos.scale || precos.enterprise, 169.9));
        setVal('saas-desc-anual', saas.desconto_anual_pct != null ? saas.desconto_anual_pct : 20);
        setVal('saas-dias-teste', Math.min(30, Math.max(1, Number(saas.dias_teste_gratis != null ? saas.dias_teste_gratis : 30))));
        setVal('saas-tolerancia-dias', Math.min(2, Math.max(0, Number(saas.tolerancia_atraso_dias != null ? saas.tolerancia_atraso_dias : 2))));
        setVal('saas-multa-reativacao', Math.min(10, Math.max(0, Number(saas.multa_reativacao_pct != null ? saas.multa_reativacao_pct : 10))));

        document.getElementById('saas-mp-token').value = '';
        document.getElementById('saas-mp-token').placeholder = saas.mp_configurado
            ? 'Token salvo (termina em ' + saas.mp_token_final + '). Deixe vazio para manter.'
            : 'APP_USR-...';
        const pkEl = document.getElementById('saas-mp-public-key');
        if (pkEl) pkEl.value = saas.mp_public_key || '';
        const whEl = document.getElementById('saas-mp-webhook-secret');
        if (whEl) {
            whEl.value = '';
            whEl.placeholder = saas.mp_webhook_secret_configurado
                ? 'Segredo salvo com segurança. Deixe vazio para manter.'
                : 'Segredo HMAC do painel Mercado Pago';
        }
        const cidEl = document.getElementById('saas-mp-client-id');
        if (cidEl) cidEl.value = saas.mp_client_id || '';
        const csecEl = document.getElementById('saas-mp-client-secret');
        if (csecEl) {
            csecEl.value = '';
            csecEl.placeholder = saas.mp_client_configurado
                ? 'Client Secret salvo. Deixe vazio para manter.'
                : 'Secret do aplicativo MP';
        }
        document.getElementById('saas-webhook').textContent = saas.webhook_url || '';
        const redEl = document.getElementById('saas-mp-redirect-uri');
        if (redEl) redEl.textContent = saas.oauth_redirect_uri || '';
        const texto = saas.mp_configurado
            ? 'Mercado Pago conectado' + (saas.mp_modo_teste ? ' (MODO TESTE: cobranças não são reais)' : '') + (saas.mp_webhook_secret_configurado ? ' · Webhook HMAC ativo' : ' · Webhook sem segredo HMAC') + ' — cobrança ativa para os planos.'
            : 'Mercado Pago ainda não conectado: os lojistas verão a tabela de planos, mas sem botão de pagamento online.';
        document.getElementById('saas-mp-status').textContent = texto;
    }

    document.getElementById('filtro-status').addEventListener('change', desenhar);
    document.getElementById('btn-sair').addEventListener('click', () => {
        sessionStorage.removeItem('admin_logado');
        sessionStorage.removeItem('admin_master');
        sessionStorage.removeItem('admin_user');
        sessionStorage.removeItem('admin_pass');
        window.location.href = 'index.html';
    });

    document.getElementById('btn-criar').addEventListener('click', () => {
        api({
            acao: 'criar',
            nome_empresa: document.getElementById('novo-nome').value.trim(),
            razao_social: document.getElementById('novo-razao').value.trim(),
            slug: document.getElementById('novo-slug').value.trim().toLowerCase(),
            nicho: document.getElementById('novo-nicho').value,
            login: document.getElementById('novo-login').value.trim(),
            senha: document.getElementById('novo-senha').value,
            plano: document.getElementById('novo-plano').value,
            grupo_rede: ((document.getElementById('novo-grupo-rede') || {}).value || '').trim(),
            vencimento: document.getElementById('novo-vencimento').value
        }).then((data) => {
            if (!data.success) {
                alert(data.message || 'Não foi possível criar a loja.');
                return;
            }
            lojas = data.lojas || lojas;
            document.getElementById('novo-senha').value = '';
            desenhar();
            alert('Loja criada. O endereço fica em /loja/' + data.slug + '/');
        });
    });

    const btnClonar = document.getElementById('btn-clonar-vitrine');
    if (btnClonar) {
        btnClonar.addEventListener('click', () => {
            const nome = (document.getElementById('clonar-nome').value || '').trim();
            if (nome.length < 3) {
                alert('Informe o nome da loja piloto.');
                return;
            }
            btnClonar.disabled = true;
            api({
                acao: 'clonar_vitrine',
                nome_empresa: nome,
                whatsapp: (document.getElementById('clonar-whatsapp').value || '').trim(),
                bairro: (document.getElementById('clonar-bairro').value || '').trim(),
                cidade: (document.getElementById('clonar-cidade').value || '').trim(),
                nicho: (document.getElementById('clonar-nicho').value || 'lanchonete'),
                origem_slug: (document.getElementById('clonar-origem').value || '').trim(),
                taxa_entrega: Number(document.getElementById('clonar-taxa').value || 5),
                dias_cortesia: Number(document.getElementById('clonar-dias').value || 30),
                itens_rapidos: (document.getElementById('clonar-itens').value || '').trim()
            }).then((data) => {
                if (!data || !data.success) {
                    alert((data && data.message) || 'Erro ao clonar/criar loja piloto.');
                    return;
                }
                lojas = data.lojas || lojas;
                desenhar();
                const urlCompleta = window.location.origin + data.url_curta;
                const zapDigits = String(data.whatsapp || '').replace(/\D/g, '');
                const zapDest = zapDigits.length >= 10 ? (zapDigits.length <= 11 ? '55' + zapDigits : zapDigits) : '';
                const msgAbordagem = 'Olá! Já deixamos a vitrine da ' + data.nome_empresa + ' pronta no AcheIAki sem comissão, com ' + data.qtd_itens + ' item(ns) no ar para você testar 30 dias grátis: ' + urlCompleta + ' (Painel: ' + window.location.origin + '/' + data.url_admin + ' | Usuário: ' + data.login + ' | Senha: ' + data.senha_usada + ')';
                const boxRes = document.getElementById('clonar-resultado');
                if (boxRes) {
                    boxRes.hidden = false;
                    boxRes.innerHTML = '<strong>✅ Vitrine pronta em produção!</strong> (' + data.qtd_itens + ' item(ns))<br>'
                        + '<strong>Link direto:</strong> <a href="' + escapar(urlCompleta) + '" target="_blank" style="color:#065f46;font-weight:700;">' + escapar(urlCompleta) + '</a><br>'
                        + '<strong>Acesso lojista:</strong> usuário <code>' + escapar(data.login) + '</code> · senha <code>' + escapar(data.senha_usada) + '</code> · cortesia até <code>' + escapar(data.vencimento) + '</code><br>'
                        + '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">'
                        + '<a href="' + escapar(urlCompleta) + '" target="_blank" class="btn" style="text-decoration:none;background:#231915;">Abrir vitrine</a>'
                        + '<a href="https://wa.me/' + escapar(zapDest) + '?text=' + encodeURIComponent(msgAbordagem) + '" target="_blank" rel="noopener" class="btn" style="text-decoration:none;background:#15803d;">💬 Enviar pronto no WhatsApp do dono</a>'
                        + '</div>';
                }
                document.getElementById('clonar-nome').value = '';
                document.getElementById('clonar-whatsapp').value = '';
                document.getElementById('clonar-itens').value = '';
            }).finally(() => {
                btnClonar.disabled = false;
            });
        });
    }

    document.getElementById('master-user').value = auth.user;
    document.getElementById('btn-master').addEventListener('click', () => {
        const novoUser = document.getElementById('master-user').value.trim();
        const novaSenha = document.getElementById('master-senha').value;
        if (!novoUser || !novaSenha) {
            alert('Informe o usuário e a nova senha do painel master.');
            return;
        }
        api({ acao: 'trocar_master', novo_user: novoUser, nova_senha: novaSenha }).then((data) => {
            if (!data.success) {
                alert('Não foi possível atualizar o acesso master.');
                return;
            }
            auth.user = novoUser;
            auth.pass = novaSenha;
            fetch('login.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user: novoUser, pass: novaSenha })
            }).then((r) => r.json()).then((login) => {
                if (login && login.token) auth.pass = login.token;
                sessionStorage.setItem('admin_pass', auth.pass);
            }).catch(() => sessionStorage.setItem('admin_pass', auth.pass));
            sessionStorage.setItem('admin_user', novoUser);
            document.getElementById('master-senha').value = '';
            alert('Acesso master atualizado. A senha anterior deixa de funcionar.');
        });
    });

    document.getElementById('btn-integracoes').addEventListener('click', () => {
        const key = (document.getElementById('int-google-key').value || '').trim();
        const iaProv = (document.getElementById('int-ia-provider') || {}).value || 'local';
        const iaKey = ((document.getElementById('int-ia-key') || {}).value || '').trim();
        const wppProv = (document.getElementById('int-wpp-provider') || {}).value || 'evolution';
        const wppUrl = ((document.getElementById('int-wpp-url') || {}).value || '').trim();
        const wppKey = ((document.getElementById('int-wpp-key') || {}).value || '').trim();
        const wppSec = ((document.getElementById('int-wpp-secret') || {}).value || '').trim();
        const wppPid = ((document.getElementById('int-wpp-phone-id') || {}).value || '').trim();
        const body = {
            acao: 'salvar_integracoes',
            integracoes: {
                cnpj_habilitado: true,
                ia_provider: iaProv,
                wpp_provider: wppProv,
                wpp_api_url: wppUrl,
                wpp_phone_id: wppPid
            }
        };
        if (key) body.integracoes.google_maps_api_key = key;
        if (iaKey) body.integracoes.ia_api_key = iaKey;
        if (wppKey) body.integracoes.wpp_api_key = wppKey;
        if (wppSec) body.integracoes.wpp_webhook_secret = wppSec;
        api(body).then((data) => {
            if (data.integracoes) mostrarIntegracoes(data.integracoes);
            document.getElementById('int-google-key').value = '';
            const campoIa = document.getElementById('int-ia-key');
            if (campoIa) campoIa.value = '';
            const campoWppKey = document.getElementById('int-wpp-key');
            if (campoWppKey) campoWppKey.value = '';
            const campoWppSec = document.getElementById('int-wpp-secret');
            if (campoWppSec) campoWppSec.value = '';
            alert(data.success ? 'Integrações salvas.' : 'Não foi possível salvar.');
        });
    });

    const btnTestarWppPlat = document.getElementById('btn-testar-wpp-plat');
    if (btnTestarWppPlat) {
        btnTestarWppPlat.addEventListener('click', () => {
            const resEl = document.getElementById('int-wpp-teste-res');
            if (resEl) { resEl.textContent = 'Testando conexão...'; resEl.style.color = '#475569'; }
            btnTestarWppPlat.disabled = true;
            api({ acao: 'testar_whatsapp_plataforma' }).then((d) => {
                if (resEl) {
                    resEl.textContent = (d && d.message) || (d && d.success ? 'Conectado!' : 'Falha na conexão.');
                    resEl.style.color = (d && d.success) ? '#15803d' : '#b91c1c';
                }
            }).catch(() => {
                if (resEl) { resEl.textContent = 'Erro de rede ao testar.'; resEl.style.color = '#b91c1c'; }
            }).finally(() => {
                btnTestarWppPlat.disabled = false;
            });
        });
    }

    document.getElementById('btn-saas').addEventListener('click', () => {
        api({
            acao: 'salvar_saas',
            saas: {
                nome_plataforma: document.getElementById('saas-nome').value.trim(),
                razao_social: ((document.getElementById('saas-razao-social') || {}).value || '').trim(),
                suporte_whatsapp: document.getElementById('saas-zap').value.trim(),
                email_comercial: ((document.getElementById('saas-email-comercial') || {}).value || '').trim(),
                endereco_comercial: ((document.getElementById('saas-endereco-comercial') || {}).value || '').trim(),
                cidade_atendimento: ((document.getElementById('saas-cidade-atendimento') || {}).value || '').trim(),
                horario_atendimento: ((document.getElementById('saas-horario-atendimento') || {}).value || '').trim(),
                dominio_base: (document.getElementById('saas-dominio') || {}).value || '',
                google_site_verification: ((document.getElementById('saas-gsc-token') || {}).value || '').trim(),
                dpo_email: ((document.getElementById('saas-dpo-email') || {}).value || '').trim(),
                cnpj_plataforma: ((document.getElementById('saas-cnpj') || {}).value || '').trim(),
                planos_precos: {
                    start: ((document.getElementById('saas-preco-essencial') || {}).value || '49,90').trim(),
                    pro: ((document.getElementById('saas-preco-pro') || {}).value || '99,90').trim(),
                    scale: ((document.getElementById('saas-preco-enterprise') || {}).value || '169,90').trim()
                },
                desconto_anual_pct: Number(((document.getElementById('saas-desc-anual') || {}).value || 20)),
                dias_teste_gratis: Math.min(30, Math.max(1, Number(((document.getElementById('saas-dias-teste') || {}).value || 30)))),
                tolerancia_atraso_dias: Math.min(2, Math.max(0, Number(((document.getElementById('saas-tolerancia-dias') || {}).value != null ? document.getElementById('saas-tolerancia-dias').value : 2)))),
                multa_reativacao_pct: Math.min(10, Math.max(0, Number(((document.getElementById('saas-multa-reativacao') || {}).value != null ? document.getElementById('saas-multa-reativacao').value : 10)))),
                mp_access_token: ((document.getElementById('saas-mp-token') || {}).value || '').trim(),
                mp_public_key: ((document.getElementById('saas-mp-public-key') || {}).value || '').trim(),
                mp_webhook_secret: ((document.getElementById('saas-mp-webhook-secret') || {}).value || '').trim(),
                mp_client_id: ((document.getElementById('saas-mp-client-id') || {}).value || '').trim(),
                mp_client_secret: ((document.getElementById('saas-mp-client-secret') || {}).value || '').trim()
            }
        }).then((data) => {
            if (data.saas) mostrarCobranca(data.saas);
            alert(data.success ? 'Configurações salvas.' : 'Falha ao salvar.');
        });
    });

    const btnMpTest = document.getElementById('btn-saas-mp-testar');
    if (btnMpTest) {
        btnMpTest.addEventListener('click', () => {
            const msgEl = document.getElementById('saas-mp-teste-msg');
            if (msgEl) { msgEl.style.color = '#475569'; msgEl.textContent = 'Testando conexão com api.mercadopago.com...'; }
            const tokInput = ((document.getElementById('saas-mp-token') || {}).value || '').trim();
            fetch('mercadopago_api.php?action=testar_conexao_plataforma', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ auth: credenciais(), access_token: tokInput })
            }).then((r) => r.json()).then((res) => {
                if (msgEl) {
                    msgEl.style.color = res.success ? '#15803d' : '#b91c1c';
                    msgEl.textContent = res.message || (res.success ? 'Conectado!' : 'Falha na conexão.');
                }
            }).catch(() => {
                if (msgEl) { msgEl.style.color = '#b91c1c'; msgEl.textContent = 'Erro de rede ao testar Mercado Pago.'; }
            });
        });
    }

    document.getElementById('tabela-lojas').addEventListener('click', (evento) => {
        const botao = evento.target.closest('button');
        if (!botao) return;
        const slug = botao.dataset.slug;
        const loja = lojas.find((item) => item.slug === slug);
        if (!loja) return;
        if (botao.dataset.acao === 'entrar') {
            sessionStorage.setItem('pedidozap_tenant_slug', slug);
            window.location.href = 'admin.html?tenant=' + encodeURIComponent(slug);
            return;
        }
        if (botao.dataset.acao === 'clonar') {
            const selOrig = document.getElementById('clonar-origem');
            const cardClonar = document.getElementById('card-clonar-piloto');
            if (selOrig) selOrig.value = slug;
            if (cardClonar) cardClonar.scrollIntoView({ behavior: 'smooth' });
            const inpNome = document.getElementById('clonar-nome');
            if (inpNome) inpNome.focus();
            return;
        }
        if (botao.dataset.acao === 'cobrar') {
            const num = String(loja.whatsapp || '').replace(/\D/g, '');
            const zapNum = num.startsWith('55') ? num : ('55' + num);
            const urlPainelLoja = window.location.origin + '/loja/' + encodeURIComponent(slug) + '/admin.html';
            let msgCob = 'Olá, equipe ' + (loja.nome_empresa || slug) + '! Aqui é do suporte AcheIAki. ';
            if (loja.status_efetivo === 'bloqueado') {
                msgCob += 'Sua loja entrou em bloqueio/shadowban (vitrine oculta para compradores, mas todos os seus dados continuam 100% salvos). ';
                if (loja.encargo_reativacao_ativo) {
                    msgCob += 'Valor de reativação (+10% após 2 dias de atraso): ' + fmtBrl(loja.valor_total_cobrar) + '. ';
                }
                msgCob += 'Acesse a aba Mensalidade para regularizar na hora: ' + urlPainelLoja;
            } else if (loja.status_efetivo === 'atrasado') {
                msgCob += 'Identificamos pagamento vencido em ' + (loja.vencimento || '') + ' (dia ' + (loja.dias_atraso || 1) + ' de 2 da tolerância máxima). Regularize pelo valor normal (' + fmtBrl(loja.valor_normal) + ') antes de ' + (loja.data_bloqueio_prevista || '') + ' para evitar shadowban e acréscimo de 10%: ' + urlPainelLoja;
            } else {
                msgCob += 'Lembrete amigo: seu plano/teste vence em ' + (loja.vencimento || '') + '. Garanta a renovação ou ative o pagamento automático em: ' + urlPainelLoja;
            }
            window.open('https://wa.me/' + zapNum + '?text=' + encodeURIComponent(msgCob), '_blank', 'noopener');
            return;
        }
        if (botao.dataset.acao === 'plano') {
            const novoP = prompt('Informe o novo plano para ' + loja.nome_empresa + ':\nstart | pro | scale', loja.plano_slug || 'pro');
            if (!novoP) return;
            const novoGrupo = novoP.trim().toLowerCase() === 'scale'
                ? (prompt('Identificador do Grupo de Rede (deixe igual em todas as filiais desta empresa):', loja.grupo_rede || loja.slug) || '')
                : (loja.grupo_rede || '');
            api({ acao: 'atualizar', slug: slug, plano: novoP.trim().toLowerCase(), grupo_rede: novoGrupo.trim() }).then((data) => {
                if (data.success) {
                    lojas = data.lojas || lojas;
                    desenhar();
                    alert('Plano atualizado com sucesso.');
                }
            });
            return;
        }
        if (botao.dataset.acao === 'destaque') {
            api({ acao: 'atualizar', slug: slug, destaque: !loja.destaque }).then((data) => {
                if (data.success) {
                    lojas = data.lojas || lojas;
                    desenhar();
                }
            });
            return;
        }
        if (botao.dataset.acao === 'senha') {
            const senha = prompt('Nova senha do lojista ' + (loja.login || ''));
            if (!senha) return;
            api({ acao: 'redefinir_senha', slug: slug, login: loja.login, senha: senha }).then((data) => {
                alert(data.success ? 'Senha redefinida. A senha anterior não fica visível.' : (data.message || 'Falha ao redefinir.'));
            });
            return;
        }
        if (botao.dataset.acao === 'bloquear') {
            const status = loja.status === 'bloqueado' || loja.status_efetivo === 'bloqueado' ? 'ativo' : 'bloqueado';
            const extra = {};
            if (status === 'ativo') {
                const hoje = new Date();
                hoje.setDate(hoje.getDate() + 30);
                const mes = String(hoje.getMonth() + 1).padStart(2, '0');
                const dia = String(hoje.getDate()).padStart(2, '0');
                extra.vencimento = hoje.getFullYear() + '-' + mes + '-' + dia;
            }
            api(Object.assign({ acao: 'atualizar', slug: slug, status: status }, extra)).then((data) => {
                if (data.success) {
                    lojas = data.lojas || lojas;
                    desenhar();
                }
            });
            return;
        }
        if (botao.dataset.acao === 'excluir') {
            const nomeEx = loja.nome_empresa || slug;
            if (!confirm('ATENÇÃO: Excluir permanentemente a loja "' + nomeEx + '" (' + slug + ') e todos os seus pedidos, cardápio e cadastro? Esta ação não pode ser desfeita.')) {
                return;
            }
            api({ acao: 'excluir', slug: slug }).then((data) => {
                if (data.success) {
                    lojas = data.lojas || lojas.filter((l) => l.slug !== slug);
                    desenhar();
                    alert(data.message || 'Loja removida com sucesso.');
                } else {
                    alert(data.message || 'Não foi possível excluir a loja.');
                }
            });
        }
    });

    const btnDbSalvar = document.getElementById('btn-db-salvar');
    if (btnDbSalvar) {
        btnDbSalvar.addEventListener('click', () => {
            api({
                acao: 'salvar_db',
                migrar: true,
                db: {
                    driver: (document.getElementById('db-driver') || {}).value || 'mysql',
                    host: (document.getElementById('db-host') || {}).value || 'localhost',
                    port: (document.getElementById('db-port') || {}).value || '3306',
                    database: (document.getElementById('db-name') || {}).value || '',
                    username: (document.getElementById('db-user') || {}).value || '',
                    password: (document.getElementById('db-pass') || {}).value || '',
                    enabled: Boolean((document.getElementById('db-enabled') || {}).checked)
                }
            }).then((data) => {
                if (data.db_config) mostrarBanco(data.db_config);
                alert(data.message || (data.success ? 'Banco atualizado.' : 'Erro ao salvar banco.'));
            });
        });
    }

    const btnDbMigrar = document.getElementById('btn-db-migrar');
    if (btnDbMigrar) {
        btnDbMigrar.addEventListener('click', () => {
            api({ acao: 'migrar_sql' }).then((data) => {
                alert(data.message || (data.success ? 'Migração concluída.' : 'Erro na migração.'));
            });
        });
    }

    function formatarBytes(b) {
        const n = Number(b) || 0;
        if (n < 1024) return n + ' B';
        if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace('.', ',') + ' KB';
        return (n / (1024 * 1024)).toFixed(2).replace('.', ',') + ' MB';
    }

    function carregarUsoBanco() {
        const resumo = document.getElementById('uso-banco-resumo');
        const corpo = document.getElementById('uso-banco-tabela');
        if (!resumo || !corpo) return;
        resumo.textContent = 'Carregando...';
        api({ acao: 'uso_banco' }).then((data) => {
            if (!data.success) {
                resumo.textContent = data.message || 'Não foi possível ler o uso do banco.';
                corpo.innerHTML = '';
                return;
            }
            const sistema = Number(data.bytes_banco_total || 0) - Number(data.bytes_dados_sistema || 0);
            resumo.innerHTML = 'Dados de clientes e lojas: <strong>' + formatarBytes(data.bytes_dados_sistema)
                + '</strong> · Arquivos internos do próprio PostgreSQL (catálogo/WAL): <strong>' + formatarBytes(Math.max(0, sistema)) + '</strong>';
            corpo.innerHTML = (data.tabelas || []).map((t) => '<tr><td>' + escapar(t.rotulo) + '</td><td>'
                + Number(t.linhas || 0).toLocaleString('pt-BR') + '</td><td>' + formatarBytes(t.bytes) + '</td></tr>').join('');
        }).catch(() => {
            resumo.textContent = 'Sem conexão com o servidor.';
        });
    }

    const btnUsoBanco = document.getElementById('btn-uso-banco');
    if (btnUsoBanco) btnUsoBanco.addEventListener('click', carregarUsoBanco);

    carregar();
    carregarUsoBanco();
})();
