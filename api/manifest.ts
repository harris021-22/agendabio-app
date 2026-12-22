import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  DEMO_META_PALETTES,
  queryStudioMetaFromFirestore,
  type StudioMetaInfo,
} from './_studioLookup.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const rawHost = String(req.query.host || '').toLowerCase().trim();
  const rawSlug = String(req.query.slug || '').toLowerCase().trim();
  const rawMode = String(req.query.mode || 'public').toLowerCase().trim();
  const isMaster = rawMode === 'master' || rawSlug === 'master';
  const mode = rawMode === 'admin' ? 'admin' : 'public';

  if (isMaster) {
    const manifest = {
      id: '/master?pwa=master',
      name: 'Agenda na Bio · Master',
      short_name: 'Master Bio',
      description: 'Painel Master SaaS — Controle de clientes, assinaturas e pagamentos.',
      start_url: '/master',
      scope: '/master',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#FAF8F6',
      theme_color: '#18181b',
      lang: 'pt-BR',
      icons: [
        {
          src: '/icons/admin-icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable',
        },
        {
          src: '/icons/admin-icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ],
    };

    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    return res.status(200).send(JSON.stringify(manifest));
  }
  const demoNome = String(req.query.nome || '').trim();
  const demoNicho = String(req.query.nicho || 'cilios').toLowerCase().trim();
  const rawPrimaria = String(req.query.primaria || '').trim();
  const rawFundo = String(req.query.fundo || '').trim();
  const hexRe = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  let info: StudioMetaInfo = {
    nome: 'Agenda na Bio',
    tema: '#18181b',
    fundo: '#fafafa',
  };

  if (rawSlug === 'demo') {
    const preset = DEMO_META_PALETTES[demoNicho] || DEMO_META_PALETTES.cilios;
    info = {
      nome: demoNome || preset.nome,
      tema: hexRe.test(rawPrimaria) ? rawPrimaria : preset.tema,
      fundo: hexRe.test(rawFundo) ? rawFundo : preset.fundo,
    };
  } else if (rawHost) {
    const found = await queryStudioMetaFromFirestore('dominioProprio', rawHost);
    if (found) info = found;
  } else if (rawSlug) {
    const found = await queryStudioMetaFromFirestore('slug', rawSlug);
    if (found) {
      info = found;
    } else {
      info.nome = rawSlug
        .split('-')
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ');
    }
  }

  const isCustomDomain = Boolean(rawHost);
  const basePath = isCustomDomain ? '' : rawSlug ? `/${rawSlug}` : '';
  const demoQueryParams =
    rawSlug === 'demo'
      ? new URLSearchParams({
          nicho: demoNicho,
          ...(demoNome ? { nome: demoNome } : {}),
        })
      : new URLSearchParams();

  // App instalado da cliente abre direto em Agendamentos (Início / Agendar / Meus horários)
  const publicParams = new URLSearchParams(demoQueryParams);
  publicParams.set('aba', 'agendar');

  const adminQuerySuffix = demoQueryParams.toString() ? `?${demoQueryParams.toString()}` : '';
  const startUrl =
    mode === 'admin'
      ? `${basePath}/admin/${adminQuerySuffix}`
      : `${basePath || '/'}?${publicParams.toString()}`;

  const scope = mode === 'admin' ? `${basePath}/admin/` : `${basePath || '/'}`;
  const manifestId =
    mode === 'admin' ? `${basePath}/admin/?pwa=admin` : `${basePath || '/'}?pwa=public`;

  const appName = mode === 'admin' ? `Admin - ${info.nome}` : info.nome;
  const shortName = appName.length > 16 ? `${appName.slice(0, 15)}…` : appName;

  const hasCustomLogo = Boolean(
    info.logoUrl && (info.logoUrl.startsWith('/') || info.logoUrl.startsWith('https://'))
  );

  let icon192 = '/icons/icon-192.png';
  let icon512 = '/icons/icon-512.png';

  if (mode === 'admin') {
    if (hasCustomLogo && info.logoUrl && info.logoUrl.endsWith('/logo.png')) {
      icon192 = info.logoUrl.replace(/\/logo\.png$/, '/admin-icon-192.png');
      icon512 = info.logoUrl.replace(/\/logo\.png$/, '/admin-logo.png');
    } else {
      icon192 = '/icons/admin-icon-192.png';
      icon512 = '/icons/admin-icon-512.png';
    }
  } else if (hasCustomLogo && info.logoUrl) {
    icon192 = info.logoUrl.endsWith('/logo.png')
      ? info.logoUrl.replace(/\/logo\.png$/, '/icon-192.png')
      : info.logoUrl;
    icon512 = info.logoUrl;
  }

  const icons = [
    {
      src: icon192,
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any maskable',
    },
    {
      src: icon512,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable',
    },
  ];

  const manifest = {
    id: manifestId,
    name: appName,
    short_name: shortName,
    description:
      mode === 'admin'
        ? `Painel administrativo de ${info.nome}`
        : `Agendamento online em ${info.nome}`,
    start_url: startUrl,
    scope,
    display: 'standalone',
    orientation: 'portrait',
    background_color: info.fundo,
    theme_color: info.tema,
    lang: 'pt-BR',
    icons,
  };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  return res.status(200).send(JSON.stringify(manifest));
}
