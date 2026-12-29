/** Regressão AUD-04 2026-12-29: CLS 0,1761 em 430x900 sob rede lenta.
 * A marca do topo nascia com 176px na fonte de reserva e alargava
 * para 196,53px quando a Fraunces chegava; o selo de privacidade
 * quebrava de linha, o topo crescia de 60 para 99,25px e o conteúdo
 * descia 39px (deslocamento de 0,1719). A largura final da marca
 * fica reservada por token desde o primeiro desenho, sem mudar o
 * visual final. */
import { describe, expect, it } from 'vitest';
import { lerCssCascata } from './ler-css';
const css = lerCssCascata();

describe('AUD-04 2026-12-29: reserva de largura da marca no topo (CLS)', () => {
  it('token com a largura final medida da marca', () => {
    expect(css).toContain('--largura-marca-topo: 196.53px');
  });
  it('marca do topo reserva a largura pelo token', () => {
    const bloco = css.match(/\.topbar \.brand \{[^}]*\}/)?.[0] ?? '';
    expect(bloco).toContain('min-width: var(--largura-marca-topo)');
  });
});
