const PROXY_AUTH_HOSTNAMES = new Set([
  'agendabio.app.br',
  'www.agendabio.app.br',
  'bio.hrwebdesign.com.br',
]);

/**
 * Usa o próprio domínio customizado como authDomain quando o host está
 * configurado com rewrite `/__/auth/*` + OAuth redirect URI no Google Cloud.
 * Em localhost ou previews `.vercel.app`, mantém o authDomain padrão do Firebase.
 */
export function resolveFirebaseAuthDomain(
  hostname: string | undefined,
  fallbackAuthDomain: string
): string {
  const normalized = (hostname || '').toLowerCase().split(':')[0];
  if (normalized && PROXY_AUTH_HOSTNAMES.has(normalized)) {
    return normalized;
  }
  return fallbackAuthDomain;
}
