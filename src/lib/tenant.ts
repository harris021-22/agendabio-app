import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { normalizeNicho } from './demoPresets';
import type { Studio, StudioCores, TenantResolution } from '../types/domain';

export function parseHexParam(val: string | null): string | undefined {
  if (!val) return undefined;
  const trimmed = val.trim();
  if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

const DEFAULT_MAIN_DOMAINS = [
  'agendabio.app.br',
  'agendanabio.app.br',
  'bio.hrwebdesign.com.br',
];

const CONFIGURED_MAIN_DOMAINS = (import.meta.env?.VITE_APP_MAIN_DOMAIN || '')
  .split(',')
  .map((d: string) => d.trim().toLowerCase())
  .filter(Boolean);

const MAIN_DOMAINS = Array.from(
  new Set([...DEFAULT_MAIN_DOMAINS, ...CONFIGURED_MAIN_DOMAINS])
);

export function isMainOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().split(':')[0];
  if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.vercel.app')) {
    return true;
  }
  return MAIN_DOMAINS.some((domain) => host === domain || host === `www.${domain}`);
}

export const RESERVED_SLUGS = new Set(['demo', 'master', 'api', '__']);

/**
 * Identifica o tenant pela ordem estrita de prioridade:
 * 1. Domínio próprio (hostname diferente do domínio principal e localhost)
 * 2. Dashboard Master (/master)
 * 3. Modo demonstração (/demo ou /demo/admin)
 * 4. Slug no domínio principal (/:slug ou /:slug/admin)
 * 5. Raiz do domínio principal (landing page)
 */
export function parseTenantLocation(
  hostname: string,
  pathname: string,
  search: string
): TenantResolution {
  const cleanHost = hostname.toLowerCase().split(':')[0];
  const segments = pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  // 1. Domínio próprio
  if (!isMainOrLocalHostname(cleanHost)) {
    const isAdmin = segments[0]?.toLowerCase() === 'admin';
    return {
      kind: 'custom_domain',
      hostname: cleanHost,
      mode: isAdmin ? 'admin' : 'public',
    };
  }

  // 2. Rota raiz do domínio principal
  if (segments.length === 0) {
    return { kind: 'landing' };
  }

  // 3. Dashboard Master (Super Admin SaaS)
  if (segments[0].toLowerCase() === 'master') {
    return { kind: 'super_admin' };
  }

  // 4. Modo demonstração (/demo, /demo/admin ou /demo/apresentacao)
  if (segments[0].toLowerCase() === 'demo') {
    const params = new URLSearchParams(search);
    const nome = params.get('nome')?.trim() || '';
    const nicho = normalizeNicho(params.get('nicho'));
    const sub = segments[1]?.toLowerCase();
    const mode =
      sub === 'apresentacao'
        ? 'present'
        : sub === 'caixa'
          ? 'caixa'
          : sub === 'admin'
            ? 'admin'
            : 'public';

    const primaria = parseHexParam(params.get('primaria'));
    const secundaria = parseHexParam(params.get('secundaria'));
    const fundo = parseHexParam(params.get('fundo'));
    const hasCustomColors = Boolean(primaria || secundaria || fundo);
    const cores: Partial<StudioCores> | undefined = hasCustomColors
      ? {
          ...(primaria ? { primaria } : {}),
          ...(secundaria ? { secundaria } : {}),
          ...(fundo ? { fundo } : {}),
        }
      : undefined;

    const subtitulo = params.get('subtitulo')?.trim() || '';
    const bio = params.get('bio')?.trim() || '';
    const ig = (params.get('ig') || '').trim().replace(/^@+/, '');
    const fotoRaw = params.get('foto')?.trim() || '';
    const foto =
      fotoRaw.startsWith('https://') || fotoRaw.startsWith('http://') || fotoRaw.startsWith('/')
        ? fotoRaw
        : '';

    return {
      kind: 'demo',
      nome,
      nicho,
      ...(cores ? { cores } : {}),
      ...(subtitulo ? { subtitulo } : {}),
      ...(bio ? { bio } : {}),
      ...(ig ? { ig } : {}),
      ...(foto ? { foto } : {}),
      mode,
    };
  }

  // 4. Slug no domínio principal (/:slug ou /:slug/admin)
  const slug = segments[0].toLowerCase();
  const isAdmin = segments[1]?.toLowerCase() === 'admin';

  return {
    kind: 'slug',
    slug,
    mode: isAdmin ? 'admin' : 'public',
  };
}

export async function fetchStudioByHostname(hostname: string): Promise<Studio | null> {
  if (!db) return null;
  const q = query(
    collection(db, 'studios'),
    where('dominioProprio', '==', hostname.toLowerCase()),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docSnap = snap.docs[0];
  return { id: docSnap.id, ...(docSnap.data() as Omit<Studio, 'id'>) };
}

export async function fetchStudioBySlug(slug: string): Promise<Studio | null> {
  if (!db) return null;
  const q = query(
    collection(db, 'studios'),
    where('slug', '==', slug.toLowerCase()),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const docSnap = snap.docs[0];
  return { id: docSnap.id, ...(docSnap.data() as Omit<Studio, 'id'>) };
}

export function buildStudioBasePath(resolution: TenantResolution): string {
  if (resolution.kind === 'custom_domain') return '';
  if (resolution.kind === 'demo') return '/demo';
  if (resolution.kind === 'slug') return `/${resolution.slug}`;
  if (resolution.kind === 'super_admin') return '/master';
  return '';
}

export function buildManifestUrl(
  resolution: TenantResolution,
  hostname: string,
  search: string
): string {
  const params = new URLSearchParams();

  if (resolution.kind === 'custom_domain') {
    params.set('host', hostname.toLowerCase().split(':')[0]);
    params.set('mode', resolution.mode);
  } else if (resolution.kind === 'slug') {
    params.set('slug', resolution.slug);
    params.set('mode', resolution.mode);
  } else if (resolution.kind === 'demo') {
    params.set('slug', 'demo');
    params.set(
      'mode',
      resolution.mode === 'present'
        ? 'public'
        : resolution.mode === 'caixa'
          ? 'admin'
          : resolution.mode
    );
    const searchParams = new URLSearchParams(search);
    if (searchParams.get('nome')) params.set('nome', searchParams.get('nome')!);
    if (searchParams.get('nicho')) params.set('nicho', searchParams.get('nicho')!);
    if (searchParams.get('primaria')) params.set('primaria', searchParams.get('primaria')!);
    if (searchParams.get('fundo')) params.set('fundo', searchParams.get('fundo')!);
  } else if (resolution.kind === 'super_admin') {
    params.set('mode', 'master');
  } else {
    params.set('mode', 'public');
  }

  return `/api/manifest?${params.toString()}`;
}
