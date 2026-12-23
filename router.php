<?php

/**
 * Router de produção para PHP built-in server (Railway / Docker).
 * Replica as regras de segurança e rewrite multi-tenant do .htaccess.
 */
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$decodedPath = rawurldecode($uriPath);

// Cabeçalhos básicos de segurança e proteção contra clickjacking/clonagem em todas as respostas
if (function_exists('header_remove')) {
    @header_remove('X-Powered-By');
}
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header("Content-Security-Policy: frame-ancestors 'self'; upgrade-insecure-requests; object-src 'none'; base-uri 'self'");
header('Cross-Origin-Opener-Policy: same-origin-allow-popups');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: geolocation=(self), microphone=(self)');
$akiRawHost = (string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '');
if (strpos($akiRawHost, ',') !== false) {
    $akiRawHost = trim(explode(',', $akiRawHost)[0]);
}
$akiHostLimpo = preg_replace('/[^a-zA-Z0-9.\-:]/', '', trim($akiRawHost));
$akiIsLocal = $akiHostLimpo === '' || preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/i', $akiHostLimpo) === 1;
$akiForwardedProto = strtolower(trim((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')));
$akiHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || $akiForwardedProto === 'https';
if (!$akiIsLocal && $decodedPath !== '/health.php' && $akiForwardedProto === 'http' && $akiHostLimpo !== '') {
    $reqUriHttps = $_SERVER['REQUEST_URI'] ?? '/';
    header('Location: https://' . $akiHostLimpo . $reqUriHttps, true, 301);
    return true;
}
if ($akiHttps) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}

// Bloqueio de ferramentas automatizadas de cópia/clonagem de sites (WebCopy, HTTrack, SiteSucker, etc.)
// Mantém 100% liberados Googlebot, Search Console, Bingbot, WhatsApp e redes sociais.
$akiUa = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
if ($decodedPath !== '/health.php' && $akiUa !== '' && !preg_match('/(Googlebot|Google-InspectionTool|AdsBot-Google|Bingbot|WhatsApp|facebookexternalhit|Twitterbot|LinkedInBot|Slackbot|TelegramBot)/i', $akiUa)) {
    if (preg_match('/(CyotekWebCopy|WebCopy|HTTrack|SiteSucker|Teleport|WebZIP|WebCopier|WebReaper|WebStripper|Offline Explorer|BlackWidow|PageGrabber|EmailSiphon|Scrapy|Wget|AhrefsBot|SemrushBot|MJ12bot|DotBot|Bytespider)/i', $akiUa)) {
        http_response_code(403);
        header('X-Robots-Tag: noindex, nofollow');
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Acesso bloqueado por política de proteção de propriedade intelectual.';
        return true;
    }
}

// Rotas antigas de WordPress (resquicio de site anterior neste dominio):
// 410 Gone instrui o Googlebot a desindexar definitivamente e parar de rastrear.
if (preg_match('#^/(?:wp-admin|wp-content|wp-includes|wp-json|wp-login\.php|xmlrpc\.php|feed|comments/feed)(?:/|$)#i', $decodedPath)) {
    http_response_code(410);
    header('X-Robots-Tag: noindex, nofollow');
    header('Content-Type: text/plain; charset=utf-8');
    echo '410 Gone';
    return true;
}

// Placeholder literal do SearchAction JSON-LD redirecionado com 301 para a raiz canonica
if ($decodedPath === '/' && isset($_GET['q']) && trim((string) $_GET['q']) === '{search_term_string}') {
    header('Location: /', true, 301);
    return true;
}

// Parametro de UI ?escolha=cliente|empresa consolidado com 301 para fragmento (#) para nao gerar URL alternativa no Google
if ($decodedPath === '/' && isset($_GET['escolha'])) {
    $esc = strtolower(trim((string) $_GET['escolha']));
    $destEsc = in_array($esc, ['cliente', 'empresa'], true) ? '/#escolha=' . $esc : '/';
    header('Location: ' . $destEsc, true, 301);
    return true;
}

// ?modo=cadastrar é o padrão de /cadastro.html; consolida com 301 para evitar URL alternativa no Google
if ($decodedPath === '/cadastro.html' && isset($_GET['modo']) && strtolower(trim((string) $_GET['modo'])) === 'cadastrar' && count($_GET) === 1) {
    header('Location: /cadastro.html', true, 301);
    return true;
}

// Templates de categoria vazios na raiz (sem ?tenant= ou ?loja=) consolidados com 301 para /
if (preg_match('#^/(hamburgueres|porcoes|bebidas|combos|acai)\.html$#i', $decodedPath) && empty($_GET['tenant']) && empty($_GET['loja'])) {
    header('Location: /', true, 301);
    return true;
}

// Páginas globais/legais com ?tenant= ou ?loja= redirecionam 301 para a URL canônica limpa
if (in_array(strtolower($decodedPath), ['/termos.html', '/privacidade.html', '/vender.html', '/cadastro.html'], true) && (isset($_GET['tenant']) || isset($_GET['loja']))) {
    $qsClean = $_GET;
    unset($qsClean['tenant'], $qsClean['loja']);
    if (strtolower($decodedPath) === '/cadastro.html' && isset($qsClean['modo']) && strtolower(trim((string) $qsClean['modo'])) === 'cadastrar' && count($qsClean) === 1) {
        unset($qsClean['modo']);
    }
    $qsOut = !empty($qsClean) ? '?' . http_build_query($qsClean) : '';
    header('Location: ' . strtolower($decodedPath) . $qsOut, true, 301);
    return true;
}

// /index.html?tenant=... redireciona 301: default -> /, loja real -> /loja/{slug}/
if (strtolower($decodedPath) === '/index.html' && empty($_GET['canal']) && (isset($_GET['tenant']) || isset($_GET['loja']))) {
    $slugIdx = strtolower(trim((string) ($_GET['tenant'] ?? $_GET['loja'] ?? '')));
    if ($slugIdx === '' || $slugIdx === 'default') {
        header('Location: /', true, 301);
        return true;
    }
    if (preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/', $slugIdx)) {
        $qsIdx = $_GET;
        unset($qsIdx['tenant'], $qsIdx['loja']);
        $qsIdxOut = !empty($qsIdx) ? '?' . http_build_query($qsIdx) : '';
        header('Location: /loja/' . rawurlencode($slugIdx) . '/' . $qsIdxOut, true, 301);
        return true;
    }
}

// Bloqueia acesso direto a arquivos sensíveis, dados internos, scripts CLI e bibliotecas
$bloqueados = [
    '#^/data(/|$)#i',
    '#^/scripts(/|$)#i',
    '#^/vendor(/|$)#i',
    '#^/mobile-capacitor(/|$)#i',
    '#^/\.#',
    '#^(?:/loja/[a-zA-Z0-9_-]+)?/(router\.php|auth_config\.php|verificar_sistema\.php|go_live_smoke\.php|worker\.php|db_pdo\.php|Database\.php|store_schema\.php|tenant_init\.php|pedido_acesso\.php|.*_lib\.php|check_braces\.js|configurar-producao\.html|openapi-pdv\.json|Dockerfile|Procfile|railway\.json|nixpacks\.toml|composer\.(json|lock)|\.env(?:\.example)?)$#i',
    '#^/loja/[a-zA-Z0-9_-]+/saas_admin\.php$#i',
    '#^/(?!manifest\.json$)[a-zA-Z0-9._-]+\.json$#i',
    '#\.(md|log|sql|sqlite|db|bak|env|example|map|sh|ps1|yml|yaml|csv|zip|tar|gz|ini|pem|key|crt|p12|pfx)$#i',
];
foreach ($bloqueados as $re) {
    if (preg_match($re, $decodedPath)) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Acesso negado.';
        return true;
    }
}

// Páginas operacionais/privadas nunca devem ser indexadas ou arquivadas por buscadores
if (preg_match('#^(?:/loja/[a-zA-Z0-9_-]+)?/(admin|superadmin|painel|cozinha|motoboy|rastreio|atendimento|tutorial)\.html$#i', $decodedPath)) {
    header('X-Robots-Tag: noindex, nofollow, noarchive');
} elseif (preg_match('#^/loja/[a-zA-Z0-9_-]+/(categoria|hamburgueres|porcoes|bebidas|combos|acai)\.html$#i', $decodedPath)) {
    header('X-Robots-Tag: noindex, follow');
} elseif (preg_match('#^/(categoria|hamburgueres|porcoes|bebidas|combos|acai)\.html$#i', $decodedPath) && empty($_GET['tenant']) && empty($_GET['loja'])) {
    header('X-Robots-Tag: noindex, follow');
} elseif ($decodedPath === '/index.html' && empty($_GET['tenant']) && empty($_GET['loja']) && empty($_GET['canal'])) {
    header('X-Robots-Tag: noindex, follow');
}

// Sitemap e Robots dinâmicos para Google Search Console (funciona em qualquer domínio)
if ($decodedPath === '/sitemap.xml') {
    require __DIR__ . '/sitemap.php';
    return true;
}
if ($decodedPath === '/robots.txt') {
    require __DIR__ . '/robots.php';
    return true;
}

$akiEmitirHtml404 = static function (): void {
    http_response_code(404);
    header('X-Robots-Tag: noindex, nofollow');
    header('Content-Type: text/html; charset=utf-8');
    echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="robots" content="noindex,nofollow">'
        . '<title>Página não encontrada (404) — AcheIAki</title>'
        . '<link rel="icon" type="image/svg+xml" href="/assets/images/acheiaki-logo.svg"><link rel="stylesheet" href="/css/acheiaki-design.css">'
        . '</head><body style="margin:0;min-height:100vh;background:#F8FAFC;color:#0F172A;font-family:Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px;">'
        . '<main style="max-width:540px;width:100%;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;padding:32px 26px;text-align:center;box-shadow:0 16px 36px -18px rgba(15,23,42,0.18);">'
        . '<img src="/assets/images/acheiaki-logo.svg" alt="AcheIAki" style="width:44px;height:44px;margin-bottom:10px;">'
        . '<h1 style="margin:0 0 8px;font-size:1.55rem;color:#0F172A;">Ops! Página ou loja não encontrada</h1>'
        . '<p style="margin:0 0 18px;color:#475569;font-size:0.96rem;line-height:1.5;">O endereço pode ter sido digitado incorretamente ou a loja saiu do ar temporariamente.</p>'
        . '<form action="/" method="get" style="display:flex;gap:8px;margin-bottom:18px;flex-wrap:wrap;">'
        . '<input type="search" name="q" aria-label="Buscar loja ou produto no AcheIAki" placeholder="Buscar lanche, pizza, loja ou bairro..." style="flex:1;min-width:190px;min-height:46px;padding:10px 14px;border-radius:12px;border:1px solid #CBD5E1;font-size:0.95rem;">'
        . '<button type="submit" style="min-height:46px;padding:10px 18px;border:none;border-radius:12px;background:#4F46E5;color:#FFFFFF;font-weight:700;cursor:pointer;">Buscar</button></form>'
        . '<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">'
        . '<a href="/" style="min-height:44px;padding:10px 18px;border-radius:12px;background:#0F172A;color:#FFFFFF;text-decoration:none;font-weight:700;display:inline-flex;align-items:center;">Ir para a página inicial</a>'
        . '<a href="/vender.html" style="min-height:44px;padding:10px 18px;border-radius:12px;background:#EEF2FF;color:#3730A3;border:1px solid #C7D2FE;text-decoration:none;font-weight:700;display:inline-flex;align-items:center;">Quero vender no AcheIAki</a>'
        . '</div></main></body></html>';
};

// Helper leve para injetar SEO, Open Graph dinâmico (por domínio e por loja), JSON-LD e SSR para Googlebot
$akiServeHtmlWithSeo = static function (string $filePath, ?string $tenantSlug = null, bool $injectBaseRoot = false) use ($akiEmitirHtml404) {
    $html = @file_get_contents($filePath);
    if ($html === false) {
        $akiEmitirHtml404();
        return;
    }
    try {
        require_once __DIR__ . '/tenant_init.php';
        require_once __DIR__ . '/saas_lib.php';
        $saas = pedidozap_saas_config();
        $rawHost = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '';
        if (strpos($rawHost, ',') !== false) {
            $rawHost = trim(explode(',', $rawHost)[0]);
        }
        $host = preg_replace('/[^a-zA-Z0-9.\-:]/', '', trim((string) $rawHost));
        $domOficial = preg_replace('/[^a-zA-Z0-9.\-:]/', '', trim((string) ($saas['dominio_base'] ?? '')));

        // Redirecionamento limpo de *.up.railway.app ou www para o domínio oficial quando configurado
        if ($domOficial !== '' && stripos($domOficial, 'up.railway.app') === false && (stripos($host, '.up.railway.app') !== false || strcasecmp($host, 'www.' . $domOficial) === 0)) {
            $reqUri = $_SERVER['REQUEST_URI'] ?? '/';
            header('Location: https://' . $domOficial . $reqUri, true, 301);
            return;
        }

        if ($host === '') {
            $host = $domOficial !== '' ? $domOficial : 'acheiakionline.com';
        }
        $isLocal = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/i', $host) === 1;
        $https = (!$isLocal)
            || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
            || (($_SERVER['SERVER_PORT'] ?? '') === '443');
        $baseUrl = ($https ? 'https' : 'http') . '://' . $host;
        $reqPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $baseFile = strtolower(basename($filePath));

        // Canonical consolidado (elimina duplicidade / vs /marketplace.html e /loja/{slug} vs /{slug} vs /loja/{slug}/index.html)
        $paginasLojaSeo = ['index.html', 'categoria.html', 'hamburgueres.html', 'porcoes.html', 'bebidas.html', 'combos.html', 'acai.html'];
        $tenantQsSeo = strtolower(trim((string) ($_GET['tenant'] ?? $_GET['loja'] ?? '')));
        if ($tenantQsSeo !== '' && !preg_match('/^[a-z0-9][a-z0-9_-]{0,63}$/', $tenantQsSeo)) {
            $tenantQsSeo = '';
        }
        if ($tenantSlug !== null && $tenantSlug !== '') {
            $canonicalUrl = $baseUrl . '/loja/' . rawurlencode($tenantSlug) . '/';
        } elseif ($tenantQsSeo !== '' && in_array($baseFile, $paginasLojaSeo, true)) {
            // /index.html?tenant=x (URL legada) aponta para a URL limpa da loja, nunca para o template /index.html (noindex)
            $canonicalUrl = $baseUrl . '/loja/' . rawurlencode($tenantQsSeo) . '/';
            if ($baseFile !== 'index.html') {
                header('X-Robots-Tag: noindex, follow');
                $html = preg_replace('/(<meta[^>]+name=["\']robots["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1noindex, follow$2', $html, 1) ?? $html;
            }
        } elseif ($reqPath === '/marketplace.html') {
            $canonicalUrl = $baseUrl . '/';
        } else {
            $canonicalUrl = $baseUrl . $reqPath;
        }

        if ($injectBaseRoot && $tenantSlug !== null && $tenantSlug !== '') {
            $inj = "<head>\n<base href=\"/\">\n<script>window.__PZ_TENANT_SLUG__=" . json_encode($tenantSlug) . ";</script>";
            $html = preg_replace('/<head>/i', $inj, $html, 1) ?? $html;
        }

        // Corrige referências legadas de imagem/domínio caso existam no template
        $html = str_replace(
            ['https://acheiaki-production.up.railway.app/', 'https://acheiaki-production.up.railway.app', '/assets/images/acheiaki-hero.jpg'],
            [$baseUrl . '/', $baseUrl, '/assets/images/hero-marketplace.jpg'],
            $html
        );

        // Raiz de templates (/index.html ou categoria sem ?tenant=) nunca deve ser indexada com placeholders
        if ($tenantSlug === null && in_array($baseFile, ['index.html', 'categoria.html', 'hamburgueres.html', 'porcoes.html', 'bebidas.html', 'combos.html', 'acai.html'], true) && empty($_GET['tenant']) && empty($_GET['loja'])) {
            $html = preg_replace('/(<meta[^>]+name=["\']robots["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1noindex, follow$2', $html, 1) ?? $html;
        }

        // Expande URLs relativas de og:url, og:image, twitter:image e canonical para o domínio ativo
        $html = preg_replace_callback('/(<meta[^>]+property=["\']og:url["\'][^>]+content=["\'])([^"\']*)(["\'])/i', static function ($m) use ($canonicalUrl) {
            return $m[1] . htmlspecialchars($canonicalUrl, ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;
        $html = preg_replace_callback('/(<meta[^>]+name=["\']twitter:url["\'][^>]+content=["\'])([^"\']*)(["\'])/i', static function ($m) use ($canonicalUrl) {
            return $m[1] . htmlspecialchars($canonicalUrl, ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;
        $html = preg_replace_callback('/(<link[^>]+rel=["\']canonical["\'][^>]+href=["\'])([^"\']*)(["\'])/i', static function ($m) use ($canonicalUrl) {
            return $m[1] . htmlspecialchars($canonicalUrl, ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;
        $html = preg_replace_callback('/(<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\'])(\/[^"\']*)(["\'])/i', static function ($m) use ($baseUrl) {
            return $m[1] . htmlspecialchars($baseUrl . $m[2], ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;

        // SSR dinâmico de lojas e cidades no Marketplace (/ e /marketplace.html) para indexação Googlebot
        if ($tenantSlug === null && $baseFile === 'marketplace.html' && strpos($html, '<!--AKI_SSR_LOJAS_START-->') !== false) {
            try {
                require_once __DIR__ . '/territorio_lib.php';
                $appEnvMkt = strtolower(trim((string) (function_exists('pz_db_env_val') ? pz_db_env_val('APP_ENV') : (getenv('APP_ENV') ?: ''))));
                $flagOcultarDemo = trim((string) (function_exists('pz_db_env_val') ? pz_db_env_val('ACHEIAKI_OCULTAR_DEMO_VITRINE') : (getenv('ACHEIAKI_OCULTAR_DEMO_VITRINE') ?: '')));
                $ocultarDemoVitrine = ($flagOcultarDemo === '1' || $appEnvMkt === 'production');
                if (!$ocultarDemoVitrine && is_file(__DIR__ . '/demo_seed_lib.php')) {
                    require_once __DIR__ . '/demo_seed_lib.php';
                    pedidozap_garantir_loja_demo();
                }
                $lojasMktSsr = pz_territorio_coletar_lojas();
                usort($lojasMktSsr, static function ($a, $b) {
                    $da = (($a['slug'] ?? '') === 'loja-demonstracao-acheiaki') ? 1 : 0;
                    $db = (($b['slug'] ?? '') === 'loja-demonstracao-acheiaki') ? 1 : 0;
                    return $da <=> $db;
                });
                $ssrCardsHtml = '';
                $ssrCidades = [];
                $ssrLdItems = [];
                $posMkt = 1;
                foreach ($lojasMktSsr as $lm) {
                    $slM = (string) ($lm['slug'] ?? '');
                    if ($slM === '' || $slM === 'default') continue;
                    $ehDemoSsr = ($slM === 'loja-demonstracao-acheiaki');
                    $nmM = (string) ($lm['nome'] ?? $slM);
                    $cidM = trim((string) ($lm['cidade'] ?? ''));
                    $baiM = trim((string) ($lm['bairro'] ?? ''));
                    $urlLojaAbs = $baseUrl . '/loja/' . rawurlencode($slM) . '/';
                    $locLabel = implode(' · ', array_filter([$baiM, $cidM]));
                    if (!$ehDemoSsr && $cidM !== '') {
                        $cSlugM = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $cidM) ?: $cidM), '-'));
                        if ($cSlugM !== '') {
                            $ssrCidades[$cSlugM] = $cidM;
                        }
                    }
                    $stTxt = $ehDemoSsr
                        ? 'Loja de demonstração · veja como fica a sua'
                        : (!empty($lm['aberto']) ? 'Aberta agora' : 'Ver catálogo');
                    $badgeDemoHtml = $ehDemoSsr
                        ? '<span style="display:inline-block;margin-bottom:6px;padding:4px 10px;border-radius:999px;background:#EEF2FF;color:#3730A3;border:1px solid #C7D2FE;font-size:0.78rem;font-weight:800;">Loja de demonstração · veja como fica a sua</span>'
                        : '';
                    $ctaLojaTxt = $ehDemoSsr ? 'Ver demonstração' : 'Ver catálogo e pedir';
                    $ssrCardsHtml .= '<article class="mkt-card"><div class="mkt-card-body">'
                        . $badgeDemoHtml
                        . '<h3><a href="/loja/' . htmlspecialchars(rawurlencode($slM), ENT_QUOTES, 'UTF-8') . '/" style="color:inherit;text-decoration:none;">' . htmlspecialchars($nmM, ENT_QUOTES, 'UTF-8') . '</a></h3>'
                        . ($locLabel !== '' ? '<p style="margin:4px 0;color:#475569;">' . htmlspecialchars($locLabel, ENT_QUOTES, 'UTF-8') . ' · ' . htmlspecialchars($stTxt, ENT_QUOTES, 'UTF-8') . '</p>' : '')
                        . '<a class="mkt-btn-go" href="/loja/' . htmlspecialchars(rawurlencode($slM), ENT_QUOTES, 'UTF-8') . '/">' . $ctaLojaTxt . '</a>'
                        . '</div></article>';
                    $ssrLdItems[] = [
                        '@type' => 'ListItem',
                        'position' => $posMkt++,
                        'url' => $urlLojaAbs,
                        'name' => $nmM,
                    ];
                }
                if ($ssrCardsHtml !== '') {
                    $html = preg_replace('/<!--AKI_SSR_LOJAS_START-->.*?<!--AKI_SSR_LOJAS_END-->/s', $ssrCardsHtml, $html, 1) ?? $html;
                }
                if (!empty($ssrCidades) && strpos($html, '<!--AKI_SSR_CIDADES_SLOT-->') !== false) {
                    $cLinks = '';
                    foreach ($ssrCidades as $cS => $cN) {
                        $cLinks .= '<a href="/cidade/' . htmlspecialchars(rawurlencode($cS), ENT_QUOTES, 'UTF-8') . '" style="display:inline-flex;align-items:center;padding:8px 14px;border-radius:999px;background:#FFFFFF;border:1px solid #CBD5E1;color:#0F172A;font-weight:600;font-size:0.9rem;text-decoration:none;">Lojas em ' . htmlspecialchars($cN, ENT_QUOTES, 'UTF-8') . '</a>';
                    }
                    $cSection = '<section class="mkt-secao" aria-label="Cidades atendidas pelo AcheIAki"><div class="mkt-sec-head"><h2>Cidades e bairros no AcheIAki</h2><span class="mkt-sec-sub">Explore lojas locais sem comissão</span></div><div style="display:flex;gap:10px;flex-wrap:wrap;">' . $cLinks . '</div></section>';
                    $html = str_replace('<!--AKI_SSR_CIDADES_SLOT-->', $cSection, $html);
                }
                if (!empty($ssrLdItems)) {
                    $ldMktScript = '<script type="application/ld+json">' . json_encode([
                        '@context' => 'https://schema.org',
                        '@type' => 'ItemList',
                        'name' => 'Lojas e estabelecimentos no AcheIAki',
                        'itemListElement' => array_slice($ssrLdItems, 0, 30),
                    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "</script>\n</head>";
                    $html = preg_replace('/<\/head>/i', $ldMktScript, $html, 1) ?? $html;
                }
            } catch (Throwable $eMktSsr) {
                // fallback preserva HTML estático
            }
        }

        // SSR dinâmico de Open Graph / Twitter Cards / H1 / Catálogo / JSON-LD para páginas individuais de loja (/loja/{slug}/)
        if ($tenantSlug !== null && $tenantSlug !== '') {
            $antT = Database::getTenant();
            Database::setTenant($tenantSlug);
            $cfgLoja = Database::readStrict('config.json');
            if (empty($cfgLoja)) {
                $cfgLoja = Database::read('config.json');
            }
            $cardLoja = Database::readStrict('cardapio.json');
            if (!is_array($cardLoja)) {
                $cardLoja = Database::read('cardapio.json');
            }
            $avLoja = Database::read('avaliacoes.json');
            Database::setTenant($antT);
            $reg = pedidozap_ler_registro();
            $metaLoja = is_array($reg[$tenantSlug] ?? null) ? $reg[$tenantSlug] : [];
            $cfgLoja = is_array($cfgLoja) ? $cfgLoja : [];

            $nomeLoja = trim((string) ($cfgLoja['NOME_LOJA'] ?? $cfgLoja['nomeLoja'] ?? $metaLoja['nome'] ?? ''));
            if ($nomeLoja === '') {
                $nomeLoja = ucwords(str_replace(['-', '_'], ' ', $tenantSlug)) . ' — AcheIAki';
            }
            $slogan = trim((string) ($cfgLoja['SLOGAN'] ?? $cfgLoja['slogan'] ?? $metaLoja['slogan'] ?? ''));
            $descSeo = trim((string) ($cfgLoja['DESCRICAO_SEO'] ?? ''));
            $descLoja = $descSeo !== ''
                ? $descSeo
                : ($slogan !== ''
                    ? $slogan . ' · Peça direto pelo AcheIAki, sem taxa extra.'
                    : 'Peça direto na ' . $nomeLoja . ' pelo AcheIAki — preço da loja, sem taxa extra.');

            $imgLoja = trim((string) ($cfgLoja['IDENTIDADE']['HERO'] ?? $cfgLoja['HERO_IMG'] ?? $cfgLoja['IDENTIDADE']['LOGO'] ?? $cfgLoja['LOGO_URL'] ?? $metaLoja['logo_url'] ?? ''));
            if ($imgLoja === '' || stripos($imgLoja, 'placeholder') !== false) {
                $imgLoja = $baseUrl . '/assets/images/hero-marketplace.jpg';
            } elseif (strpos($imgLoja, 'http') !== 0) {
                $imgLoja = $baseUrl . '/' . ltrim($imgLoja, '/');
            }
            $logoLoja = trim((string) ($cfgLoja['IDENTIDADE']['LOGO'] ?? $cfgLoja['LOGO_URL'] ?? $metaLoja['logo_url'] ?? ''));
            if ($logoLoja !== '' && strpos($logoLoja, 'http') !== 0) {
                $logoLoja = $baseUrl . '/' . ltrim($logoLoja, '/');
            }

            $nEsc = htmlspecialchars($nomeLoja, ENT_QUOTES, 'UTF-8');
            $dEsc = htmlspecialchars($descLoja, ENT_QUOTES, 'UTF-8');
            $iEsc = htmlspecialchars($imgLoja, ENT_QUOTES, 'UTF-8');

            $html = preg_replace('/<title>.*?<\/title>/is', '<title>' . $nEsc . ' — Peça direto</title>', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']description["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $dEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']author["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:title["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:site_name["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:description["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $dEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:image["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $iEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']twitter:title["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']twitter:description["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $dEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $iEsc . '$2', $html, 1) ?? $html;

            if ($baseFile === 'index.html') {
                $heroTitulo = trim((string) ($cfgLoja['TEXTOS']['HERO_TITULO'] ?? '')) ?: $nomeLoja;
                $heroSub = trim((string) ($cfgLoja['TEXTOS']['HERO_SUBTITULO'] ?? '')) ?: ($slogan !== '' ? $slogan : 'Escolha seus favoritos e peça agora.');
                $heroTitEsc = htmlspecialchars($heroTitulo, ENT_QUOTES, 'UTF-8');
                $heroSubEsc = htmlspecialchars($heroSub, ENT_QUOTES, 'UTF-8');
                $html = preg_replace('/<h1\b[^>]*data-bind=["\']nome["\'][^>]*>.*?<\/h1>/is', '<h1 data-bind="nome">' . $nEsc . '</h1>', $html, 1) ?? $html;
                $html = preg_replace('/<h4\b[^>]*data-bind=["\']nome["\'][^>]*>.*?<\/h4>/is', '<h4 data-bind="nome">' . $nEsc . '</h4>', $html, 1) ?? $html;
                $html = preg_replace('/alt=["\'](?:Nome da Sua Loja Logo|Logo da loja)["\']/i', 'alt="' . $nEsc . ' Logo"', $html) ?? $html;
                $html = preg_replace('/<h2\b[^>]*data-bind=["\']hero-titulo["\'][^>]*>.*?<\/h2>/is', '<h2 data-bind="hero-titulo">' . $heroTitEsc . '</h2>', $html, 1) ?? $html;
                $html = preg_replace('/<p\b[^>]*data-bind=["\']hero-subtitulo["\'][^>]*>.*?<\/p>/is', '<p data-bind="hero-subtitulo">' . $heroSubEsc . '</p>', $html, 1) ?? $html;

                // Extrai itens ativos do catálogo para SEO SSR (#lista-mais-pedidos, limpo pelo JS ao hidratar) e JSON-LD
                $itensSeo = [];
                $ssrProdHtml = '';
                if (is_array($cardLoja)) {
                    foreach ($cardLoja as $catItens) {
                        if (!is_array($catItens)) continue;
                        foreach ($catItens as $it) {
                            if (!is_array($it) || (($it['ativo'] ?? true) === false)) continue;
                            $nmIt = trim((string) ($it['nome'] ?? ''));
                            if ($nmIt === '') continue;
                            $itensSeo[] = $it;
                            if (count($itensSeo) <= 12) {
                                $pIt = number_format((float) ($it['preco'] ?? 0), 2, ',', '.');
                                $dIt = trim((string) ($it['descricao'] ?? ''));
                                $ssrProdHtml .= '<article class="item-card"><div class="item-info"><h3>' . htmlspecialchars($nmIt, ENT_QUOTES, 'UTF-8') . '</h3>'
                                    . ($dIt !== '' ? '<p>' . htmlspecialchars($dIt, ENT_QUOTES, 'UTF-8') . '</p>' : '')
                                    . '<div class="item-preco">R$ ' . $pIt . '</div></div></article>';
                            }
                            if (count($itensSeo) >= 30) break 2;
                        }
                    }
                }
                if ($ssrProdHtml !== '') {
                    $html = str_replace('<div id="lista-mais-pedidos" class="lista-produtos-destaque"></div>', '<div id="lista-mais-pedidos" class="lista-produtos-destaque">' . $ssrProdHtml . '</div>', $html);
                }

                // JSON-LD completo da loja para Google Rich Results
                $end = is_array($cfgLoja['ENDERECO'] ?? null) ? $cfgLoja['ENDERECO'] : [];
                $cidadeLoja = trim((string) ($end['cidade'] ?? $metaLoja['cidade'] ?? ''));
                $nichoLoja = strtolower(trim((string) ($cfgLoja['NICHO'] ?? $metaLoja['nicho'] ?? '')));
                $ehFood = in_array($nichoLoja, ['lanchonete', 'pizzaria', 'marmitaria', 'pensao', 'acai', 'confeitaria'], true);
                $ldStore = [
                    '@type' => $ehFood ? 'Restaurant' : 'LocalBusiness',
                    'name' => $nomeLoja,
                    'description' => $descLoja,
                    'url' => $canonicalUrl,
                    'image' => $imgLoja,
                    'priceRange' => '$$',
                ];
                if ($logoLoja !== '') $ldStore['logo'] = $logoLoja;
                $wpp = preg_replace('/\D/', '', (string) ($cfgLoja['WHATSAPP_NUMBER'] ?? ''));
                if ($wpp !== '') $ldStore['telephone'] = '+' . $wpp;
                if (!empty($end['rua']) || $cidadeLoja !== '') {
                    $ldStore['address'] = [
                        '@type' => 'PostalAddress',
                        'streetAddress' => trim(implode(', ', array_filter([$end['rua'] ?? '', $end['numero'] ?? '', $end['bairro'] ?? '']))),
                        'addressLocality' => $cidadeLoja,
                        'addressRegion' => (string) ($end['estado'] ?? $metaLoja['estado'] ?? ''),
                        'postalCode' => (string) ($end['cep'] ?? ''),
                        'addressCountry' => 'BR',
                    ];
                }
                $notas = [];
                foreach (array_merge(is_array($cfgLoja['AVALIACOES'] ?? null) ? $cfgLoja['AVALIACOES'] : [], is_array($avLoja) ? $avLoja : []) as $av) {
                    if (is_array($av) && isset($av['estrelas']) && (float) $av['estrelas'] >= 1 && (float) $av['estrelas'] <= 5) {
                        $notas[] = (float) $av['estrelas'];
                    }
                }
                if (count($notas) > 0) {
                    $ldStore['aggregateRating'] = [
                        '@type' => 'AggregateRating',
                        'ratingValue' => round(array_sum($notas) / count($notas), 1),
                        'reviewCount' => count($notas),
                    ];
                }
                if (!empty($itensSeo)) {
                    $freteCfg = is_array($cfgLoja['FRETE'] ?? null) ? $cfgLoja['FRETE'] : [];
                    $freteFixoVal = (strtolower(trim((string) ($freteCfg['modo'] ?? ''))) === 'fixo' && isset($freteCfg['taxa_fixa']) && is_numeric($freteCfg['taxa_fixa']) && (float) $freteCfg['taxa_fixa'] >= 0)
                        ? number_format((float) $freteCfg['taxa_fixa'], 2, '.', '')
                        : null;
                    $estadoFrete = trim((string) ($end['estado'] ?? $metaLoja['estado'] ?? ''));
                    $listEls = [];
                    foreach ($itensSeo as $it) {
                        $rawImgIt = trim((string) ($it['imagem'] ?? $it['foto'] ?? ''));
                        if ($rawImgIt === '' || stripos($rawImgIt, 'data:') === 0 || stripos($rawImgIt, 'placeholder') !== false) {
                            $imgItAbs = $imgLoja;
                        } elseif (stripos($rawImgIt, 'http://') === 0 || stripos($rawImgIt, 'https://') === 0) {
                            $imgItAbs = $rawImgIt;
                        } else {
                            $imgItAbs = $baseUrl . '/' . ltrim($rawImgIt, '/');
                        }
                        $semEstoque = !empty($it['esgotado'])
                            || (($it['ativo'] ?? true) === false)
                            || (isset($it['estoque']) && is_numeric($it['estoque']) && (float) $it['estoque'] <= 0);
                        $offerLd = [
                            '@type' => 'Offer',
                            'url' => $canonicalUrl,
                            'price' => number_format((float) ($it['preco'] ?? 0), 2, '.', ''),
                            'priceCurrency' => 'BRL',
                            'availability' => $semEstoque ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
                        ];
                        if ($freteFixoVal !== null) {
                            $destFrete = ['@type' => 'DefinedRegion', 'addressCountry' => 'BR'];
                            if ($estadoFrete !== '') {
                                $destFrete['addressRegion'] = $estadoFrete;
                            }
                            $offerLd['shippingDetails'] = [
                                '@type' => 'OfferShippingDetails',
                                'shippingRate' => [
                                    '@type' => 'MonetaryAmount',
                                    'value' => $freteFixoVal,
                                    'currency' => 'BRL',
                                ],
                                'shippingDestination' => $destFrete,
                            ];
                        }
                        $prodLd = [
                            '@type' => 'Product',
                            'name' => (string) $it['nome'],
                            'image' => $imgItAbs,
                            'description' => (string) ($it['descricao'] ?? ''),
                            'offers' => $offerLd,
                        ];
                        $marcaIt = trim((string) ($it['marca'] ?? ''));
                        if ($marcaIt !== '') {
                            $prodLd['brand'] = ['@type' => 'Brand', 'name' => $marcaIt];
                        }
                        $gtinIt = preg_replace('/\D/', '', (string) ($it['gtin'] ?? $it['ean'] ?? ''));
                        if (in_array(strlen($gtinIt), [8, 12, 13, 14], true)) {
                            $prodLd['gtin'] = $gtinIt;
                        }
                        $listEls[] = $prodLd;
                    }
                    $ldStore['mainEntity'] = ['@type' => 'ItemList', 'name' => 'Catálogo', 'itemListElement' => $listEls];
                }
                $bcItems = [['@type' => 'ListItem', 'position' => 1, 'name' => 'AcheIAki', 'item' => $baseUrl . '/']];
                if ($cidadeLoja !== '') {
                    $cidSlugLd = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $cidadeLoja) ?: $cidadeLoja), '-'));
                    if ($cidSlugLd !== '') {
                        $bcItems[] = ['@type' => 'ListItem', 'position' => 2, 'name' => $cidadeLoja, 'item' => $baseUrl . '/cidade/' . rawurlencode($cidSlugLd)];
                    }
                }
                $bcItems[] = ['@type' => 'ListItem', 'position' => count($bcItems) + 1, 'name' => $nomeLoja, 'item' => $canonicalUrl];
                $ldStoreScript = '<script id="seo-jsonld" data-ssr="1" type="application/ld+json">' . json_encode([
                    '@context' => 'https://schema.org',
                    '@graph' => [$ldStore, ['@type' => 'BreadcrumbList', 'itemListElement' => $bcItems]],
                ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "</script>\n</head>";
                $html = preg_replace('/<\/head>/i', $ldStoreScript, $html, 1) ?? $html;
            }
        }

        $gsc = trim((string) ($saas['google_site_verification'] ?? ''));
        if ($gsc !== '' && stripos($html, 'google-site-verification') === false) {
            $meta = '<meta name="google-site-verification" content="' . htmlspecialchars($gsc, ENT_QUOTES, 'UTF-8') . '">' . "\n</head>";
            $html = preg_replace('/<\/head>/i', $meta, $html, 1) ?? $html;
        }
        $dpo = trim((string) ($saas['dpo_email'] ?? '')) ?: 'contato@acheiakionline.com';
        if (stripos($dpo, '@acheiaki.com.br') !== false || stripos($dpo, '@gmail.com') !== false || strcasecmp($dpo, 'privacidade@acheiakionline.com') === 0) {
            $dpo = 'contato@acheiakionline.com';
        }
        $emailCom = trim((string) ($saas['email_comercial'] ?? '')) ?: 'contato@acheiakionline.com';
        if (stripos($emailCom, '@acheiaki.com.br') !== false || stripos($emailCom, '@gmail.com') !== false) {
            $emailCom = 'contato@acheiakionline.com';
        }
        $razaoPlat = trim((string) ($saas['razao_social'] ?? ''));
        $cnpjPlat = trim((string) ($saas['cnpj_plataforma'] ?? ''));
        $nomePlat = trim((string) ($saas['nome_plataforma'] ?? '')) ?: 'AcheIAki';
        $endPlat = trim((string) ($saas['endereco_comercial'] ?? ''));
        $cidAtPlat = trim((string) ($saas['cidade_atendimento'] ?? ''));
        $horAtPlat = trim((string) ($saas['horario_atendimento'] ?? ''));
        if ($horAtPlat === '' || $horAtPlat === 'Seg a Sáb · 08h às 20h') {
            $horAtPlat = 'Plataforma ativa 24h (o horário de funcionamento de cada loja é definido pelo próprio comerciante)';
        }
        $zapPlat = preg_replace('/\D/', '', (string) ($saas['suporte_whatsapp'] ?? ''));

        if (strpos($html, '<!--AKI_DPO_EMAIL-->') !== false) {
            $html = preg_replace('/<!--AKI_DPO_EMAIL-->.*?<!--\/AKI_DPO_EMAIL-->/s', htmlspecialchars($dpo, ENT_QUOTES, 'UTF-8'), $html) ?? $html;
        }
        $cnpjDigitos = preg_replace('/\D/', '', $cnpjPlat);
        $cnpjExibicao = $cnpjPlat;
        if (strlen($cnpjDigitos) === 14) {
            $cnpjExibicao = substr($cnpjDigitos, 0, 2) . '.' . substr($cnpjDigitos, 2, 3) . '.' . substr($cnpjDigitos, 5, 3) . '/' . substr($cnpjDigitos, 8, 4) . '-' . substr($cnpjDigitos, 12, 2);
        }
        $partesId = ['<strong>Plataforma:</strong> ' . htmlspecialchars($razaoPlat !== '' ? ($razaoPlat . ' (' . $nomePlat . ')') : $nomePlat, ENT_QUOTES, 'UTF-8')];
        $partesId[] = '<strong>CNPJ:</strong> ' . htmlspecialchars($cnpjExibicao !== '' ? $cnpjExibicao : 'pendente de publicação no cadastro da operadora', ENT_QUOTES, 'UTF-8');
        if ($endPlat !== '') {
            $partesId[] = '<strong>Endereço comercial:</strong> ' . htmlspecialchars($endPlat, ENT_QUOTES, 'UTF-8');
        }
        $partesId[] = '<strong>E-mail comercial:</strong> ' . htmlspecialchars($emailCom, ENT_QUOTES, 'UTF-8');
        $partesId[] = '<strong>E-mail LGPD (DPO):</strong> ' . htmlspecialchars($dpo, ENT_QUOTES, 'UTF-8');
        if ($zapPlat !== '') {
            $partesId[] = '<strong>WhatsApp comercial:</strong> +' . htmlspecialchars($zapPlat, ENT_QUOTES, 'UTF-8');
        }
        if (strpos($html, '<!--AKI_IDENTIFICACAO_PLATAFORMA-->') !== false) {
            $blocoId = '<div class="aviso-box" id="identificacao-plataforma"><strong>Identificação da Plataforma (Controlador):</strong> ' . implode(' · ', $partesId) . '.</div>';
            $html = str_replace('<!--AKI_IDENTIFICACAO_PLATAFORMA-->', $blocoId, $html);
        }

        if ($tenantSlug === null && in_array($baseFile, ['marketplace.html', 'vender.html', 'cadastro.html', 'termos.html', 'privacidade.html'], true) && strpos($html, 'id="aki-institucional-rodape"') === false) {
            $regiaoTxt = $cidAtPlat !== '' ? $cidAtPlat : 'Comércio e delivery local no Brasil';
            if ($zapPlat === '' || $zapPlat === '5521988366537') {
                $zapPlat = '5521976155163';
            }
            $wppHref = 'https://wa.me/' . $zapPlat;
            $wppShow = $zapPlat === '5521976155163' ? '+55 21 97615-5163' : ('+' . htmlspecialchars($zapPlat, ENT_QUOTES, 'UTF-8'));
            $rodapeEmpresa = '<section id="aki-institucional-rodape" aria-label="Quem faz o AcheIAki e Contato Comercial" style="max-width:1120px;margin:0 auto 92px;padding:20px 18px;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;font-size:0.86rem;color:#334155;line-height:1.55;">'
                . '<div id="quem-faz" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px;">'
                . '<div><strong style="display:block;color:#0F172A;margin-bottom:4px;font-size:0.95rem;">Quem faz o AcheIAki</strong>'
                . '<p style="margin:0;">O <strong>AcheIAki</strong> nasceu para ajudar negócios de bairro (lanchonetes, pizzarias, mercados e lojas locais) a vender direto para o cliente sem pagar comissão por pedido.</p></div>'
                . '<div id="contato"><strong style="display:block;color:#0F172A;margin-bottom:4px;font-size:0.95rem;">Contato Comercial &amp; Atendimento</strong>'
                . '<p style="margin:0;"><strong>WhatsApp:</strong> <a href="' . $wppHref . '" target="_blank" rel="noopener" style="color:#4F46E5;font-weight:700;">' . $wppShow . '</a> · <strong>E-mail comercial:</strong> <a href="mailto:' . htmlspecialchars($emailCom, ENT_QUOTES, 'UTF-8') . '" style="color:#4F46E5;font-weight:700;">' . htmlspecialchars($emailCom, ENT_QUOTES, 'UTF-8') . '</a><br>'
                . '<strong>Região:</strong> ' . htmlspecialchars($regiaoTxt, ENT_QUOTES, 'UTF-8') . ' · <strong>Horário:</strong> ' . htmlspecialchars($horAtPlat, ENT_QUOTES, 'UTF-8') . '</p></div>'
                . '<div><strong style="display:block;color:#0F172A;margin-bottom:4px;font-size:0.95rem;">Empresa &amp; Privacidade (LGPD)</strong>'
                . '<p style="margin:0;">' . ($razaoPlat !== '' ? '<strong>Razão Social:</strong> ' . htmlspecialchars($razaoPlat, ENT_QUOTES, 'UTF-8') . '<br>' : '')
                . '<strong>CNPJ:</strong> ' . htmlspecialchars($cnpjExibicao !== '' ? $cnpjExibicao : 'pendente de publicação no cadastro da operadora', ENT_QUOTES, 'UTF-8') . '<br>'
                . ($endPlat !== '' ? '<strong>Endereço:</strong> ' . htmlspecialchars($endPlat, ENT_QUOTES, 'UTF-8') . '<br>' : '')
                . '<strong>DPO / Privacidade:</strong> <a href="mailto:' . htmlspecialchars($dpo, ENT_QUOTES, 'UTF-8') . '" style="color:#4F46E5;font-weight:700;">' . htmlspecialchars($dpo, ENT_QUOTES, 'UTF-8') . '</a> · <a href="/termos.html" style="color:#4F46E5;">Termos</a> · <a href="/privacidade.html" style="color:#4F46E5;">Privacidade</a></p></div>'
                . '</div></section>' . "\n</body>";
            $html = preg_replace('/<\/body>/i', $rodapeEmpresa, $html, 1) ?? $html;
        }
    } catch (Throwable $e) {
        // segue normalmente sem bloquear o HTML
    }
    header('Content-Type: text/html; charset=utf-8');
    echo $html;
};

// URLs duplicadas da home (/marketplace.html e /index.php) consolidadas com 301 na raiz canônica
if (preg_match('#^/(marketplace\.html|index\.php)$#i', $decodedPath)) {
    $qsHome = (string) ($_SERVER['QUERY_STRING'] ?? '');
    header('Location: /' . ($qsHome !== '' ? '?' . $qsHome : ''), true, 301);
    return true;
}

// Raiz abre o Marketplace AcheIAki com SEO e HTTPS canônico
if ($decodedPath === '/' || $decodedPath === '') {
    $akiServeHtmlWithSeo(__DIR__ . '/marketplace.html');
    return true;
}
if (preg_match('#^/[A-Za-z0-9_-]+\.html$#', $decodedPath) && stripos($decodedPath, '/google') !== 0 && is_file(__DIR__ . $decodedPath)) {
    $akiServeHtmlWithSeo(__DIR__ . $decodedPath);
    return true;
}

// Páginas SEO locais por cidade (/cidade/{slug-cidade}) renderizadas no servidor
if (preg_match('#^/cidade/([a-z0-9-]+)/?$#i', $decodedPath, $mCidade)) {
    require_once __DIR__ . '/tenant_init.php';
    require_once __DIR__ . '/saas_lib.php';
    require_once __DIR__ . '/territorio_lib.php';
    $saasCidade = pedidozap_saas_config();
    $rawHostCid = $_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? '';
    if (strpos($rawHostCid, ',') !== false) $rawHostCid = trim(explode(',', $rawHostCid)[0]);
    $hostCid = preg_replace('/[^a-zA-Z0-9.\-:]/', '', trim((string) $rawHostCid));
    $domCidCfg = preg_replace('/[^a-zA-Z0-9.\-:]/', '', trim((string) ($saasCidade['dominio_base'] ?? '')));
    if ($domCidCfg !== '' && stripos($domCidCfg, 'up.railway.app') === false && (stripos($hostCid, '.up.railway.app') !== false || strcasecmp($hostCid, 'www.' . $domCidCfg) === 0)) {
        header('Location: https://' . $domCidCfg . ($_SERVER['REQUEST_URI'] ?? '/'), true, 301);
        return true;
    }
    $slugCidade = strtolower($mCidade[1]);
    $todasLojas = pz_territorio_coletar_lojas();
    $lojasCidade = [];
    $lojasReaisCidade = [];
    $nomeCidade = ucwords(str_replace('-', ' ', $slugCidade));
    foreach ($todasLojas as $l) {
        $cid = trim((string) ($l['cidade'] ?? ''));
        if ($cid === '') continue;
        $cidSlug = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $cid) ?: $cid), '-'));
        if ($cidSlug === $slugCidade) {
            $nomeCidade = $cid;
            $lojasCidade[] = $l;
            if (($l['slug'] ?? '') !== 'loja-demonstracao-acheiaki') {
                $lojasReaisCidade[] = $l;
            }
        }
    }
    $temReaisCidade = !empty($lojasReaisCidade);
    $domCid = $hostCid ?: ($domCidCfg ?: 'acheiakionline.com');
    $baseCid = ((preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/i', $domCid) === 1 && empty($_SERVER['HTTPS'])) ? 'http' : 'https') . '://' . $domCid;
    $urlCid = $baseCid . '/cidade/' . rawurlencode($slugCidade);
    $ogImgCid = $baseCid . '/assets/images/hero-marketplace.jpg';
    header('Content-Type: text/html; charset=utf-8');
    $cidEsc = htmlspecialchars($nomeCidade, ENT_QUOTES, 'UTF-8');
    $uEsc = htmlspecialchars($urlCid, ENT_QUOTES, 'UTF-8');
    $gscCid = trim((string) ($saasCidade['google_site_verification'] ?? ''));
    if (empty($lojasCidade)) {
        http_response_code(404);
        header('X-Robots-Tag: noindex, follow');
    } elseif (!$temReaisCidade) {
        http_response_code(200);
        header('X-Robots-Tag: noindex, follow');
    } else {
        http_response_code(200);
        header('X-Robots-Tag: all');
    }
    echo "<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">";
    echo "<title>" . ($temReaisCidade ? "Lojas, Serviços e Comida em {$cidEsc} | AcheIAki Taxa Zero" : "AcheIAki em {$cidEsc} — Fase de lançamento e demonstração") . "</title>";
    echo "<meta name=\"description\" content=\"Peça direto de mercados, farmácias, pet shops, lojas e restaurantes em {$cidEsc}. Sem comissão para a loja, preço de balcão pra você.\">";
    echo !$temReaisCidade ? "<meta name=\"robots\" content=\"noindex, follow\">" : "<meta name=\"robots\" content=\"index, follow, max-image-preview:large\"><link rel=\"canonical\" href=\"{$uEsc}\"><link rel=\"alternate\" hreflang=\"pt-BR\" href=\"{$uEsc}\">";
    echo "<meta property=\"og:type\" content=\"website\"><meta property=\"og:locale\" content=\"pt_BR\"><meta property=\"og:site_name\" content=\"AcheIAki\"><meta property=\"og:url\" content=\"{$uEsc}\">";
    echo "<meta property=\"og:title\" content=\"AcheIAki em {$cidEsc} — Lojas e Comida direto da loja\">";
    echo "<meta property=\"og:description\" content=\"Peça direto de estabelecimentos em {$cidEsc} sem taxa extra.\">";
    echo "<meta property=\"og:image\" content=\"" . htmlspecialchars($ogImgCid, ENT_QUOTES, 'UTF-8') . "\">";
    echo "<meta name=\"twitter:card\" content=\"summary_large_image\"><meta name=\"twitter:title\" content=\"AcheIAki em {$cidEsc}\"><meta name=\"twitter:image\" content=\"" . htmlspecialchars($ogImgCid, ENT_QUOTES, 'UTF-8') . "\">";
    if ($gscCid !== '') {
        echo '<meta name="google-site-verification" content="' . htmlspecialchars($gscCid, ENT_QUOTES, 'UTF-8') . '">';
    }
    if ($temReaisCidade) {
        $ldCidItems = [];
        foreach ($lojasReaisCidade as $idx => $lc) {
            $ldCidItems[] = ['@type' => 'ListItem', 'position' => $idx + 1, 'name' => (string) $lc['nome'], 'url' => $baseCid . '/' . ltrim((string) $lc['url_loja'], '/')];
        }
        echo '<script type="application/ld+json">' . json_encode([
            '@context' => 'https://schema.org',
            '@graph' => [
                ['@type' => 'CollectionPage', 'name' => 'Lojas em ' . $nomeCidade, 'url' => $urlCid, 'mainEntity' => ['@type' => 'ItemList', 'itemListElement' => $ldCidItems]],
                ['@type' => 'BreadcrumbList', 'itemListElement' => [
                    ['@type' => 'ListItem', 'position' => 1, 'name' => 'AcheIAki', 'item' => $baseCid . '/'],
                    ['@type' => 'ListItem', 'position' => 2, 'name' => $nomeCidade, 'item' => $urlCid],
                ]],
            ],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . '</script>';
    }
    echo "<link rel=\"icon\" type=\"image/svg+xml\" href=\"/assets/images/acheiaki-logo.svg\"><link rel=\"stylesheet\" href=\"/css/acheiaki-design.css\"><link rel=\"stylesheet\" href=\"/css/marketplace.css\"></head>";
    echo "<body class=\"mkt-body\"><main class=\"mkt-main\" style=\"padding:24px 16px;\">";
    echo "<a href=\"/\" style=\"color:#4F46E5;font-weight:700;text-decoration:none;\">← Voltar para o AcheIAki</a>";
    echo "<h1 style=\"margin:12px 0 6px;\">" . ($temReaisCidade ? "Lojas, Serviços e Comida em {$cidEsc}" : "{$cidEsc} em fase de lançamento no AcheIAki") . "</h1>";
    echo "<p style=\"color:#475569;margin:0 0 20px;\">Sem comissão para a loja, preço de balcão pra você. A taxa de entrega é definida por cada loja.</p>";
    if (empty($lojasCidade)) {
        echo "<div class=\"aki-empty-state\"><h3>Ainda não temos lojas reais cadastradas em {$cidEsc}</h3><p>Indique uma loja do seu bairro na página inicial ou cadastre a sua empresa com 30 dias grátis.</p><a class=\"mkt-btn-prim\" href=\"/cadastro.html\">Cadastrar empresa em {$cidEsc}</a></div>";
    } else {
        if (!$temReaisCidade) {
            echo "<div class=\"aki-launch-notice\" style=\"margin-bottom:16px;\"><strong>Ambiente de demonstração:</strong> ainda não há lojas reais publicadas em {$cidEsc}. Veja abaixo como funciona a vitrine de demonstração ou cadastre sua loja com <strong>30 dias grátis e 0% de comissão</strong>.</div>";
        }
        echo "<div class=\"mkt-grid\">";
        foreach ($lojasCidade as $lc) {
            $ehDemoCid = (($lc['slug'] ?? '') === 'loja-demonstracao-acheiaki');
            $n = htmlspecialchars((string) $lc['nome'], ENT_QUOTES, 'UTF-8');
            $b = htmlspecialchars((string) ($lc['bairro'] ?? ''), ENT_QUOTES, 'UTF-8');
            $u = '/' . ltrim(htmlspecialchars((string) $lc['url_loja'], ENT_QUOTES, 'UTF-8'), '/');
            $st = $ehDemoCid ? 'Loja de demonstração · veja como fica a sua' : (!empty($lc['aberto']) ? 'Aberta agora' : 'Ver catálogo');
            $ctaCid = $ehDemoCid ? 'Ver demonstração' : 'Ver catálogo e pedir';
            echo "<article class=\"mkt-card\"><div class=\"mkt-card-body\"><h3>{$n}</h3><p>{$b} · {$st}</p><a class=\"mkt-btn-go\" href=\"{$u}\">{$ctaCid}</a></div></article>";
        }
        echo "</div>";
    }
    echo "<footer style=\"margin-top:32px;padding-top:16px;border-top:1px solid #E2E8F0;display:flex;gap:14px;flex-wrap:wrap;font-size:0.9rem;\"><a href=\"/\">Marketplace</a><a href=\"/vender.html\">Para Lojistas</a><a href=\"/cadastro.html\">Cadastrar Loja</a><a href=\"/termos.html\">Termos de Uso</a><a href=\"/privacidade.html\">Privacidade</a></footer>";
    echo "</main></body></html>";
    return true;
}

// Fallback dinâmico caso .webp pré-comprimido ainda não exista em disco local (converte o .png/.jpg original)
if (preg_match('#^(?:/loja/[a-zA-Z0-9_-]+)?/assets/images/([a-zA-Z0-9._-]+)\.webp$#i', $decodedPath, $mWebp)) {
    $webpDisk = __DIR__ . '/assets/images/' . $mWebp[1] . '.webp';
    if (!is_file($webpDisk)) {
        foreach (['png', 'jpg', 'jpeg'] as $extCand) {
            $origDisk = __DIR__ . '/assets/images/' . $mWebp[1] . '.' . $extCand;
            if (is_file($origDisk)) {
                $_GET['t'] = 'assets';
                $_GET['f'] = $mWebp[1] . '.' . $extCand;
                $_GET['fmt'] = 'webp';
                require __DIR__ . '/media.php';
                return true;
            }
        }
    }
}

// Otimização automática para WebP/AVIF e CDN (Cloudflare R2 / S3) nas imagens pesadas de assets/images e assets/lojas
if (preg_match('#^(?:/loja/[a-zA-Z0-9_-]+)?/assets/images/([a-zA-Z0-9._-]+)\.(?:png|jpg|jpeg)$#i', $decodedPath, $mAsset)) {
    $baseAssetName = $mAsset[1];
    $origName = basename($decodedPath);
    $diskAsset = __DIR__ . '/assets/images/' . $origName;
    if (is_file($diskAsset)) {
        require_once __DIR__ . '/media_cdn_lib.php';
        $cdnUrl = pz_media_cdn_url('assets/images/' . $origName);
        if ($cdnUrl !== ('assets/images/' . $origName)) {
            header('Location: ' . $cdnUrl, true, 302);
            return true;
        }
        $acceptHeader = strtolower((string) ($_SERVER['HTTP_ACCEPT'] ?? ''));
        $querWebp = (strpos($acceptHeader, 'image/webp') !== false || ($_GET['fmt'] ?? '') === 'webp') && empty($_GET['w']);
        $preWebp = __DIR__ . '/assets/images/' . $baseAssetName . '.webp';
        if ($querWebp && is_file($preWebp) && is_readable($preWebp)) {
            $etag = '"' . sha1($preWebp . '|' . (@filemtime($preWebp) ?: 0) . '|' . (@filesize($preWebp) ?: 0)) . '"';
            header('Content-Type: image/webp');
            header('Vary: Accept');
            header('Cache-Control: public, max-age=2592000, immutable');
            header('X-Media-Optimized: precompressed-webp');
            header('ETag: ' . $etag);
            if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
                http_response_code(304);
                return true;
            }
            readfile($preWebp);
            return true;
        }
        if (strpos($acceptHeader, 'image/webp') !== false || strpos($acceptHeader, 'image/avif') !== false || !empty($_GET['w']) || !empty($_GET['fmt'])) {
            $_GET['t'] = 'assets';
            $_GET['f'] = $origName;
            require __DIR__ . '/media.php';
            return true;
        }
    }
}

// Fallback de imagens de produtos salvas no SQL (Railway ephemeral disk) ou WebP sob demanda
if (preg_match('#^/assets/lojas/([a-zA-Z0-9_-]+)/([a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|gif))$#i', $decodedPath, $mImg)) {
    $disk = __DIR__ . $decodedPath;
    $acceptHeader = strtolower((string) ($_SERVER['HTTP_ACCEPT'] ?? ''));
    if (!is_file($disk) || strpos($acceptHeader, 'image/webp') !== false || !empty($_GET['w']) || !empty($_GET['fmt'])) {
        $_GET['t'] = $mImg[1];
        $_GET['f'] = $mImg[2];
        require __DIR__ . '/media.php';
        return true;
    }
}

// Helper de entrega de ativos estáticos com ETag + Cache-Control (reduz banda/egress no Railway)
$akiServeStaticAsset = static function (string $filePath) {
    $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
    $mimes = [
        'css' => 'text/css; charset=utf-8',
        'js' => 'application/javascript; charset=utf-8',
        'png' => 'image/png',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'webp' => 'image/webp',
        'gif' => 'image/gif',
        'svg' => 'image/svg+xml',
        'ico' => 'image/x-icon',
        'woff2' => 'font/woff2',
        'woff' => 'font/woff',
        'json' => 'application/json; charset=utf-8',
    ];
    if (!isset($mimes[$ext])) {
        return false;
    }
    $mtime = @filemtime($filePath) ?: 0;
    $size = @filesize($filePath) ?: 0;
    $etag = '"' . sha1($filePath . '|' . $mtime . '|' . $size) . '"';
    $isMedia = in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'woff2', 'woff'], true);
    $maxAge = $isMedia ? 2592000 : (!empty($_GET['v']) ? 86400 : 3600);
    header('Content-Type: ' . $mimes[$ext]);
    header('ETag: ' . $etag);
    header('Cache-Control: public, max-age=' . $maxAge);
    if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
        http_response_code(304);
        return true;
    }
    readfile($filePath);
    return true;
};

// Multi-tenant: /loja/{slug}/(css|js|assets)/...
if (preg_match('#^/loja/([a-zA-Z0-9_-]+)/(css|js|assets)/(.*)$#i', $decodedPath, $m)) {
    $rel = '/' . $m[2] . '/' . $m[3];
    $alvo = realpath(__DIR__ . $rel);
    $raiz = realpath(__DIR__);
    if ($alvo && $raiz && strpos($alvo, $raiz) === 0 && is_file($alvo)) {
        if ($akiServeStaticAsset($alvo)) {
            return true;
        }
        return false;
    }
    if (preg_match('#^/assets/lojas/([a-zA-Z0-9_-]+)/([a-zA-Z0-9._-]+)$#i', $rel, $mSql)) {
        $_GET['t'] = $mSql[1];
        $_GET['f'] = $mSql[2];
        require __DIR__ . '/media.php';
        return true;
    }
    http_response_code(404);
    return true;
}

// Multi-tenant: /loja/{slug}/{arquivo}.php
if (preg_match('#^/loja/([a-zA-Z0-9_-]+)/([A-Za-z0-9_-]+\.php)$#i', $decodedPath, $m)) {
    $phpFile = __DIR__ . '/' . $m[2];
    if (is_file($phpFile) && basename($phpFile) !== 'router.php' && basename($phpFile) !== 'auth_config.php') {
        $_GET['tenant'] = $m[1];
        require $phpFile;
        return true;
    }
    http_response_code(404);
    return true;
}

// Multi-tenant: /loja/{slug}/ ou /loja/{slug}/{arquivo}.html
if (preg_match('#^/loja/([a-zA-Z0-9_-]+)(?:/([A-Za-z0-9_-]+\.html)?)?$#i', $decodedPath, $m)) {
    $slugLojaRota = strtolower((string) $m[1]);
    $htmlName = !empty($m[2]) ? $m[2] : 'index.html';
    $htmlLow = strtolower($htmlName);
    if (in_array($htmlLow, ['marketplace.html', 'vender.html', 'cadastro.html', 'termos.html', 'privacidade.html'], true)) {
        $destinoRoot = ($htmlLow === 'marketplace.html') ? '/' : '/' . $htmlLow;
        $qsRoot = $_GET;
        unset($qsRoot['tenant'], $qsRoot['loja']);
        if ($htmlLow === 'cadastro.html' && isset($qsRoot['modo']) && strtolower(trim((string) $qsRoot['modo'])) === 'cadastrar' && count($qsRoot) === 1) {
            unset($qsRoot['modo']);
        }
        $qsStr = !empty($qsRoot) ? '?' . http_build_query($qsRoot) : '';
        header('Location: ' . $destinoRoot . $qsStr, true, 301);
        return true;
    }
    $paginasPublicasComprador = ['index.html', 'categoria.html', 'hamburgueres.html', 'porcoes.html', 'bebidas.html', 'combos.html', 'acai.html'];
    if (in_array($htmlLow, $paginasPublicasComprador, true)) {
        try {
            require_once __DIR__ . '/tenant_init.php';
            require_once __DIR__ . '/saas_lib.php';
            if ($slugLojaRota !== 'default' && $slugLojaRota !== 'loja-demonstracao-acheiaki' && !Database::tenantDataExists($slugLojaRota)) {
                $akiEmitirHtml404();
                return true;
            }
            if (pedidozap_loja_bloqueada($slugLojaRota)) {
                http_response_code(404);
                header('X-Robots-Tag: noindex, nofollow, noarchive');
                header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
                header('Content-Type: text/html; charset=utf-8');
                echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">'
                    . '<meta name="robots" content="noindex,nofollow">'
                    . '<title>Estabelecimento indisponível — AcheIAki</title>'
                    . '<style>body{margin:0;font-family:Inter,system-ui,sans-serif;background:#231915;color:#faf7f2;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;}'
                    . '.box{max-width:440px;background:#2d201a;border:1px solid rgba(251,146,60,0.25);border-radius:18px;padding:30px 24px;box-shadow:0 20px 45px rgba(0,0,0,0.35);}'
                    . 'h1{margin:0 0 10px;font-size:1.4rem;}p{margin:0 0 18px;color:#cbd5e1;line-height:1.55;font-size:0.96rem;}'
                    . 'a.btn{display:inline-block;background:#e85d04;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:12px;}</style></head>'
                    . '<body><div class="box"><h1>Estabelecimento indisponível no momento</h1>'
                    . '<p>Esta loja não está recebendo pedidos no momento pelo AcheIAki. Veja outras opções abertas na sua região.</p>'
                    . '<a class="btn" href="/">Explorar Marketplace AcheIAki</a></div></body></html>';
                return true;
            }
        } catch (Throwable $eShadow) {
            // fallback segue fluxo normal
        }
    }
    $htmlFile = __DIR__ . '/' . $htmlName;
    if (is_file($htmlFile)) {
        header('Cache-Control: no-cache, no-store, must-revalidate');
        $akiServeHtmlWithSeo($htmlFile, $slugLojaRota);
        return true;
    }
    $akiEmitirHtml404();
    return true;
}

// Arquivo estático ou PHP direto na raiz
$target = realpath(__DIR__ . $decodedPath);
$root = realpath(__DIR__);
if ($target && $root && strpos($target, $root) === 0 && is_file($target)) {
    if ($akiServeStaticAsset($target)) {
        return true;
    }
    return false; // deixa o servidor PHP nativo servir normalmente
}

// URL curta limpa na raiz: /{slug} ou /{slug}/ (apenas para lojas existentes)
if (preg_match('#^/([a-zA-Z0-9_-]{2,64})/?$#', $decodedPath, $mCurto)) {
    $slugCurto = strtolower((string) $mCurto[1]);
    try {
        require_once __DIR__ . '/tenant_init.php';
        require_once __DIR__ . '/saas_lib.php';
        if ($slugCurto === 'loja-demonstracao-acheiaki' || Database::tenantDataExists($slugCurto)) {
            if (pedidozap_loja_bloqueada($slugCurto)) {
                http_response_code(404);
                header('X-Robots-Tag: noindex, nofollow, noarchive');
                header('Content-Type: text/html; charset=utf-8');
                echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="robots" content="noindex,nofollow"><title>Indisponível — AcheIAki</title></head><body style="margin:0;font-family:Inter,system-ui,sans-serif;background:#231915;color:#faf7f2;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;"><div><h1>Estabelecimento indisponível no momento</h1><p><a href="/" style="color:#fb923c;">Voltar ao Marketplace AcheIAki</a></p></div></body></html>';
                return true;
            }
            header('Cache-Control: no-cache, no-store, must-revalidate');
            $akiServeHtmlWithSeo(__DIR__ . '/index.html', $slugCurto, true);
            return true;
        }
    } catch (Throwable $eCurto) {
        // segue fluxo 404
    }
}

$akiEmitirHtml404();
return true;
