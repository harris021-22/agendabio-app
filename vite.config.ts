import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const DEMO_PALETTES: Record<string, { nome: string; tema: string; fundo: string }> = {
  cilios: { nome: 'Studio Brenda Cristina', tema: '#7D604E', fundo: '#F8F3EF' },
  unhas: { nome: 'Studio Suelen Bezerra', tema: '#856552', fundo: '#F9F4F0' },
  barbearia: { nome: 'Barbearia Oficina 011', tema: '#1F3B2E', fundo: '#F6F5F0' },
  estetica: { nome: 'Clínica Pele & Forma', tema: '#28525C', fundo: '#F7F9FA' },
};

function devManifestPlugin(): Plugin {
  return {
    name: 'dev-dynamic-manifest',
    configureServer(server) {
      server.middlewares.use('/api/manifest', (req, res) => {
        const parsed = new URL(req.url || '/', 'http://localhost');
        const slug = (parsed.searchParams.get('slug') || '').toLowerCase().trim();
        const mode = parsed.searchParams.get('mode') === 'admin' ? 'admin' : 'public';
        const nicho = (parsed.searchParams.get('nicho') || 'cilios').toLowerCase().trim();
        const nomeCustom = (parsed.searchParams.get('nome') || '').trim();
        const rawPrimaria = (parsed.searchParams.get('primaria') || '').trim();
        const rawFundo = (parsed.searchParams.get('fundo') || '').trim();
        const hexRe = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

        const preset = DEMO_PALETTES[nicho] || DEMO_PALETTES.cilios;
        const themeColor = slug === 'demo' && hexRe.test(rawPrimaria) ? rawPrimaria : preset.tema;
        const bgColor = slug === 'demo' && hexRe.test(rawFundo) ? rawFundo : preset.fundo;
        const nome =
          slug === 'demo'
            ? nomeCustom || preset.nome
            : slug
              ? slug
                  .split('-')
                  .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
                  .join(' ')
              : 'Agenda na Bio';

        const basePath = slug ? `/${slug}` : '';
        const appName = mode === 'admin' ? `Admin - ${nome}` : nome;

        const manifest = {
          id: mode === 'admin' ? `${basePath}/admin?pwa=admin` : `${basePath || '/'}?pwa=public`,
          name: appName,
          short_name: appName.length > 16 ? `${appName.slice(0, 15)}…` : appName,
          start_url: mode === 'admin' ? `${basePath}/admin` : basePath || '/',
          scope: mode === 'admin' ? `${basePath}/admin` : basePath || '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: bgColor,
          theme_color: themeColor,
          lang: 'pt-BR',
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          ],
        };

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.end(JSON.stringify(manifest));
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devManifestPlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
