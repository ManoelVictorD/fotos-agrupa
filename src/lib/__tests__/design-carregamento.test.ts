/** Regressão design 16/12/2026: preso em "Carregando o Fotos Agrupa…"
 * sem progresso/erro; selo cortado e hero gigante no mobile.
 * UI abre antes dos modelos (segundo plano) e há @media mobile. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const app = readFileSync('src/App.tsx', 'utf8');
import { lerCssCascata } from './ler-css';
const css = lerCssCascata();

describe('design: carregamento e mobile', () => {
  it('modelos carregam em segundo plano, sem travar a tela', () => {
    expect(app).toContain('carregam em segundo');
    expect(app.indexOf('setLoading(false)')).toBeLessThan(app.indexOf('await loadFaceModels'));
  });
  it('progresso visível e media query mobile', () => {
    expect(css).toContain('.progress-indeterminate');
    expect(css).toContain('@media (max-width: 720px)');
  });
});
