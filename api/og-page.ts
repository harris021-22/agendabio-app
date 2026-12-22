import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  DEMO_META_PALETTES,
  queryStudioMetaFromFirestore,
  resolveAbsoluteUrl,
  type StudioMetaInfo,
} from './_studioLookup.js';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRequestOrigin(req: VercelRequest): string {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'agendabio.app.br')
    .split(',')[0]
    .trim();
  const proto = String(req.headers['x-forwarded-proto'] || 'https')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const origin = getRequestOrigin(req);
  const rawSlug = String(req.query.slug || '').toLowerCase().trim();
  const rawMode = String(req.query.mode || 'public').toLowerCase().trim();
  const isMaster = rawMode === 'master' || rawSlug === 'master';
  const mode = rawMode === 'admin' ? 'admin' : 'public';
  const demoNome = String(req.query.nome || '').trim();
  const demoNicho = String(req.query.nicho || 'cilios').toLowerCase().trim();

  // Busca o HTML base do build estático da Vercel
  const htmlResp = await fetch(`${origin}/index.html`);
  if (!htmlResp.ok) {
    return res.status(502).send('Erro ao carregar página base.');
  }
  let html = await htmlResp.text();

  if (isMaster) {
    html = html
      .replace(/<title>.*?<\/title>/i, '<title>Agenda na Bio · Master</title>')
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        '<meta name="description" content="Painel Master SaaS — Controle de clientes, assinaturas e pagamentos." />'
      )
      .replace(
        /<meta\s+name="theme-color"\s+id="dynamic-theme-color"\s+content="[^"]*"\s*\/?>/i,
        '<meta name="theme-color" id="dynamic-theme-color" content="#18181b" />'
      )
      .replace(
        /<meta\s+name="apple-mobile-web-app-title"\s+id="dynamic-apple-title"\s+content="[^"]*"\s*\/?>/i,
        '<meta name="apple-mobile-web-app-title" id="dynamic-apple-title" content="Master Bio" />'
      )
      .replace(
        /<link\s+id="dynamic-favicon"\s+rel="icon"\s+type="image\/png"\s+href="[^"]*"\s*\/?>/i,
        '<link id="dynamic-favicon" rel="icon" type="image/png" href="/icons/admin-icon-192.png" />'
      )
      .replace(
        /<link\s+id="dynamic-apple-icon"\s+rel="apple-touch-icon"\s+href="[^"]*"\s*\/?>/i,
        '<link id="dynamic-apple-icon" rel="apple-touch-icon" href="/icons/admin-icon-512.png" />'
      )
      .replace(
        /<link\s+rel="manifest"\s+id="dynamic-manifest"\s+href="[^"]*"\s*\/?>/i,
        '<link rel="manifest" id="dynamic-manifest" href="/api/manifest?mode=master" />'
      )
      .replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).send(html);
  }

  let info: StudioMetaInfo | null = null;

  if (rawSlug === 'demo') {
    const preset = DEMO_META_PALETTES[demoNicho] || DEMO_META_PALETTES.cilios;
    info = {
      nome: demoNome || preset.nome,
      descricao: preset.descricao,
      tema: preset.tema,
      fundo: preset.fundo,
      logoUrl: preset.fotoCapaUrl,
    };
  } else if (rawSlug) {
    info = await queryStudioMetaFromFirestore('slug', rawSlug);
  }

  if (info) {
    const pageTitle = mode === 'admin' ? `Admin - ${info.nome}` : info.nome;
    const description =
      mode === 'admin'
        ? `Painel administrativo de ${info.nome}.`
        : info.descricao || `Agende seu horário online em ${info.nome}.`;
    const rawIconPath =
      mode === 'admin'
        ? info.logoUrl?.endsWith('/logo.png')
          ? info.logoUrl.replace(/\/logo\.png$/, '/admin-logo.png')
          : '/icons/admin-icon-512.png'
        : info.logoUrl || info.fotoCapaUrl;
    const imageUrl = resolveAbsoluteUrl(origin, rawIconPath);
    const pageUrl =
      mode === 'admin' ? `${origin}/${rawSlug}/admin` : `${origin}/${rawSlug}`;
    const manifestUrl =
      rawSlug === 'demo'
        ? `/api/manifest?slug=demo&nicho=${encodeURIComponent(demoNicho)}&mode=${mode}`
        : `/api/manifest?slug=${encodeURIComponent(rawSlug)}&mode=${mode}`;

    const escTitle = escapeHtml(pageTitle);
    const escDesc = escapeHtml(description);
    const escImage = escapeHtml(imageUrl);
    const escUrl = escapeHtml(pageUrl);
    const escTheme = escapeHtml(info.tema);
    const escManifest = escapeHtml(manifestUrl);

    html = html
      .replace(/<title>.*?<\/title>/i, `<title>${escTitle}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${escDesc}" />`
      )
      .replace(
        /<meta\s+name="theme-color"\s+id="dynamic-theme-color"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="theme-color" id="dynamic-theme-color" content="${escTheme}" />`
      )
      .replace(
        /<meta\s+name="apple-mobile-web-app-title"\s+id="dynamic-apple-title"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="apple-mobile-web-app-title" id="dynamic-apple-title" content="${escTitle}" />`
      )
      .replace(
        /<link\s+id="dynamic-favicon"\s+rel="icon"\s+type="image\/png"\s+href="[^"]*"\s*\/?>/i,
        `<link id="dynamic-favicon" rel="icon" type="image/png" href="${escImage}" />`
      )
      .replace(
        /<link\s+id="dynamic-apple-icon"\s+rel="apple-touch-icon"\s+href="[^"]*"\s*\/?>/i,
        `<link id="dynamic-apple-icon" rel="apple-touch-icon" href="${escImage}" />`
      )
      .replace(
        /<link\s+rel="manifest"\s+id="dynamic-manifest"\s+href="[^"]*"\s*\/?>/i,
        `<link rel="manifest" id="dynamic-manifest" href="${escManifest}" />`
      );

    const ogTags = [
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="${escTitle}" />`,
      `<meta property="og:title" content="${escTitle}" />`,
      `<meta property="og:description" content="${escDesc}" />`,
      `<meta property="og:url" content="${escUrl}" />`,
      `<meta property="og:image" content="${escImage}" />`,
      `<meta property="og:image:secure_url" content="${escImage}" />`,
      `<meta property="og:image:alt" content="${escTitle}" />`,
      `<meta name="twitter:card" content="summary" />`,
      `<meta name="twitter:title" content="${escTitle}" />`,
      `<meta name="twitter:description" content="${escDesc}" />`,
      `<meta name="twitter:image" content="${escImage}" />`,
    ].join('\n    ');

    html = html.replace('</head>', `    ${ogTags}\n  </head>`);
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  return res.status(200).send(html);
}
