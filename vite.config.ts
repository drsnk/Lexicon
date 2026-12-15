import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.GITHUB_ACTIONS ? './' : '/',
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
