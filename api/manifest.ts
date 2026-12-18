import type { VercelRequest, VercelResponse } from '@vercel/node';

interface StudioManifestInfo {
  nome: string;
  tema: string;
  fundo: string;
  logoUrl?: string;
}

const DEMO_PALETTES: Record<string, { nome: string; tema: string; fundo: string }> = {
  cilios: { nome: 'Studio Brenda Cristina', tema: '#7D604E', fundo: '#F8F3EF' },
  unhas: { nome: 'Studio Suelen Bezerra', tema: '#856552', fundo: '#F9F4F0' },
  barbearia: { nome: 'Barbearia Oficina 011', tema: '#1F3B2E', fundo: '#F6F5F0' },
  estetica: { nome: 'Clínica Pele & Forma', tema: '#28525C', fundo: '#F7F9FA' },
};

async function queryStudioFromFirestore(
  field: 'dominioProprio' | 'slug',
  value: string
): Promise<StudioManifestInfo | null> {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId || !value) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents:runQuery`;
  const body = {
    structuredQuery: {
      from: [{ collectionId: 'studios' }],
      where: {
        fieldFilter: {
          field: { fieldPath: field },
          op: 'EQUAL',
          value: { stringValue: value },
        },
      },
      limit: 1,
    },
  };

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{
      document?: {
        fields?: {
          nome?: { stringValue?: string };
          logoUrl?: { stringValue?: string };
          cores?: {
            mapValue?: {
              fields?: {
                primaria?: { stringValue?: string };
                fundo?: { stringValue?: string };
              };
            };
          };
        };
      };
    }>;

    const fields = rows?.[0]?.document?.fields;
    if (!fields?.nome?.stringValue) return null;

    return {
      nome: fields.nome.stringValue,
      tema: fields.cores?.mapValue?.fields?.primaria?.stringValue || '#18181b',
      fundo: fields.cores?.mapValue?.fields?.fundo?.stringValue || '#fafafa',
      logoUrl: fields.logoUrl?.stringValue || undefined,
    };
  } catch {
    return null;
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const rawHost = String(req.query.host || '').toLowerCase().trim();
  const rawSlug = String(req.query.slug || '').toLowerCase().trim();
  const mode = String(req.query.mode || 'public').toLowerCase() === 'admin' ? 'admin' : 'public';
  const demoNome = String(req.query.nome || '').trim();
  const demoNicho = String(req.query.nicho || 'cilios').toLowerCase().trim();
  const rawPrimaria = String(req.query.primaria || '').trim();
  const rawFundo = String(req.query.fundo || '').trim();
  const hexRe = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  let info: StudioManifestInfo = {
    nome: 'Agenda na Bio',
    tema: '#18181b',
    fundo: '#fafafa',
  };

  if (rawSlug === 'demo') {
    const preset = DEMO_PALETTES[demoNicho] || DEMO_PALETTES.cilios;
    info = {
      nome: demoNome || preset.nome,
      tema: hexRe.test(rawPrimaria) ? rawPrimaria : preset.tema,
      fundo: hexRe.test(rawFundo) ? rawFundo : preset.fundo,
    };
  } else if (rawHost) {
    const found = await queryStudioFromFirestore('dominioProprio', rawHost);
    if (found) info = found;
  } else if (rawSlug) {
    const found = await queryStudioFromFirestore('slug', rawSlug);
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
  const querySuffix =
    rawSlug === 'demo'
      ? `?${new URLSearchParams({
          nicho: demoNicho,
          ...(demoNome ? { nome: demoNome } : {}),
        }).toString()}`
      : '';

  const startUrl =
    mode === 'admin'
      ? `${basePath}/admin${querySuffix}`
      : `${basePath || '/'}${querySuffix}`;

  const scope = mode === 'admin' ? `${basePath}/admin` : `${basePath || '/'}`;
  const manifestId =
    mode === 'admin' ? `${basePath}/admin?pwa=admin` : `${basePath || '/'}?pwa=public`;

  const appName = mode === 'admin' ? `Admin - ${info.nome}` : info.nome;
  const shortName = appName.length > 16 ? `${appName.slice(0, 15)}…` : appName;

  const hasCustomLogo = Boolean(
    info.logoUrl && (info.logoUrl.startsWith('/') || info.logoUrl.startsWith('https://'))
  );

  const icons = hasCustomLogo && info.logoUrl
    ? [
        {
          src: info.logoUrl.endsWith('/logo.png')
            ? info.logoUrl.replace(/\/logo\.png$/, '/icon-192.png')
            : info.logoUrl,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable',
        },
        {
          src: info.logoUrl,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ]
    : [
        {
          src: '/icons/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable',
        },
        {
          src: '/icons/icon-512.png',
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
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  return res.status(200).json(manifest);
}
