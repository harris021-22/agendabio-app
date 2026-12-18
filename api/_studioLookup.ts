import { createSign } from 'node:crypto';

export interface StudioMetaInfo {
  nome: string;
  descricao?: string;
  tema: string;
  fundo: string;
  logoUrl?: string;
  fotoCapaUrl?: string;
}

export const DEMO_META_PALETTES: Record<
  string,
  { nome: string; tema: string; fundo: string; fotoCapaUrl: string; descricao: string }
> = {
  cilios: {
    nome: 'Studio Brenda Cristina',
    tema: '#7D604E',
    fundo: '#F8F3EF',
    fotoCapaUrl: '/demo/hero-cilios.jpg',
    descricao: 'Agendamento online de cílios e sobrancelhas em tempo real.',
  },
  unhas: {
    nome: 'Studio Suelen Bezerra',
    tema: '#856552',
    fundo: '#F9F4F0',
    fotoCapaUrl: '/demo/hero-unhas.jpg',
    descricao: 'Agendamento online de nail design e cuidados com as unhas.',
  },
  barbearia: {
    nome: 'Barbearia Oficina 011',
    tema: '#1F3B2E',
    fundo: '#F6F5F0',
    fotoCapaUrl: '/demo/hero-barbearia.jpg',
    descricao: 'Agendamento online de cortes, barba e visagismo.',
  },
  estetica: {
    nome: 'Clínica Pele & Forma',
    tema: '#28525C',
    fundo: '#F7F9FA',
    fotoCapaUrl: '/demo/hero-estetica.jpg',
    descricao: 'Agendamento online de protocolos estéticos e cuidados faciais.',
  },
};

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

async function getServiceAccountAccessToken(): Promise<string | null> {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  if (cachedAccessToken && Date.now() < cachedAccessToken.expiresAt - 60_000) {
    return cachedAccessToken.token;
  }

  try {
    const sa = JSON.parse(raw) as {
      client_email: string;
      private_key: string;
      token_uri?: string;
    };
    if (!sa.client_email || !sa.private_key) return null;

    const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
    const nowSec = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/datastore',
        aud: tokenUri,
        iat: nowSec,
        exp: nowSec + 3600,
      })
    ).toString('base64url');

    const signingInput = `${header}.${claim}`;
    const signer = createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = signer.sign(sa.private_key, 'base64url');
    const assertion = `${signingInput}.${signature}`;

    const resp = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
    });
    if (!resp.ok) return null;

    const data = (await resp.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    cachedAccessToken = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return data.access_token;
  } catch {
    return null;
  }
}

export async function queryStudioMetaFromFirestore(
  field: 'dominioProprio' | 'slug',
  value: string
): Promise<StudioMetaInfo | null> {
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
    const accessToken = await getServiceAccountAccessToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    const resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{
      document?: {
        fields?: {
          nome?: { stringValue?: string };
          bio?: { stringValue?: string };
          logoUrl?: { stringValue?: string };
          fotoCapaUrl?: { stringValue?: string };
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
      descricao: fields.bio?.stringValue || undefined,
      tema: fields.cores?.mapValue?.fields?.primaria?.stringValue || '#18181b',
      fundo: fields.cores?.mapValue?.fields?.fundo?.stringValue || '#fafafa',
      logoUrl: fields.logoUrl?.stringValue || undefined,
      fotoCapaUrl: fields.fotoCapaUrl?.stringValue || undefined,
    };
  } catch {
    return null;
  }
}

export function resolveAbsoluteUrl(origin: string, rawPath?: string): string {
  if (!rawPath) return `${origin}/icons/icon-512.png`;
  if (rawPath.startsWith('https://') || rawPath.startsWith('http://')) {
    return rawPath;
  }
  const normalized = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return `${origin}${normalized}`;
}
