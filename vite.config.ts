import tailwindcss from '@tailwindcss/vite';
import solid from '@solidjs/vite-plugin';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

export const ALIASES = {
  '@/lib': fileURLToPath(new URL('./src/lib', import.meta.url)),
  '@/components': fileURLToPath(new URL('./src/components', import.meta.url)),
  '@': fileURLToPath(new URL('./src', import.meta.url)),
} as const;

export default defineConfig(() => {
  return {
    base: '/Hui-hui/',
    plugins: [
      solid(),
      tailwindcss(),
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
      alias: Object.entries(ALIASES).map(([find, replacement]) => ({
        find,
        replacement,
      })),
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      target: 'es2022',
      sourcemap: true,
      outDir: 'dist',
    },
  };
});
