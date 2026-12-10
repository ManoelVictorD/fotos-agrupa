import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Fotos Agrupa — build web (demo navegável, publicada no GitHub Pages) e
// renderer do app Electron (o main carrega o mesmo `dist/`).
// base relativa: o demo roda em /fotos-agrupa/ no Pages e em file/custom
// protocol no Electron, sem depender de origem absoluta.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    // O bundle inclui face-api.js + TensorFlow.js (~1,6 MB): é o motor de
    // detecção local, carregado uma vez, sem CDN. O aviso de chunk grande
    // do Rollup não se aplica aqui.
    chunkSizeWarningLimit: 2000,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
    host: '127.0.0.1',
  },
});
