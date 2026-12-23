<?php
/**
 * Esquema padrão da loja (white-label).
 * Mescla configurações antigas sem apagar o que o lojista já salvou.
 */

function pedidozap_is_assoc(array $arr)
{
    if ($arr === []) {
        return false;
    }
    return array_keys($arr) !== range(0, count($arr) - 1);
}

function pedidozap_merge_assoc(array $base, array $over)
{
    foreach ($over as $key => $value) {
        if (
            is_array($value)
            && isset($base[$key])
            && is_array($base[$key])
            && pedidozap_is_assoc($value)
            && pedidozap_is_assoc($base[$key])
        ) {
            $base[$key] = pedidozap_merge_assoc($base[$key], $value);
        } else {
            $base[$key] = $value;
        }
    }
    return $base;
}

function pedidozap_default_tutorial_passos()
{
    return [
        [
            'id' => 'modo_painel',
            'titulo' => 'Como navegar no painel (Básico, Avançado e Expert)',
            'texto' => 'No topo do painel da loja existe o seletor de nível: Básico (essencial para começar), Avançado (cupons, entregadores, balcão, relatórios) e Expert (equipe/funcionários, caixa/DRE, estoque CMV, integrações e backup). Você pode trocar a qualquer momento — ou clicar direto em "Ir fazer agora" em qualquer passo abaixo.',
            'aba' => 'visao-geral',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'identidade',
            'titulo' => 'Nome, logo, cores e textos da vitrine',
            'texto' => 'Em Nome e Foto, coloque o nome da loja, envie a logo e escolha as cores da vitrine. Se quiser mudar frases do banner e títulos das seções, use a aba Textos do site. Sempre toque em Salvar no topo.',
            'aba' => 'identidade',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'whatsapp',
            'titulo' => 'WhatsApp, endereço e horário de funcionamento',
            'texto' => 'Informe seu WhatsApp com DDD, o endereço da loja e os horários em que abre e fecha. Todos os pedidos chegam com 0% de comissão sobre vendas.',
            'aba' => 'contato',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'cardapio',
            'titulo' => 'Produtos, categorias, preços e fotos',
            'texto' => 'Cadastre seus produtos, pratos ou serviços com preço, foto (convertida automaticamente para WebP leve) e opcionais na aba Meus Produtos. Se precisar criar ou renomear categorias, use Categorias (Manual). Limites: até 80 produtos no Start, até 150 no Pro e ilimitados no Scale IA.',
            'aba' => 'cardapio',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'entrega',
            'titulo' => 'Entrega, retirada na loja e taxa de frete',
            'texto' => 'Defina se faz entrega, se o cliente pode retirar no balcão e configure frete fixo, por bairro ou por faixa de distância.',
            'aba' => 'frete',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'pagamento',
            'titulo' => 'Formas de pagamento (PIX, cartão e dinheiro)',
            'texto' => 'Marque o que você aceita (sua chave PIX, dinheiro com troco ou maquininha na entrega). O dinheiro das vendas cai direto para a sua loja, sem intermediário retendo comissão.',
            'aba' => 'pagamentos',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'divulgacao',
            'titulo' => 'Divulgar seu link curto e QR Code',
            'texto' => 'Na aba Hoje, copie seu link curto (/sua-loja) e baixe o QR Code pronto para colocar na bio do Instagram, status do WhatsApp, embalagens e mesas do balcão.',
            'aba' => 'visao-geral',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'pedidos',
            'titulo' => 'Painel de pedidos (Kanban) e rastreio para o cliente',
            'texto' => 'Quando alguém comprar, o pedido aparece em tempo real no Kanban com aviso sonoro. Toque no botão laranja para avançar o status e o cliente acompanha tudo pelo link de rastreio. Limites: até 100 pedidos/mês no Start, 300 no Pro e ilimitados no Scale IA.',
            'aba' => '',
            'link' => 'painel.html',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'atendimento_balcao',
            'titulo' => 'Lançar pedido no balcão ou telefone',
            'texto' => 'Mesmo quando o cliente pede presencialmente, por ligação ou solto no WhatsApp, use a tela Pedido no Balcão para registrar o pedido com nome e telefone e manter fila, cozinha e relatórios organizados.',
            'aba' => '',
            'link' => 'atendimento.html',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'relatorios_basico',
            'titulo' => 'Relatório "O que vendeu" (mais e menos vendidos)',
            'texto' => 'Na aba O que vendeu, escolha o mês e veja o resumo de faturamento, quais itens mais saíram e quais menos venderam — disponível em todos os planos para ajudar nas compras.',
            'aba' => 'relatorios',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
        [
            'id' => 'territorio_avaliacoes',
            'titulo' => 'Território no bairro, avaliações e Selo Oficial',
            'texto' => 'Acompanhe como sua loja aparece no marketplace da região e veja as avaliações dos clientes na aba Território & Melhorias. A resposta oficial às avaliações libera no Pro+, e o destaque no topo do bairro com Selo Oficial é do Scale IA.',
            'aba' => 'territorio',
            'link' => '',
            'plano' => 'Todos / Pro+ / Scale IA',
        ],
        [
            'id' => 'cozinha',
            'titulo' => 'Tela de Cozinha / Expedição e Impressão Térmica',
            'texto' => 'No painel de pedidos, copie o Link do Preparo/Expedição e abra no tablet ou computador da cozinha. Ao mover o pedido para preparo, ele aparece lá e pode imprimir automaticamente na impressora térmica 80 mm.',
            'aba' => 'comandas',
            'link' => '',
            'plano' => 'Plano Pro+',
        ],
        [
            'id' => 'equipe',
            'titulo' => 'Funcionários e Permissões — RBAC (como a equipe acessa)',
            'texto' => 'Em Equipe & Backup → Funcionários & RBAC, crie login e senha para cada colaborador escolhendo o perfil: Atendente (sem financeiro), Cozinha (pedidos e estoque), Entregador, Gerente ou Administrador. Como o funcionário entra: ele acessa o mesmo botão "Já tenho loja" (ou o endereço da loja), digita o usuário e senha que você criou e o sistema libera automaticamente apenas as telas da função dele. (Pro: até 3 funcionários · Scale IA: ilimitados).',
            'aba' => 'equipe',
            'link' => '',
            'plano' => 'Plano Pro+',
        ],
        [
            'id' => 'financeiro',
            'titulo' => 'Caixa Diário, Fluxo de Caixa (Pro+) e DRE completo (Scale IA)',
            'texto' => 'Na aba Caixa & DRE, abra e feche o caixa do dia e controle contas a pagar e receber (disponível no Pro+). No plano Scale IA você também libera o relatório DRE completo com lucro líquido real por período.',
            'aba' => 'financeiro',
            'link' => '',
            'plano' => 'Plano Pro+ / Scale IA',
        ],
        [
            'id' => 'clientes_cupons',
            'titulo' => 'Cupons, CRM, Recuperação de Carrinhos e Exportação CSV',
            'texto' => 'Na aba Clientes & Cupons, crie cupons de desconto, veja seu histórico de clientes e recupere carrinhos abandonados pelo WhatsApp em 1 clique (até 30/mês no Pro e até 1.000/mês no Scale IA). No Scale IA você também exporta toda a base de clientes em CSV.',
            'aba' => 'clientes',
            'link' => '',
            'plano' => 'Plano Pro+ / Scale IA',
        ],
        [
            'id' => 'motoboy',
            'titulo' => 'Entregadores e Rastreio Motoboy GPS',
            'texto' => 'Cadastre seus entregadores na aba Entregadores e copie o Link do Entregador no painel de pedidos para enviar no WhatsApp do motoboy. Ele escolhe o pedido no celular e o cliente acompanha a rota ao vivo no mapa.',
            'aba' => 'entregadores',
            'link' => '',
            'plano' => 'Plano Scale IA',
        ],
        [
            'id' => 'estoque_cmv',
            'titulo' => 'Estoque, Fornecedores, Ficha Técnica e CMV',
            'texto' => 'Na aba Estoque & CMV, cadastre insumos e fornecedores e monte a ficha técnica de cada produto para calcular o custo real (CMV), controlar margem de lucro e baixar estoque automaticamente a cada venda.',
            'aba' => 'estoque',
            'link' => '',
            'plano' => 'Plano Scale IA',
        ],
        [
            'id' => 'assistente_ia',
            'titulo' => 'Assistente Automático 24h (motor próprio, sem custo de API externa)',
            'texto' => 'O Scale IA ativa o assistente automático 24h na vitrine e no painel usando o motor próprio do AcheIAki (sem precisar pagar chave de API externa): responde dúvidas de horário, entrega, pagamento e catálogo, sugere itens por intenção e gera textos prontos. Se o próprio lojista quiser conectar uma chave externa pessoal, há uma opção avançada opcional na aba Senha e IA.',
            'aba' => 'seguranca',
            'link' => '',
            'plano' => 'Plano Scale IA',
        ],
        [
            'id' => 'auditoria_backup',
            'titulo' => 'Auditoria de ações e Backup completo em JSON',
            'texto' => 'Dentro de Equipe & Backup, acompanhe o registro de quem alterou pedidos, preços ou caixa (Auditoria) e baixe uma cópia completa dos dados da sua loja em JSON sempre que quiser.',
            'aba' => 'equipe',
            'link' => '',
            'plano' => 'Plano Scale IA',
        ],
        [
            'id' => 'integracoes_escala',
            'titulo' => 'PDV / Open Delivery, NFC-e, Push e Multi-Unidades (Filiais)',
            'texto' => 'Para operações maiores no Scale IA, a aba PDV, Fiscal & Escala reúne integração de PDV/ERP, emissão fiscal NFC-e, campanhas de notificação Push e clonagem de cardápio entre Matriz e Filiais (1 assinatura por unidade física).',
            'aba' => 'integracoes',
            'link' => '',
            'plano' => 'Plano Scale IA',
        ],
        [
            'id' => 'plano_teste',
            'titulo' => 'Acompanhar seu plano, consumo do mês e testar como cliente',
            'texto' => 'Na aba Meu Plano você acompanha quantos pedidos, produtos e recuperações já usou no mês e pode trocar de plano sem fidelidade. Por fim, abra sua vitrine em outra aba e faça um pedido de teste para conferir tudo funcionando.',
            'aba' => 'conta',
            'link' => '',
            'plano' => 'Todos os planos',
        ],
    ];
}

function pedidozap_default_ajuda_painel_ferramentas()
{
    return [
        ['id' => 'som', 'titulo' => 'Som de novo pedido', 'texto' => 'Deixe ligado. Quando chegar pedido novo, o celular ou computador faz um barulho para você perceber.'],
        ['id' => 'atendimento', 'titulo' => 'Pedido no balcão ou telefone', 'texto' => 'Use quando alguém compra aí na loja, WhatsApp ou telefone. Você coloca o nome e abre o catálogo para montar o pedido.'],
        ['id' => 'cozinha', 'titulo' => 'Link do preparo / expedição', 'texto' => 'Toque uma vez para copiar o endereço. Cole no tablet ou no computador da cozinha/balcão. Lá aparecem só os pedidos que estão sendo preparados ou separados.'],
        ['id' => 'impressao', 'titulo' => 'Imprimir comanda automaticamente', 'texto' => 'Ligado = ao mandar para preparo/separação, a impressora de 80 mm pode imprimir sozinha. Desligado = só imprime na tela de preparo.'],
        ['id' => 'entregador', 'titulo' => 'Link do entregador', 'texto' => 'Copia o endereço para o celular de quem faz entrega. A pessoa escolhe o pedido e o cliente acompanha no mapa.'],
        ['id' => 'trocar_entregador', 'titulo' => 'Trocar link do entregador', 'texto' => 'Só use se o link antigo vazou ou não funciona mais. O link anterior para de valer.'],
        ['id' => 'atualizar', 'titulo' => 'Atualizar lista', 'texto' => 'Busca de novo os pedidos no servidor. Use se a tela parecer desatualizada.'],
        ['id' => 'voltar', 'titulo' => 'Voltar ao painel da loja', 'texto' => 'Para mudar preço, produto, horário, foto ou nome da loja.'],
    ];
}

function pedidozap_default_ajuda_painel_colunas()
{
    return [
        ['id' => 'novo', 'titulo' => 'Pedidos novos', 'texto' => 'Acabaram de chegar. Toque no botão laranja do pedido para aceitar e iniciar preparo ou separação.'],
        ['id' => 'preparo', 'titulo' => 'Em preparo / separação', 'texto' => 'Estão sendo montados agora. Quando ficarem prontos, avance para “saiu para entrega” ou “entregue”.'],
        ['id' => 'em-rota', 'titulo' => 'Saiu para entrega', 'texto' => 'O entregador já saiu. Quando o cliente receber, marque como entregue.'],
        ['id' => 'concluido', 'titulo' => 'Entregues', 'texto' => 'Pedidos finalizados hoje. Pode guardar para consultar depois.'],
        ['id' => 'arquivado', 'titulo' => 'Guardados', 'texto' => 'Pedidos que você arquivou. O botão vermelho embaixo apaga tudo desta lista.'],
    ];
}

function pedidozap_default_ajuda_cardapio_passos()
{
    return [
        ['id' => 'escolher', 'titulo' => '1. Escolha o produto', 'texto' => 'Toque no item que você deseja. Se pedir tamanho, cor, sabor ou opcional, marque e confirme.'],
        ['id' => 'carrinho', 'titulo' => '2. Olhe o carrinho', 'texto' => 'A barra inferior mostra o valor. Toque em Ver Pedido para revisar tudo.'],
        ['id' => 'entrega', 'titulo' => '3. Entrega ou buscar', 'texto' => 'Escolha receber em casa ou buscar na loja. Para entrega, preencha nome, WhatsApp e endereço.'],
        ['id' => 'finalizar', 'titulo' => '4. Confirmar e enviar', 'texto' => 'Confira itens e forma de pagamento. Ao enviar, a loja recebe na hora — não precisa mandar print no WhatsApp.'],
    ];
}

function pedidozap_default_ajuda_cozinha_fichas()
{
    return [
        ['id' => 'reimprimir', 'titulo' => 'Reimprimir comanda', 'texto' => 'Use se a impressora não imprimiu ou o papel rasgou. Não muda o status do pedido.'],
        ['id' => 'pronto', 'titulo' => 'Pronto / saiu', 'texto' => 'Toque quando o pedido estiver montado. Ele sai desta tela e vai para entrega ou retirada no painel.'],
    ];
}

function pedidozap_default_ajuda()
{
    return [
        'admin' => [
            'tutorial' => 'Personalize o passo a passo e os textos de ajuda. Tudo que o lojista lê pode ser mudado aqui.',
            'identidade' => 'Na aba Nome e Foto, coloque o nome da loja, envie a logo e escolha as cores. Depois toque em Salvar.',
            'contato' => 'Na aba WhatsApp e Horário, informe seu número com DDD, horários de funcionamento e endereço da loja. No Scale IA você também pode conectar automação de WhatsApp.',
            'cardapio' => 'Na aba Meus Produtos, cadastre seus produtos, pratos ou serviços. Em cada item envie uma foto e defina o preço (Start até 30, Pro até 80, Scale IA ilimitado).',
            'frete' => 'Diga se entrega, se o cliente busca na loja e quanto cobrar de entrega.',
            'pagamentos' => 'Na aba Como Receber, marque as formas de pagamento que você aceita (PIX, dinheiro, cartão).',
            'relatorios' => 'Escolha o mês e veja quais itens venderam mais ou menos — ajuda a planejar compras (todos os planos).',
            'comandas' => 'Textos da impressora térmica 80 mm e botões da tela de preparo/expedição (Plano Pro+).',
            'atendimento' => 'Tela para atendente registrar venda no balcão, loja ou telefone com nome e WhatsApp do cliente (todos os planos).',
            'textos' => 'Frases que aparecem na vitrine pública (banner e títulos das seções).',
            'segmento' => 'Tipo de negócio (alimentação, varejo ou serviços) e categorias exibidas na vitrine.',
            'conta' => 'Na aba Meu Plano, acompanhe seu plano, consumo do mês, teste grátis e formas de pagamento.',
            'seguranca' => 'Troque usuário e senha de entrada e configure o Assistente Automático 24h (Scale IA).',
            'equipe' => 'Cadastre funcionários com usuário, senha e cargo (Pro até 3, Scale IA ilimitado). Auditoria e Backup JSON liberados no Scale IA.',
            'entregadores' => 'Cadastre entregadores e compartilhe o Link do Entregador para rastreio GPS ao vivo (Scale IA).',
            'financeiro' => 'Controle Caixa Diário e Contas (Pro+) e acompanhe o DRE completo de lucro líquido (Scale IA).',
            'clientes' => 'Gerencie CRM, cupons e recuperação de carrinhos (Pro até 30/mês; Scale IA até 1.000/mês + Exportação CSV).',
            'estoque' => 'Controle insumos, fornecedores, ficha técnica e custo real CMV por produto (Scale IA).',
            'territorio' => 'Veja sua posição no bairro e avaliações dos clientes. Responder avaliações: Pro+; Selo Oficial no topo: Scale IA.',
            'integracoes' => 'Integrações avançadas do Scale IA: PDV / Open Delivery, NFC-e, Push e sincronização Matriz → Filiais.',
        ],
        'painel' => [
            'titulo' => 'Pedidos da sua loja',
            'intro' => 'Cada pedido é um cartão. Use o botão laranja grande em cada cartão para avançar a etapa. Abaixo está o que faz cada botão do topo.',
            'rodape_colunas' => 'Arrastar com o dedo também funciona, mas o botão laranja é o mais fácil.',
            'lixeira' => 'Apaga todos os pedidos guardados. Só use quando tiver certeza.',
            'ferramentas' => pedidozap_default_ajuda_painel_ferramentas(),
            'colunas' => pedidozap_default_ajuda_painel_colunas(),
        ],
        'cozinha' => [
            'titulo' => 'Tela de Preparo / Expedição',
            'intro' => 'Só aparecem pedidos já encaminhados para preparo ou separação. Imprima ou marque pronto quando sair.',
            'sem_link' => 'Abra esta página pelo botão marrom na tela de pedidos. Se digitar o endereço na mão, não funciona.',
            'ferramentas' => [
                ['id' => 'impressao', 'titulo' => 'Impressão automática', 'texto' => 'Ligada = pedido novo imprime na térmica 80 mm sozinho. Mantenha o papel na impressora.'],
                ['id' => 'som', 'titulo' => 'Som', 'texto' => 'Avisa com um bip quando entra pedido novo na fila de preparo/separação.'],
                ['id' => 'atualizar', 'titulo' => 'Atualizar', 'texto' => 'Busca pedidos de novo. Use se a tela parou de mudar.'],
            ],
            'fichas_titulo' => 'Botões em cada pedido da lista',
            'fichas' => pedidozap_default_ajuda_cozinha_fichas(),
        ],
        'cardapio' => [
            'ativo' => true,
            'titulo' => 'Como comprar — é fácil',
            'intro' => 'Siga os 4 passos abaixo para pedir produtos, serviços ou alimentos. Qualquer dúvida, fale com a loja pelo WhatsApp.',
            'passos' => pedidozap_default_ajuda_cardapio_passos(),
            'carrinho_flutuante' => 'Seu pedido fica nesta faixa. Toque em Ver pedido para continuar.',
            'modal_carrinho' => 'Confira cada item. Você pode mudar quantidade antes de seguir.',
            'modal_endereco' => 'Coloque nome, WhatsApp e endereço corretos para a entrega chegar certa.',
            'checkout_frete' => 'O valor da entrega (se houver) aparece no resumo antes de você confirmar.',
            'checkout_final' => 'Escolha como quer receber e toque para enviar o pedido para a loja.',
        ],
        'entregador' => [
            'titulo' => 'Celular do entregador',
            'intro' => 'Escolha o pedido na lista, toque em Começar a entrega e permita o GPS. O cliente vê onde você está no mapa.',
            'lista' => 'Mostra pedidos que já saíram para entrega. Toque no nome certo antes de começar.',
            'sem_pedido' => 'Se não aparecer, volte ao painel de pedidos e confira se o pedido está em “saiu para entrega”.',
            'gps' => 'O celular pode pedir permissão de localização. Toque em Permitir — sem isso o mapa não funciona.',
        ],
        'atendimento' => [
            'extra' => 'Primeiro coloque nome e telefone do cliente. Depois toque no botão grande para abrir o catálogo igual ao do comprador.',
        ],
    ];
}

function pedidozap_icone_categoria($slug, $iconeAtual = '')
{
    $s = strtolower(trim((string) $slug));
    $cur = trim((string) $iconeAtual);
    $mapa = [
        'promocoes' => 'fa-tags', 'destaques' => 'fa-tags', 'ofertas' => 'fa-tags',
        'combos' => 'fa-box-open', 'kits' => 'fa-box-open', 'novidades' => 'fa-star',
        'catalogo' => 'fa-bag-shopping', 'acessorios' => 'fa-bag-shopping',
        'servicos' => 'fa-briefcase',
        'lanches' => 'fa-burger', 'hamburgueres' => 'fa-burger',
        'porcoes' => 'fa-bowl-food', 'guarnicoes' => 'fa-bowl-food',
        'bebidas' => 'fa-martini-glass-citrus', 'refrigerantes' => 'fa-martini-glass-citrus',
        'cervejas' => 'fa-beer-mug-empty', 'destilados' => 'fa-wine-glass', 'conveniencia' => 'fa-snowflake',
        'sobremesas' => 'fa-cake-candles', 'bolos' => 'fa-cake-candles', 'doces' => 'fa-candy-cane',
        'pizzas' => 'fa-pizza-slice', 'bordas' => 'fa-pizza-slice',
        'acai' => 'fa-ice-cream', 'complementos' => 'fa-ice-cream',
        'pratos' => 'fa-utensils', 'marmitas' => 'fa-utensils', 'executivos' => 'fa-utensils', 'sopas' => 'fa-mug-hot',
        'hortifruti' => 'fa-carrot', 'mercearia' => 'fa-basket-shopping', 'mercado' => 'fa-basket-shopping',
        'acougue' => 'fa-drumstick-bite', 'limpeza' => 'fa-pump-soap', 'higiene' => 'fa-pump-soap',
        'medicamentos' => 'fa-pills', 'bebe' => 'fa-baby', 'suplementos' => 'fa-heart-pulse',
        'caes' => 'fa-paw', 'gatos' => 'fa-paw', 'petiscos' => 'fa-paw', 'higiene_pet' => 'fa-paw',
        'feminino' => 'fa-shirt', 'masculino' => 'fa-shirt', 'calcados' => 'fa-shoe-prints',
        'celulares' => 'fa-mobile-screen-button', 'audio' => 'fa-headphones',
        'informatica' => 'fa-laptop', 'energia' => 'fa-bolt',
        'maquiagem' => 'fa-wand-magic-sparkles', 'skincare' => 'fa-wand-magic-sparkles', 'cabelos' => 'fa-wand-magic-sparkles',
        'perfumes' => 'fa-gift', 'presentes' => 'fa-gift', 'flores' => 'fa-seedling',
        'escolar' => 'fa-pen-ruler', 'brinquedos' => 'fa-puzzle-piece',
        'ferramentas' => 'fa-screwdriver-wrench', 'eletrica' => 'fa-lightbulb',
        'hidraulica' => 'fa-faucet', 'utilidades' => 'fa-house',
    ];
    if (isset($mapa[$s]) && ($cur === '' || $cur === 'fa-utensils')) {
        return $mapa[$s];
    }
    if ($cur !== '' && $cur !== 'fa-utensils') {
        return $cur;
    }
    return $mapa[$s] ?? 'fa-store';
}

function pedidozap_default_categorias()
{
    return [
        'promocoes' => [
            'nome' => 'Promoções',
            'subtitulo' => 'Melhores ofertas',
            'icone' => 'fa-tags',
            'emoji' => '🏷️',
            'cor' => '#dc2626',
            'ativo' => true,
        ],
        'hamburgueres' => [
            'nome' => 'Hambúrgueres',
            'subtitulo' => 'Artesanais',
            'icone' => 'fa-burger',
            'emoji' => '🍔',
            'cor' => '#f97136',
            'ativo' => true,
        ],
        'porcoes' => [
            'nome' => 'Porções',
            'subtitulo' => 'Para compartilhar',
            'icone' => 'fa-hotdog',
            'emoji' => '🍟',
            'cor' => '#f59e0b',
            'ativo' => true,
        ],
        'bebidas' => [
            'nome' => 'Bebidas',
            'subtitulo' => 'Geladas',
            'icone' => 'fa-martini-glass-citrus',
            'emoji' => '🥤',
            'cor' => '#2563eb',
            'ativo' => true,
        ],
        'combos' => [
            'nome' => 'Combos',
            'subtitulo' => 'Ofertas completas',
            'icone' => 'fa-box-open',
            'emoji' => '📦',
            'cor' => '#b91c1c',
            'ativo' => true,
        ],
        'acai' => [
            'nome' => 'Açaís',
            'subtitulo' => 'Do seu jeito',
            'icone' => 'fa-ice-cream',
            'emoji' => '🫐',
            'cor' => '#7e22ce',
            'ativo' => true,
        ],
    ];
}

function pedidozap_default_config()
{
    $pagina = [
        'titulo' => '',
        'subtitulo' => '',
        'hero' => '',
    ];

    return [
        'TENANT_SLUG' => 'default',
        'NOME_LOJA' => 'Nome da Sua Loja',
        'SLOGAN' => 'Peça online e receba no conforto da sua casa.',
        'DESCRICAO_SEO' => 'Catálogo online para pedidos diretos pelo WhatsApp.',
        'PALAVRAS_CHAVE' => '',
        'WHATSAPP_NUMBER' => '',
        'IDENTIDADE' => [
            'LOGO' => 'assets/images/placeholder-logo.svg',
            'FAVICON' => 'assets/images/placeholder-logo.svg',
            'HERO' => 'assets/images/placeholder-hero.svg',
            'CORES' => [
                'primaria' => '#f97136',
                'secundaria' => '#1f2937',
                'fundo' => '#f9fafb',
            ],
        ],
        'TEXTOS' => [
            'HERO_TITULO' => 'Bem-vindo à sua loja',
            'HERO_SUBTITULO' => 'Escolha seus favoritos e peça agora.',
            'SECAO_OFERTAS' => 'Ofertas do Dia',
            'SECAO_DESTAQUES' => 'Destaques',
            'SECAO_CARDAPIO' => 'Explore nosso Catálogo',
            'SECAO_AVALIACOES' => 'O que nossos clientes dizem',
            'PAGINAS' => [
                'hamburgueres' => $pagina,
                'porcoes' => $pagina,
                'bebidas' => $pagina,
                'acai' => $pagina,
                'combos' => $pagina,
            ],
        ],
        'BANNER_WPP' => [
            'ativo' => false,
            'titulo' => 'Quer ofertas exclusivas?',
            'mensagem' => 'Olá! Vi as ofertas no site e quero saber os descontos de hoje.',
            'botao' => 'Pedir no Zap',
        ],
        'UPSELL' => [
            'ativo' => false,
            'produto_id' => '',
            'imagem' => '',
            'titulo' => 'Que tal adicionar mais um item?',
            'subtitulo' => 'Complete seu pedido com uma sugestão da casa.',
        ],
        'AVALIACOES' => [],
        'CHECKOUT' => [
            'aviso_observacoes' => 'Use este campo apenas para avisos ou remoção de ingredientes. Itens extras pedidos aqui não serão cobrados.',
            'agendamento_inicio' => '18:00',
            'agendamento_fim' => '23:30',
            'agendamento_texto' => 'Agendamentos disponíveis apenas no horário de funcionamento.',
        ],
        'ENDERECO' => [
            'rua' => '',
            'numero' => '',
            'bairro' => '',
            'cidade' => '',
            'estado' => '',
            'cep' => '',
            'lat' => null,
            'lng' => null,
        ],
        'REDES' => [
            'instagram' => '',
            'facebook' => '',
            'whatsapp' => '',
        ],
        'RODAPE' => [
            'titulo_horario' => 'Horário',
            'titulo_contato' => 'Fale com a gente',
            'frase' => '',
        ],
        'HORARIOS' => [
            'SEMANA' => ['inicio' => '18:00', 'fim' => '23:30'],
            'FIM_DE_SEMANA' => ['inicio' => '18:00', 'fim' => '00:00'],
            'FECHADO' => [],
            'TEXTO' => '',
            'TEXTO_FOLGA' => '',
        ],
        'ALTA_DEMANDA' => false,
        'TEMPO_ESPERA' => '40-60 min',
        'TEMPO_ENTREGA_MIN' => 35,
        'CNPJ' => '',
        'RAZAO_SOCIAL' => '',
        'FRETE' => [
            'modo' => 'gratis',
            'taxa_fixa' => 0,
            'unidade_distancia' => 'km',
            'taxa_base' => 0,
            'valor_unidade' => 0,
            'raio_max_km' => 0,
            'usar_faixas' => false,
            'faixas' => [],
            'frete_gratis_acima' => 0,
            'pedido_minimo' => 0,
            'peso_unidade' => 'kg',
            'peso_taxa_base' => 0,
            'peso_valor_unidade' => 0,
            'bairros' => [],
        ],
        'PAGAMENTOS' => [
            'pix' => true,
            'debito' => true,
            'credito' => true,
            'dinheiro' => true,
            'chave_pix' => '',
        ],
        'NICHO' => 'lanchonete',
        'LOGISTICA' => [
            'modelo' => 'propria',
            'aceita_retirada' => true,
            'despacho_manual' => false,
        ],
        'ATENDIMENTO' => [
            'ativo' => true,
            'titulo_pagina' => 'Pedido manual',
            'instrucao' => 'Informe o cliente e abra o catálogo para montar o pedido.',
            'label_nome' => 'Nome do cliente',
            'label_telefone' => 'Telefone (com DDD)',
            'btn_abrir_cardapio' => 'Abrir catálogo',
            'banner_cardapio' => 'Modo atendente — pedido manual',
            'texto_sucesso' => 'Pedido registrado. Confira no painel de pedidos.',
            'abrir_whatsapp' => false,
            'modo_padrao' => 'retirada',
            'rotulo_entrega_manual' => 'Pedido pelo balcão / telefone',
            'rotulo_badge_painel' => 'Balcão',
            'link_voltar_painel' => 'Voltar ao painel de pedidos',
            'link_novo_pedido' => 'Fazer outro pedido',
            'btn_confirmar_pedido' => 'Registrar pedido',
            'btn_confirmar_whatsapp' => 'Enviar pedido pelo WhatsApp',
            'texto_loja_fechada' => 'Loja fechada — agende o pedido',
        ],
        'COMANDA' => [
            'titulo_via_cozinha' => 'PREPARO / EXPEDIÇÃO',
            'titulo_via_baladao' => 'BALCÃO',
            'rotulo_pedido' => 'Pedido',
            'rotulo_itens' => 'ITENS',
            'rotulo_cliente' => 'Cliente',
            'rotulo_telefone' => 'Tel.',
            'rotulo_entrega' => 'Entrega',
            'rotulo_pagamento' => 'Pagamento',
            'rotulo_total' => 'TOTAL',
            'rotulo_frete' => 'Taxa entrega',
            'rotulo_obs' => 'OBS',
            'rodape_cozinha' => 'Confira os itens antes de enviar.',
            'rodape_completa' => 'Obrigado pela preferência!',
            'mostrar_pagamento_cozinha' => false,
            'mostrar_telefone_cozinha' => true,
            'largura_mm' => 80,
            'painel_imprimir_ligado' => 'Imprimir ao mandar para preparo',
            'painel_imprimir_desligado' => 'Só imprime na tela de preparo',
            'cozinha_btn_imprimir' => 'Reimprimir comanda',
            'cozinha_btn_pronto' => 'Pronto — sai para entrega',
            'cozinha_vazio' => 'Nenhum pedido em preparo ou separação no momento.',
            'cozinha_instrucao' => 'Deixe esta página aberta na impressora térmica 80 mm.',
            'erro_popup' => 'Libere pop-ups neste site para imprimir a comanda.',
            'texto_canal_balcao' => 'Balcão',
            'painel_imprimir_auto' => true,
        ],
        'RELATORIO' => [
            'titulo' => 'Relatório mensal',
            'subtitulo' => 'Quantidade pedida de cada item no período.',
            'rotulo_mais_vendidos' => 'O que mais saiu',
            'rotulo_menos_vendidos' => 'O que menos saiu',
            'rotulo_tabela' => 'Todos os itens do mês',
            'coluna_item' => 'Item',
            'coluna_qtd' => 'Quantidade',
            'coluna_valor' => 'Valor (R$)',
            'vazio' => 'Nenhum pedido neste mês.',
        ],
        'TUTORIAL' => [
            'ativo' => true,
            'titulo' => 'Primeiros passos',
            'subtitulo' => 'Siga esta ordem na primeira semana com a sua loja.',
            'intro' => 'Cada etapa leva poucos minutos. Você pode marcar como feito e voltar quando quiser.',
            'btn_abrir' => 'Abrir tutorial passo a passo',
            'btn_ir_passo' => 'Ir fazer agora',
            'btn_marcar' => 'Marcar como feito',
            'btn_desmarcar' => 'Desmarcar',
            'texto_progresso' => 'concluídos',
            'rotulo_video' => 'Vídeo de ajuda (opcional)',
            'video_url' => '',
            'destaque_novos_dias' => 14,
            'passos' => pedidozap_default_tutorial_passos(),
            'primeiro_acesso_ativo' => true,
            'primeiro_acesso_titulo' => 'Bem-vindo! Quer um tour rápido?',
            'primeiro_acesso_texto' => 'Montamos um passo a passo bem simples. Em uns 15 minutos você deixa a loja pronta — sem precisar ligar para ninguém.',
            'primeiro_acesso_btn_tutorial' => 'Sim, me mostre o passo a passo',
            'primeiro_acesso_btn_depois' => 'Agora não, quero explorar',
        ],
        'AJUDA' => pedidozap_default_ajuda(),
        'SIMPLICIDADE' => [
            'titulo_painel' => 'Painel da sua loja',
            'subtitulo_painel' => 'Toque na parte que quer mudar. Quando terminar, toque no botão verde Salvar lá em cima.',
            'dica_abas' => 'Escolha um tema abaixo. Não precisa mudar tudo hoje — vá por partes.',
            'regra_1' => 'Sempre toque em Salvar depois de mudar algo.',
            'regra_2' => 'Em dúvida? Abra o passo a passo em Primeiros passos.',
            'regra_3' => 'Pedidos do cliente ficam no botão laranja Ver pedidos.',
            'lembrete_salvar_titulo' => 'Não esqueça de Salvar',
            'lembrete_salvar' => 'O cliente só vê as mudanças depois que você tocar em Salvar no topo.',
            'painel_instrucao' => 'Novo pedido? Toque no botão laranja em cada card para avançar. Para cozinha, use Começar a preparar — a comanda pode imprimir e aparece no link da cozinha (botão marrom acima). Deixe o som ligado para ouvir cada pedido.',
            'login_titulo' => 'Entrar no painel da loja',
            'login_dica' => 'Digite o usuário e a senha que você criou no cadastro. Se esqueceu, entre uma vez e troque na aba Senha.',
            'login_btn' => 'Entrar no painel',
            'login_erro' => 'Usuário ou senha incorretos. Confira e tente de novo.',
        ],
        'CATEGORIAS' => pedidozap_default_categorias(),
        'AGENTE_IA' => [
            'nome' => 'Copiloto AcheIAki IA',
            'vitrine_ativo' => true,
            'tom' => 'profissional_amigavel',
            'alerta_margem_minima' => 25,
            'fidelidade_ativo' => true,
            'fidelidade_pontos_por_real' => 1,
            'fidelidade_pedidos_cupom' => 5,
            'fidelidade_cupom_codigo' => 'FIDELIDADE10',
            'resumo_whatsapp_ativo' => true,
        ],
        'VERSION' => 1,
        'NIVEL_EXPERIENCIA' => 'basico',
        'NIVEL_EXPERIENCIA_CONFIRMADO' => false,
    ];
}

function pedidozap_normalizar_config($saved, $tenant = 'default')
{
    $config = pedidozap_merge_assoc(pedidozap_default_config(), is_array($saved) ? $saved : []);
    $config['TENANT_SLUG'] = $tenant;
    $nivelBruto = strtolower(trim((string) ($config['NIVEL_EXPERIENCIA'] ?? 'basico')));
    if ($nivelBruto === 'facil') {
        $nivelBruto = 'basico';
    } elseif ($nivelBruto === 'completo') {
        $nivelBruto = 'expert';
    }
    $config['NIVEL_EXPERIENCIA'] = in_array($nivelBruto, ['basico', 'avancado', 'expert'], true) ? $nivelBruto : 'basico';
    $config['NIVEL_EXPERIENCIA_CONFIRMADO'] = !empty($config['NIVEL_EXPERIENCIA_CONFIRMADO']);
    if (!isset($config['NOME_LOJA']) || trim((string) $config['NOME_LOJA']) === '') {
        $config['NOME_LOJA'] = 'Nome da Sua Loja';
    }

    // Atualiza textos e ícones legados de versões antigas que ainda apontavam só para comida/cardápio
    $secCard = trim((string) ($config['TEXTOS']['SECAO_CARDAPIO'] ?? ''));
    if ($secCard === '' || strcasecmp($secCard, 'Explore nosso Cardápio') === 0 || strcasecmp($secCard, 'Cardápio') === 0) {
        $config['TEXTOS']['SECAO_CARDAPIO'] = 'Explore nosso Catálogo';
    }
    if (($config['DESCRICAO_SEO'] ?? '') === 'Cardápio digital para pedidos pelo WhatsApp.') {
        $config['DESCRICAO_SEO'] = 'Catálogo online para pedidos diretos pelo WhatsApp.';
    }
    if (($config['ATENDIMENTO']['btn_abrir_cardapio'] ?? '') === 'Abrir cardápio') {
        $config['ATENDIMENTO']['btn_abrir_cardapio'] = 'Abrir catálogo';
    }
    if (($config['ATENDIMENTO']['instrucao'] ?? '') === 'Informe o cliente e abra o cardápio para montar o pedido.') {
        $config['ATENDIMENTO']['instrucao'] = 'Informe o cliente e abra o catálogo para montar o pedido.';
    }
    if (($config['COMANDA']['cozinha_vazio'] ?? '') === 'Nenhum pedido na cozinha no momento.') {
        $config['COMANDA']['cozinha_vazio'] = 'Nenhum pedido em preparo ou separação no momento.';
    }
    if (($config['COMANDA']['painel_imprimir_ligado'] ?? '') === 'Imprimir ao mandar pra cozinha') {
        $config['COMANDA']['painel_imprimir_ligado'] = 'Imprimir ao mandar para preparo';
    }
    if (($config['COMANDA']['painel_imprimir_desligado'] ?? '') === 'Só imprime na tela da cozinha') {
        $config['COMANDA']['painel_imprimir_desligado'] = 'Só imprime na tela de preparo';
    }
    if (is_array($config['CATEGORIAS'] ?? null)) {
        foreach ($config['CATEGORIAS'] as $catSlug => &$catInfo) {
            if (is_array($catInfo)) {
                $catInfo['icone'] = pedidozap_icone_categoria((string) $catSlug, (string) ($catInfo['icone'] ?? ''));
            }
        }
        unset($catInfo);
    }

    $config['ENDERECO']['lat'] = pedidozap_nullable_float($config['ENDERECO']['lat'] ?? null);
    $config['ENDERECO']['lng'] = pedidozap_nullable_float($config['ENDERECO']['lng'] ?? null);

    if (!is_array($config['AVALIACOES'])) {
        $config['AVALIACOES'] = [];
    }
    if (!is_array($config['FRETE']['faixas'])) {
        $config['FRETE']['faixas'] = [];
    }
    if (!is_array($config['FRETE']['bairros'])) {
        $config['FRETE']['bairros'] = [];
    }
    if (!is_array($config['HORARIOS']['FECHADO'])) {
        $config['HORARIOS']['FECHADO'] = [];
    }
    if (!isset($config['TUTORIAL']) || !is_array($config['TUTORIAL'])) {
        $config['TUTORIAL'] = pedidozap_default_config()['TUTORIAL'];
    }
    if (!is_array($config['TUTORIAL']['passos'] ?? null) || $config['TUTORIAL']['passos'] === []) {
        $config['TUTORIAL']['passos'] = pedidozap_default_tutorial_passos();
    } else {
        $tutMap = [];
        foreach (pedidozap_default_tutorial_passos() as $tp) {
            $tutMap[$tp['id']] = $tp;
        }
        $idsExistentes = [];
        foreach ($config['TUTORIAL']['passos'] as &$tpSalvo) {
            if (!is_array($tpSalvo)) continue;
            $tId = (string) ($tpSalvo['id'] ?? '');
            if ($tId !== '') $idsExistentes[$tId] = true;
            if ($tId === 'cardapio' && stripos((string) ($tpSalvo['titulo'] ?? ''), 'Pratos') !== false) {
                $tpSalvo = $tutMap['cardapio'];
            } elseif ($tId === 'cozinha' && stripos((string) ($tpSalvo['titulo'] ?? ''), 'Cozinha e comanda') !== false) {
                $tpSalvo = $tutMap['cozinha'];
            } elseif ($tId === 'relatorios' && isset($tutMap['financeiro'])) {
                $tpSalvo = $tutMap['financeiro'];
                $idsExistentes['financeiro'] = true;
            } elseif ($tId === 'teste' && isset($tutMap['plano_teste'])) {
                $tpSalvo = $tutMap['plano_teste'];
                $idsExistentes['plano_teste'] = true;
            } elseif (isset($tutMap[$tId]) && empty($tpSalvo['plano']) && !empty($tutMap[$tId]['plano'])) {
                $tpSalvo['plano'] = $tutMap[$tId]['plano'];
            }
        }
        unset($tpSalvo);
        foreach ([
            'modo_painel',
            'divulgacao',
            'atendimento_balcao',
            'relatorios_basico',
            'territorio_avaliacoes',
            'equipe',
            'motoboy',
            'financeiro',
            'clientes_cupons',
            'estoque_cmv',
            'assistente_ia',
            'auditoria_backup',
            'integracoes_escala',
            'plano_teste',
        ] as $novoId) {
            if (empty($idsExistentes[$novoId]) && isset($tutMap[$novoId])) {
                $config['TUTORIAL']['passos'][] = $tutMap[$novoId];
            }
        }
    }
    if (!isset($config['SIMPLICIDADE']) || !is_array($config['SIMPLICIDADE'])) {
        $config['SIMPLICIDADE'] = pedidozap_default_config()['SIMPLICIDADE'];
    }
    if (!isset($config['AJUDA']) || !is_array($config['AJUDA'])) {
        $config['AJUDA'] = pedidozap_default_ajuda();
    }
    $ajudaPadrao = pedidozap_default_ajuda();
    if (!is_array($config['AJUDA']['painel']['ferramentas'] ?? null) || $config['AJUDA']['painel']['ferramentas'] === []) {
        $config['AJUDA']['painel']['ferramentas'] = $ajudaPadrao['painel']['ferramentas'];
    }
    if (!is_array($config['AJUDA']['painel']['colunas'] ?? null) || $config['AJUDA']['painel']['colunas'] === []) {
        $config['AJUDA']['painel']['colunas'] = $ajudaPadrao['painel']['colunas'];
    }
    if (!is_array($config['AJUDA']['cozinha']['ferramentas'] ?? null) || $config['AJUDA']['cozinha']['ferramentas'] === []) {
        $config['AJUDA']['cozinha']['ferramentas'] = $ajudaPadrao['cozinha']['ferramentas'];
    }
    if (!is_array($config['AJUDA']['cozinha']['fichas'] ?? null) || $config['AJUDA']['cozinha']['fichas'] === []) {
        $config['AJUDA']['cozinha']['fichas'] = $ajudaPadrao['cozinha']['fichas'];
    }
    if (($config['AJUDA']['cozinha']['titulo'] ?? '') === 'Tela da cozinha') {
        $config['AJUDA']['cozinha']['titulo'] = $ajudaPadrao['cozinha']['titulo'];
        $config['AJUDA']['cozinha']['intro'] = $ajudaPadrao['cozinha']['intro'];
    }
    if (!isset($config['AJUDA']['cardapio']) || !is_array($config['AJUDA']['cardapio'])) {
        $config['AJUDA']['cardapio'] = $ajudaPadrao['cardapio'];
    }
    if (($config['AJUDA']['cardapio']['titulo'] ?? '') === 'Como pedir — é fácil') {
        $config['AJUDA']['cardapio']['titulo'] = $ajudaPadrao['cardapio']['titulo'];
    }
    if (strpos((string) ($config['AJUDA']['cardapio']['intro'] ?? ''), 'fale com a loja pelo WhatsApp no final da página') !== false) {
        $config['AJUDA']['cardapio']['intro'] = $ajudaPadrao['cardapio']['intro'];
    }
    if (!is_array($config['AJUDA']['cardapio']['passos'] ?? null) || $config['AJUDA']['cardapio']['passos'] === []) {
        $config['AJUDA']['cardapio']['passos'] = $ajudaPadrao['cardapio']['passos'];
    } else {
        $padPassos = $ajudaPadrao['cardapio']['passos'];
        foreach ($config['AJUDA']['cardapio']['passos'] as $idx => &$pSalvo) {
            if (is_array($pSalvo) && (($pSalvo['titulo'] ?? '') === '1. Toque no prato' || stripos((string) ($pSalvo['titulo'] ?? ''), 'prato') !== false)) {
                $pSalvo['titulo'] = $padPassos[0]['titulo'];
                $pSalvo['texto'] = $padPassos[0]['texto'];
            }
        }
        unset($pSalvo);
    }
    if (stripos((string) ($config['AJUDA']['atendimento']['extra'] ?? ''), 'abrir o cardápio igual') !== false) {
        $config['AJUDA']['atendimento']['extra'] = $ajudaPadrao['atendimento']['extra'];
    }
    if (stripos((string) ($config['AJUDA']['admin']['cardapio'] ?? ''), 'Meus Pratos') !== false) {
        $config['AJUDA']['admin']['cardapio'] = $ajudaPadrao['admin']['cardapio'];
    }
    if (stripos((string) ($config['AJUDA']['admin']['segmento'] ?? ''), 'Tipo de comida') !== false) {
        $config['AJUDA']['admin']['segmento'] = $ajudaPadrao['admin']['segmento'];
    }

    foreach (['ADMIN_AUTH', 'ADMIN_PASS', 'ADMIN_USER', 'PASS', 'USER', 'SENHA', 'pass_hash'] as $secret) {
        unset($config[$secret]);
    }

    return $config;
}

/**
 * Expõe só categorias da config — evita chaves fantasmas (hamburgueres vazio etc.).
 */
function pedidozap_filtrar_cardapio_publico(array $cardapio, array $config)
{
    $cats = $config['CATEGORIAS'] ?? [];
    if (!is_array($cats) || $cats === []) {
        return is_array($cardapio) ? $cardapio : [];
    }
    $out = [];
    foreach (array_keys($cats) as $slug) {
        $meta = $cats[$slug] ?? [];
        if (isset($meta['ativo']) && $meta['ativo'] === false) {
            continue;
        }
        $lista = $cardapio[$slug] ?? [];
        $out[$slug] = is_array($lista) ? $lista : [];
    }
    return $out;
}

function pedidozap_limpar_cardapio_para_salvar(array $cardapio, array $config)
{
    $filtrado = pedidozap_filtrar_cardapio_publico($cardapio, $config);
    foreach ($cardapio as $chave => $lista) {
        if (!isset($filtrado[$chave]) && is_array($lista)) {
            $filtrado[$chave] = $lista;
        }
    }
    foreach ($filtrado as $cat => &$lista) {
        if (!is_array($lista)) {
            continue;
        }
        foreach ($lista as $i => &$item) {
            if (!is_array($item)) {
                continue;
            }
            $img = preg_replace('/[\x00-\x1F\x7F]/', '', trim((string) ($item['imagem'] ?? '')));
            if ($img === '' || stripos($img, 'data:image') === 0) {
                $item['imagem'] = 'assets/images/placeholder-logo.svg';
            } elseif (strlen($img) > 500) {
                $item['imagem'] = function_exists('mb_substr') ? mb_substr($img, 0, 500, 'UTF-8') : substr($img, 0, 500);
            } else {
                $item['imagem'] = $img;
            }
            $normalizarPreco = static function ($valor) {
                if (is_int($valor) || is_float($valor)) {
                    return round((float) $valor, 2);
                }
                $limpo = str_replace(',', '.', trim((string) $valor));
                return is_numeric($limpo) ? round((float) $limpo, 2) : null;
            };
            foreach (['preco', 'precoOriginal'] as $campoPreco) {
                if (isset($item[$campoPreco]) && $item[$campoPreco] !== '' && $item[$campoPreco] !== null) {
                    $norm = $normalizarPreco($item[$campoPreco]);
                    if ($norm !== null) {
                        $item[$campoPreco] = $norm;
                    }
                }
            }
            foreach (['tamanhos', 'opcionais'] as $listaPreco) {
                if (!empty($item[$listaPreco]) && is_array($item[$listaPreco])) {
                    foreach ($item[$listaPreco] as &$op) {
                        if (is_array($op) && isset($op['preco']) && $op['preco'] !== '' && $op['preco'] !== null) {
                            $norm = $normalizarPreco($op['preco']);
                            if ($norm !== null) {
                                $op['preco'] = $norm;
                            }
                        }
                    }
                    unset($op);
                }
            }
            if (!empty($item['grupos']) && is_array($item['grupos'])) {
                foreach ($item['grupos'] as &$grupo) {
                    if (!is_array($grupo) || empty($grupo['itens']) || !is_array($grupo['itens'])) {
                        continue;
                    }
                    foreach ($grupo['itens'] as &$opGrupo) {
                        if (is_array($opGrupo) && isset($opGrupo['preco']) && $opGrupo['preco'] !== '' && $opGrupo['preco'] !== null) {
                            $norm = $normalizarPreco($opGrupo['preco']);
                            if ($norm !== null) {
                                $opGrupo['preco'] = $norm;
                            }
                        }
                    }
                    unset($opGrupo);
                }
                unset($grupo);
            }
            unset($item['imagens'], $item['galeria'], $item['fotos']);
        }
        unset($item);
    }
    unset($lista);
    return $filtrado;
}

/** Tutorial e textos de ajuda vêm do PHP (store_schema); não duplicar no SQL. */
function pedidozap_config_para_sql(array $config)
{
    $c = $config;
    unset($c['TUTORIAL'], $c['AJUDA']);
    return $c;
}

function pedidozap_cardapio_refs_imagem_produto(array $cardapio)
{
    $nomes = [];
    foreach ($cardapio as $lista) {
        if (!is_array($lista)) {
            continue;
        }
        foreach ($lista as $item) {
            if (!is_array($item)) {
                continue;
            }
            $img = trim((string) ($item['imagem'] ?? ''));
            if ($img === '' || stripos($img, 'data:image') === 0) {
                continue;
            }
            if (!function_exists('pz_media_nome_de_ref')) {
                continue;
            }
            $nome = pz_media_nome_de_ref($img);
            if ($nome !== null && strpos($nome, 'prod_') === 0) {
                $nomes[$nome] = true;
            }
        }
    }
    return $nomes;
}

/** Remove fotos de produto que saíram do cardápio (uma foto por item). */
function pedidozap_sincronizar_midias_cardapio($tenant, array $cardapioAntigo, array $cardapioNovo)
{
    if (!function_exists('pz_db_media_delete') || !function_exists('pz_media_delete_disk')) {
        return;
    }
    $tenant = preg_replace('/[^a-z0-9_-]/i', '', (string) $tenant) ?: 'default';
    $antes = pedidozap_cardapio_refs_imagem_produto(is_array($cardapioAntigo) ? $cardapioAntigo : []);
    $depois = pedidozap_cardapio_refs_imagem_produto(is_array($cardapioNovo) ? $cardapioNovo : []);
    foreach ($antes as $nome => $_) {
        if (!isset($depois[$nome])) {
            pz_db_media_delete($tenant, $nome);
            pz_media_delete_disk($tenant, $nome);
        }
    }
}

function pedidozap_nullable_float($value)
{
    if ($value === null || $value === '' || is_array($value) || is_object($value)) {
        return null;
    }
    if (is_string($value)) {
        $value = trim($value);
        if ($value === '') {
            return null;
        }
    }
    if (!is_numeric($value)) {
        return null;
    }
    $num = (float) $value;
    return is_finite($num) ? $num : null;
}

function pedidozap_coords_validas($lat, $lng): bool
{
    $latF = pedidozap_nullable_float($lat);
    $lngF = pedidozap_nullable_float($lng);
    if ($latF === null || $lngF === null) {
        return false;
    }
    if (abs($latF) < 0.0001 && abs($lngF) < 0.0001) {
        return false;
    }
    return abs($latF) <= 90.0 && abs($lngF) <= 180.0;
}

function pedidozap_endereco_loja_texto(array $endereco)
{
    $rua = trim((string) ($endereco['rua'] ?? ''));
    $numero = trim((string) ($endereco['numero'] ?? ''));
    $linha1 = ($rua !== '' && $numero !== '') ? ($rua . ', ' . $numero) : trim($rua . ' ' . $numero);
    $linha2Partes = array_filter([
        $endereco['bairro'] ?? '',
        $endereco['cidade'] ?? '',
        $endereco['estado'] ?? '',
        $endereco['cep'] ?? '',
    ], function ($parte) {
        return trim((string) $parte) !== '';
    });
    return [
        'linha1' => $linha1,
        'linha2' => implode(' - ', $linha2Partes),
    ];
}

function pedidozap_geocode_query($query)
{
    $query = trim((string) $query);
    if (strlen($query) < 5 || strlen($query) > 300) {
        return null;
    }

    $url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=' . rawurlencode($query);
    $raw = false;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_HTTPHEADER => [
                'User-Agent: AcheIAkiPlatform/1.0 (cardapio digital)',
                'Accept: application/json',
            ],
        ]);
        $resp = curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($resp !== false && $httpCode >= 200 && $httpCode < 300) {
            $raw = $resp;
        }
    }
    if ($raw === false && filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN)) {
        $context = stream_context_create([
            'http' => [
                'method' => 'GET',
                'timeout' => 8,
                'header' => "User-Agent: AcheIAkiPlatform/1.0 (cardapio digital)\r\nAccept: application/json\r\n",
            ],
        ]);
        $raw = @file_get_contents($url, false, $context);
    }
    if ($raw === false || $raw === '') {
        return null;
    }
    $json = json_decode($raw, true);
    if (!is_array($json) || !isset($json[0]['lat'], $json[0]['lon']) || !is_numeric($json[0]['lat']) || !is_numeric($json[0]['lon'])) {
        return null;
    }
    $lat = (float) $json[0]['lat'];
    $lng = (float) $json[0]['lon'];
    if (!pedidozap_coords_validas($lat, $lng)) {
        return null;
    }

    return [
        'lat' => $lat,
        'lng' => $lng,
        'label' => $json[0]['display_name'] ?? '',
    ];
}

function pedidozap_tentar_geocode_loja(array &$config)
{
    $end = $config['ENDERECO'] ?? [];
    if (pedidozap_coords_validas($end['lat'] ?? null, $end['lng'] ?? null)) {
        return;
    }

    $partes = array_filter([
        $end['rua'] ?? '',
        $end['numero'] ?? '',
        $end['bairro'] ?? '',
        $end['cidade'] ?? '',
        $end['estado'] ?? '',
        $end['cep'] ?? '',
        'Brasil',
    ], function ($parte) {
        return trim((string) $parte) !== '';
    });

    if (count($partes) < 3) {
        return;
    }

    $geo = pedidozap_geocode_query(implode(', ', $partes));
    if (!$geo) {
        return;
    }
    $config['ENDERECO']['lat'] = $geo['lat'];
    $config['ENDERECO']['lng'] = $geo['lng'];
}
