import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Serve & bundle pdfjs-dist runtime assets (wasm decoders for JPEG2000/JBIG2, standard fonts, cmaps, iccs)
      {
        name: 'pdfjs-runtime-assets',
        configureServer(server) {
          const pdfjsRoot = path.resolve(__dirname, 'node_modules/pdfjs-dist');
          const allowedRoots = new Set(['cmaps', 'standard_fonts', 'wasm', 'iccs']);
          server.middlewares.use('/pdfjs', (req, res, next) => {
            const rawUrl = (req.url || '/').split('?')[0];
            const cleanRel = rawUrl.replace(/^\/+/, '');
            const topDir = cleanRel.split('/')[0];
            if (!allowedRoots.has(topDir) || cleanRel.includes('..')) {
              return next();
            }
            const filePath = path.resolve(pdfjsRoot, cleanRel);
            if (!filePath.startsWith(pdfjsRoot) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
              return next();
            }
            if (filePath.endsWith('.wasm')) {
              res.setHeader('Content-Type', 'application/wasm');
            } else if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) {
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            } else {
              res.setHeader('Content-Type', 'application/octet-stream');
            }
            res.setHeader('Cache-Control', 'public, max-age=86400');
            fs.createReadStream(filePath).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const pdfjsRoot = path.resolve(__dirname, 'node_modules/pdfjs-dist');
          const distPdfjs = path.resolve(__dirname, 'dist/pdfjs');
          for (const sub of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
            const srcDir = path.resolve(pdfjsRoot, sub);
            if (fs.existsSync(srcDir)) {
              fs.cpSync(srcDir, path.resolve(distPdfjs, sub), {recursive: true, force: true});
            }
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Copy root sw.js and manifest.json into dist/ so GitHub Pages serves the exact
      // version-bumped root files relative to index.html.
      {
        name: 'copy-pwa-root-files',
        configureServer(server) {
          server.middlewares.use('/manifest.json', (_req, res, next) => {
            const manifestPath = path.resolve(__dirname, 'manifest.json');
            if (!fs.existsSync(manifestPath)) return next();
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            fs.createReadStream(manifestPath).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;
          for (const file of ['sw.js', 'manifest.json']) {
            const srcFile = path.resolve(__dirname, file);
            if (fs.existsSync(srcFile)) {
              fs.copyFileSync(srcFile, path.resolve(distDir, file));
            }
          }
          const distHtmlPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(distHtmlPath)) {
            const html = fs.readFileSync(distHtmlPath, 'utf8');
            const patched = html.replace(
              /href="\.\/assets\/manifest-[^"]+\.json"/,
              'href="./manifest.json"'
            );
            if (patched !== html) {
              fs.writeFileSync(distHtmlPath, patched, 'utf8');
            }
          }
          const assetsDir = path.resolve(distDir, 'assets');
          if (fs.existsSync(assetsDir)) {
            for (const entry of fs.readdirSync(assetsDir)) {
              if (/^manifest-[^.]+\.json$/.test(entry)) {
                fs.rmSync(path.resolve(assetsDir, entry), {force: true});
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
