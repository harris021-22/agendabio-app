import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { buildManifestUrl } from '../lib/tenant';
import type { AppMode, Studio, TenantResolution } from '../types/domain';

export function useDynamicPwaMeta(
  resolution: TenantResolution,
  studio: Studio | null,
  mode: AppMode
): void {
  const location = useLocation();

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const manifestHref = buildManifestUrl(resolution, hostname, location.search);

    const manifestLink = document.getElementById('dynamic-manifest') as HTMLLinkElement | null;
    if (manifestLink) {
      manifestLink.href = manifestHref;
    }

    const themeColor = studio?.cores?.primaria || '#18181b';
    const themeMeta = document.getElementById('dynamic-theme-color') as HTMLMetaElement | null;
    if (themeMeta) {
      themeMeta.content = themeColor;
    }

    const appTitle = studio
      ? mode === 'admin'
        ? `Admin - ${studio.nome}`
        : studio.nome
      : 'Agenda na Bio';

    document.title = appTitle;

    const appleTitle = document.getElementById('dynamic-apple-title') as HTMLMetaElement | null;
    if (appleTitle) {
      appleTitle.content = appTitle;
    }
  }, [resolution, studio, mode, location.search]);
}
