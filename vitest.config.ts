import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    // Coverage (elevação onda 9) instrumenta o código e desacelera a suíte;
    // o padrão de 5 s estourava sob carga (mesmo padrão de fechamento/exclusão).
    testTimeout: 30_000,
    hookTimeout: 30_000,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      thresholds: { statements: 58, branches: 56, functions: 59, lines: 60 },
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/lib/**', 'src/components/**'],
    },
  },
});
