import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const publicShell = [
  '/favicon.ico', '/manifest.webmanifest', '/icons/apple-touch-icon.png', '/icons/icon-192.png',
  '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/images/pexels-ben-tran-1629957976-34101592.jpg',
];

function offlineShell(): Plugin {
  return {
    name: 'hagiangwiki-offline-shell',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const assets = Object.values(bundle).sort((a, b) => a.fileName.localeCompare(b.fileName));
        const hash = createHash('sha256');
        for (const asset of assets) hash.update(asset.fileName).update(asset.type === 'chunk' ? asset.code : asset.source);
        for (const path of [...publicShell, '/sw.js']) hash.update(path).update(readFileSync(new URL(`./public${path}`, import.meta.url)));
        const paths = [...new Set(['/index.html', ...assets.map((asset) => `/${asset.fileName}`), ...publicShell])];
        this.emitFile({
          type: 'asset', fileName: 'sw-assets.js',
          source: `self.APP_SHELL_VERSION = "${hash.digest('hex').slice(0, 16)}";\nself.APP_SHELL_ASSETS = ${JSON.stringify(paths)};\n`,
        });
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineShell()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
