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

// Bloqueia acesso direto a arquivos sensíveis, dados internos, scripts CLI e bibliotecas
$bloqueados = [
    '#^/data(/|$)#i',
    '#^/scripts(/|$)#i',
    '#^/vendor(/|$)#i',
    '#^/mobile-capacitor(/|$)#i',
    '#^/\.#',
    '#^(?:/loja/[a-zA-Z0-9_-]+)?/(router\.php|auth_config\.php|verificar_sistema\.php|go_live_smoke\.php|worker\.php|db_pdo\.php|Database\.php|store_schema\.php|tenant_init\.php|pedido_acesso\.php|.*_lib\.php|check_braces\.js|configurar-producao\.html|openapi-pdv\.json|Dockerfile|Procfile|railway\.json|nixpacks\.toml|composer\.(json|lock)|\.env(?:\.example)?)$#i',
    '#^/loja/[a-zA-Z0-9_-]+/saas_admin\.php$#i',
    '#\.(md|log|sql|bak|env|example|map|sh|ps1|yml|yaml)$#i',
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

// Helper leve para injetar SEO, Open Graph dinâmico (por domínio e por loja) e dados da plataforma
$akiServeHtmlWithSeo = static function (string $filePath, ?string $tenantSlug = null) {
    $html = @file_get_contents($filePath);
    if ($html === false) {
        http_response_code(404);
        echo 'Página não encontrada.';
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

        // Redirecionamento limpo de *.up.railway.app para o domínio oficial quando configurado
        if ($domOficial !== '' && stripos($domOficial, 'up.railway.app') === false && stripos($host, '.up.railway.app') !== false) {
            $reqUri = $_SERVER['REQUEST_URI'] ?? '/';
            header('Location: https://' . $domOficial . $reqUri, true, 301);
            return;
        }

        if ($host === '') {
            $host = $domOficial !== '' ? $domOficial : 'localhost';
        }
        $isLocal = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/i', $host) === 1;
        $https = (!$isLocal)
            || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
            || (($_SERVER['SERVER_PORT'] ?? '') === '443');
        $baseUrl = ($https ? 'https' : 'http') . '://' . $host;
        $reqPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $fullUrl = $baseUrl . $reqPath;

        // Expande URLs relativas de og:url, og:image, twitter:image e canonical para o domínio ativo
        $html = preg_replace_callback('/(<meta[^>]+property=["\']og:url["\'][^>]+content=["\'])([^"\']*)(["\'])/i', static function ($m) use ($fullUrl) {
            return $m[1] . htmlspecialchars($fullUrl, ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;
        $html = preg_replace_callback('/(<meta[^>]+name=["\']twitter:url["\'][^>]+content=["\'])([^"\']*)(["\'])/i', static function ($m) use ($fullUrl) {
            return $m[1] . htmlspecialchars($fullUrl, ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;
        $html = preg_replace_callback('/(<link[^>]+rel=["\']canonical["\'][^>]+href=["\'])([^"\']*)(["\'])/i', static function ($m) use ($fullUrl) {
            return $m[1] . htmlspecialchars($fullUrl, ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;
        $html = preg_replace_callback('/(<meta[^>]+(?:property|name)=["\'](?:og:image|twitter:image)["\'][^>]+content=["\'])(\/[^"\']*)(["\'])/i', static function ($m) use ($baseUrl) {
            return $m[1] . htmlspecialchars($baseUrl . $m[2], ENT_QUOTES, 'UTF-8') . $m[3];
        }, $html) ?? $html;

        // SSR dinâmico de Open Graph / Twitter Cards para páginas individuais de loja (/loja/{slug}/)
        if ($tenantSlug !== null && $tenantSlug !== '') {
            $antT = Database::getTenant();
            Database::setTenant($tenantSlug);
            $cfgLoja = Database::read('config.json');
            Database::setTenant($antT);
            $reg = pedidozap_ler_registro();
            $metaLoja = is_array($reg[$tenantSlug] ?? null) ? $reg[$tenantSlug] : [];
            $cfgLoja = is_array($cfgLoja) ? $cfgLoja : [];

            $nomeLoja = trim((string) ($cfgLoja['NOME_LOJA'] ?? $cfgLoja['nomeLoja'] ?? $metaLoja['nome'] ?? ''));
            if ($nomeLoja === '') {
                $nomeLoja = ucwords(str_replace(['-', '_'], ' ', $tenantSlug)) . ' — AcheIAki';
            }
            $slogan = trim((string) ($cfgLoja['SLOGAN'] ?? $cfgLoja['slogan'] ?? $metaLoja['slogan'] ?? ''));
            $descLoja = $slogan !== ''
                ? $slogan . ' · Peça direto pelo AcheIAki, sem taxa extra.'
                : 'Peça direto na ' . $nomeLoja . ' pelo AcheIAki — preço da loja, sem taxa extra.';

            $imgLoja = trim((string) ($cfgLoja['HERO_IMG'] ?? $cfgLoja['LOGO_URL'] ?? $metaLoja['logo_url'] ?? ''));
            if ($imgLoja === '') {
                $imgLoja = $baseUrl . '/assets/images/acheiaki-hero.jpg';
            } elseif (strpos($imgLoja, 'http') !== 0) {
                $imgLoja = $baseUrl . '/' . ltrim($imgLoja, '/');
            }

            $nEsc = htmlspecialchars($nomeLoja, ENT_QUOTES, 'UTF-8');
            $dEsc = htmlspecialchars($descLoja, ENT_QUOTES, 'UTF-8');
            $iEsc = htmlspecialchars($imgLoja, ENT_QUOTES, 'UTF-8');

            $html = preg_replace('/<title>.*?<\/title>/is', '<title>' . $nEsc . ' — Peça direto</title>', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']description["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $dEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:title["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:site_name["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:description["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $dEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+property=["\']og:image["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $iEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']twitter:title["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $nEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']twitter:description["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $dEsc . '$2', $html, 1) ?? $html;
            $html = preg_replace('/(<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\'])[^"\']*(["\'])/i', '$1' . $iEsc . '$2', $html, 1) ?? $html;
        }

        $gsc = trim((string) ($saas['google_site_verification'] ?? ''));
        if ($gsc !== '' && stripos($html, 'google-site-verification') === false) {
            $meta = '<meta name="google-site-verification" content="' . htmlspecialchars($gsc, ENT_QUOTES, 'UTF-8') . '">' . "\n</head>";
            $html = preg_replace('/<\/head>/i', $meta, $html, 1) ?? $html;
        }
        $dpo = trim((string) ($saas['dpo_email'] ?? '')) ?: 'privacidade@acheiaki.com.br';
        $cnpjPlat = trim((string) ($saas['cnpj_plataforma'] ?? ''));
        $nomePlat = trim((string) ($saas['nome_plataforma'] ?? '')) ?: 'AcheIAki';
        $zapPlat = preg_replace('/\D/', '', (string) ($saas['suporte_whatsapp'] ?? ''));
        if (strpos($html, '<!--AKI_DPO_EMAIL-->') !== false) {
            $html = str_replace('<!--AKI_DPO_EMAIL-->privacidade@acheiaki.com.br<!--/AKI_DPO_EMAIL-->', htmlspecialchars($dpo, ENT_QUOTES, 'UTF-8'), $html);
        }
        if (strpos($html, '<!--AKI_IDENTIFICACAO_PLATAFORMA-->') !== false) {
            $partesId = ['<strong>Plataforma:</strong> ' . htmlspecialchars($nomePlat, ENT_QUOTES, 'UTF-8')];
            $partesId[] = '<strong>CNPJ:</strong> ' . ($cnpjPlat !== '' ? htmlspecialchars($cnpjPlat, ENT_QUOTES, 'UTF-8') : 'Cadastro empresarial informado mediante solicitação formal ao DPO');
            $partesId[] = '<strong>Encarregado (DPO / LGPD):</strong> ' . htmlspecialchars($dpo, ENT_QUOTES, 'UTF-8');
            if ($zapPlat !== '') {
                $partesId[] = '<strong>WhatsApp Suporte:</strong> ' . htmlspecialchars($zapPlat, ENT_QUOTES, 'UTF-8');
            }
            $blocoId = '<div class="aviso-box"><strong>Identificação do Controlador / Intermediador:</strong> ' . implode(' · ', $partesId) . '.</div>';
            $html = str_replace('<!--AKI_IDENTIFICACAO_PLATAFORMA-->', $blocoId, $html);
        }
    } catch (Throwable $e) {
        // segue normalmente sem bloquear o HTML
    }
    header('Content-Type: text/html; charset=utf-8');
    echo $html;
};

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
    $slugCidade = strtolower($mCidade[1]);
    $todasLojas = pz_territorio_coletar_lojas();
    $lojasCidade = [];
    $nomeCidade = ucwords(str_replace('-', ' ', $slugCidade));
    foreach ($todasLojas as $l) {
        $cid = trim((string) ($l['cidade'] ?? ''));
        if ($cid === '') continue;
        $cidSlug = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $cid) ?: $cid), '-'));
        if ($cidSlug === $slugCidade) {
            $nomeCidade = $cid;
            $lojasCidade[] = $l;
        }
    }
    $saasCidade = pedidozap_saas_config();
    $domCid = trim((string) ($saasCidade['dominio_base'] ?? '')) ?: preg_replace('/[^a-zA-Z0-9.\-:]/', '', (string) ($_SERVER['HTTP_HOST'] ?? 'acheiakionline.com'));
    $ogImgCid = 'https://' . $domCid . '/assets/images/acheiaki-hero.jpg';
    header('Content-Type: text/html; charset=utf-8');
    $cidEsc = htmlspecialchars($nomeCidade, ENT_QUOTES, 'UTF-8');
    echo "<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">";
    echo "<title>Lojas, Serviços e Comida em {$cidEsc} | AcheIAki Taxa Zero</title>";
    echo "<meta name=\"description\" content=\"Peça direto de mercados, farmácias, pet shops, lojas e restaurantes em {$cidEsc}. Sem comissão para a loja, preço de balcão pra você.\">";
    echo "<meta property=\"og:title\" content=\"AcheIAki em {$cidEsc} — Lojas e Comida direto da loja\">";
    echo "<meta property=\"og:image\" content=\"" . htmlspecialchars($ogImgCid, ENT_QUOTES, 'UTF-8') . "\">";
    echo "<link rel=\"stylesheet\" href=\"/css/acheiaki-design.css\"><link rel=\"stylesheet\" href=\"/css/marketplace.css\"></head>";
    echo "<body class=\"mkt-body\"><main class=\"mkt-main\" style=\"padding:24px 16px;\">";
    echo "<a href=\"/marketplace.html\" style=\"color:#c2410c;font-weight:700;text-decoration:none;\">← Voltar para o AcheIAki</a>";
    echo "<h1 style=\"margin:12px 0 6px;\">Lojas, Serviços e Comida em {$cidEsc}</h1>";
    echo "<p style=\"color:#4b5563;margin:0 0 20px;\">Sem comissão para a loja, preço de balcão pra você. A taxa de entrega é definida por cada loja.</p>";
    if (empty($lojasCidade)) {
        echo "<div class=\"aki-empty-state\"><h3>Ainda não temos lojas cadastradas em {$cidEsc}</h3><p>Indique uma loja do seu bairro ou cadastre a sua empresa com 30 dias grátis.</p><a class=\"mkt-btn-prim\" href=\"/cadastro.html?modo=cadastrar\">Cadastrar empresa em {$cidEsc}</a></div>";
    } else {
        echo "<div class=\"mkt-grid\">";
        foreach ($lojasCidade as $lc) {
            $n = htmlspecialchars((string) $lc['nome'], ENT_QUOTES, 'UTF-8');
            $b = htmlspecialchars((string) ($lc['bairro'] ?? ''), ENT_QUOTES, 'UTF-8');
            $u = htmlspecialchars((string) $lc['url_loja'], ENT_QUOTES, 'UTF-8');
            $st = !empty($lc['aberto']) ? 'Aberta agora' : 'Fechada';
            echo "<article class=\"mkt-card\"><div class=\"mkt-card-body\"><h3>{$n}</h3><p>{$b} · {$st}</p><a class=\"mkt-btn-go\" href=\"{$u}\">Ver catálogo e pedir</a></div></article>";
        }
        echo "</div>";
    }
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
    $paginasPublicasComprador = ['index.html', 'categoria.html', 'hamburgueres.html', 'porcoes.html', 'bebidas.html', 'combos.html', 'acai.html'];
    if (in_array(strtolower($htmlName), $paginasPublicasComprador, true)) {
        try {
            require_once __DIR__ . '/tenant_init.php';
            require_once __DIR__ . '/saas_lib.php';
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
                    . '<a class="btn" href="/marketplace.html">Explorar Marketplace AcheIAki</a></div></body></html>';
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
    http_response_code(404);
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
                echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>Indisponível — AcheIAki</title></head><body style="margin:0;font-family:Inter,system-ui,sans-serif;background:#231915;color:#faf7f2;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;"><div><h1>Estabelecimento indisponível no momento</h1><p><a href="/" style="color:#fb923c;">Voltar ao Marketplace AcheIAki</a></p></div></body></html>';
                return true;
            }
            $htmlCurto = @file_get_contents(__DIR__ . '/index.html');
            if ($htmlCurto !== false) {
                $inj = "<head>\n<base href=\"/\">\n<script>window.__PZ_TENANT_SLUG__=" . json_encode($slugCurto) . ";</script>";
                $htmlCurto = preg_replace('/<head>/i', $inj, $htmlCurto, 1) ?? $htmlCurto;
                header('Cache-Control: no-cache, no-store, must-revalidate');
                header('Content-Type: text/html; charset=utf-8');
                echo $htmlCurto;
                return true;
            }
        }
    } catch (Throwable $eCurto) {
        // segue fluxo 404
    }
}

http_response_code(404);
header('Content-Type: text/plain; charset=utf-8');
echo 'Página não encontrada.';
return true;
