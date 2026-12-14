// Testes da validação do FA_DEV_URL (electron/devUrl.ts) — auditoria 14/12.
// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { isDevFrameUrl, validatedDevUrl } from '../../../electron/devUrl';

describe('validatedDevUrl', () => {
  it('aceita loopback literal em dev não-empacotado', () => {
    expect(validatedDevUrl('http://127.0.0.1:5173/', false)).toBe('http://127.0.0.1:5173/');
  });

  it('ignora a variável em build empacotado', () => {
    expect(validatedDevUrl('http://127.0.0.1:5173/', true)).toBeNull();
  });

  it('recusa host externo, https, localhost por nome e credencial embutida', () => {
    expect(validatedDevUrl('http://exemplo.com/', false)).toBeNull();
    expect(validatedDevUrl('https://127.0.0.1:5173/', false)).toBeNull();
    expect(validatedDevUrl('http://localhost:5173/', false)).toBeNull();
    expect(validatedDevUrl('http://usuario' + ':senha@127.0.0.1:5173/', false)).toBeNull();
    expect(validatedDevUrl('nao-e-url', false)).toBeNull();
    expect(validatedDevUrl(undefined, false)).toBeNull();
  });

  it('frame dev só com origem exata (sem truque de prefixo)', () => {
    const dev = validatedDevUrl('http://127.0.0.1:5173/', false);
    expect(isDevFrameUrl('http://127.0.0.1:5173/pagina', dev)).toBe(true);
    expect(isDevFrameUrl('http://127.0.0.1:9999/pagina', dev)).toBe(false);
    expect(isDevFrameUrl('http://127.0.0.1.evil.com/', dev)).toBe(false);
    expect(isDevFrameUrl('http://127.0.0.1:5173/', null)).toBe(false);
  });
});
