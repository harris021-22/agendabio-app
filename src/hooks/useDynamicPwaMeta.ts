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
    if (manifestLink && manifestLink.getAttribute('href') !== manifestHref) {
      manifestLink.setAttribute('href', manifestHref);
    }

    const themeColor = studio?.cores?.primaria || '#18181b';
    const themeMeta = document.getElementById('dynamic-theme-color') as HTMLMetaElement | null;
    if (themeMeta && themeMeta.content !== themeColor) {
      themeMeta.content = themeColor;
    }

    const appTitle = studio
      ? mode === 'admin'
        ? `Admin - ${studio.nome}`
        : studio.nome
      : 'Agenda na Bio';

    if (document.title !== appTitle) {
      document.title = appTitle;
    }

    const appleTitle = document.getElementById('dynamic-apple-title') as HTMLMetaElement | null;
    if (appleTitle && appleTitle.content !== appTitle) {
      appleTitle.content = appTitle;
    }

    const baseIcon = studio?.logoUrl?.trim() || '/icons/icon-192.png';
    const iconHref =
      mode === 'admin'
        ? baseIcon.endsWith('/logo.png')
          ? baseIcon.replace(/\/logo\.png$/, '/admin-logo.png')
          : '/icons/admin-icon-512.png'
        : baseIcon;
    const favicon = document.getElementById('dynamic-favicon') as HTMLLinkElement | null;
    if (favicon && favicon.getAttribute('href') !== iconHref) {
      favicon.setAttribute('href', iconHref);
    }
    const appleIcon = document.getElementById('dynamic-apple-icon') as HTMLLinkElement | null;
    if (appleIcon && appleIcon.getAttribute('href') !== iconHref) {
      appleIcon.setAttribute('href', iconHref);
    }
  }, [resolution, studio, mode, location.search]);
}
