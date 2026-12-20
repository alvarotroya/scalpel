// Builds the demo for GitHub Pages: the demo page plus the extension's real
// popup and options pages, each with a fake `chrome` installed first.

import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = resolve(import.meta.dirname, '..');

/** Puts the stub's script tag before the page's own module script. */
function installStub(): Plugin {
  return {
    name: 'scalpel-demo-stub',
    transformIndexHtml: {
      // Before Vite bundles the page, so the stub becomes the entry's first import.
      order: 'pre',
      handler(html, ctx) {
        if (!ctx.filename.includes('/entrypoints/')) return html;
        return html
          .replace(/\s*<meta name="manifest\.[^>]*>/g, '')
          .replace(
            '<script type="module"',
            '<script type="module" src="/demo/stub.ts"></script>\n  <script type="module"',
          );
      },
    },
  };
}

export default defineConfig({
  root,
  base: './',
  publicDir: false,
  plugins: [installStub()],
  build: {
    outDir: resolve(root, '.output/demo'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(root, 'demo/index.html'),
        popup: resolve(root, 'entrypoints/popup/index.html'),
        options: resolve(root, 'entrypoints/options/index.html'),
      },
    },
  },
});
