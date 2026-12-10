// fuzz-validate.ts — fuzzing da validação de entrada (A46, baseline v2.9).
//
// Entrada NÃO CONFIÁVEL: nome digitado, caminho de arquivo, limiar da
// interface e estado de biblioteca lido do cofre. A propriedade prova que
// as funções puras de `src/lib/validate.ts` nunca lançam exceção e que os
// resultados respeitam o contrato documentado em cada função (nome válido
// dentro das regras, nome sanitizado sem caractere proibido e com no máximo
// 60 caracteres, limiar válido só dentro de 0,3–0,8, estado de biblioteca
// válido só com a estrutura mínima).
// Erros de validação documentados: entrada fora do formato devolve false
// (ou 'sem-nome' na sanitização) — nunca exceção.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  baseName,
  isAllowedImageFile,
  isValidLibraryState,
  isValidPersonName,
  isValidThreshold,
  sanitizeExportName,
} from '../src/lib/validate';

const RUNS = Number(
  (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process?.env?.['FUZZ_RUNS'] ?? 1000,
);

// Sem regex de caracteres de controle (o ESLint `no-control-regex` barra
// `[\u0000-\u001f]` mesmo quando intencional): a checagem é por code point.
const hasControlChar = (s: string): boolean =>
  [...s].some((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return (code >= 0x00 && code <= 0x1f) || code === 0x7f;
  });

describe('fuzzing da validação de entrada (A46)', () => {
  it('validadores de string nunca lançam e respeitam o contrato', () => {
    fc.assert(
      fc.property(fc.string(), (value) => {
        const validName = isValidPersonName(value);
        expect(typeof validName).toBe('boolean');
        if (validName) {
          const trimmed = value.trim();
          expect(trimmed.length).toBeGreaterThanOrEqual(1);
          expect(trimmed.length).toBeLessThanOrEqual(60);
          expect(trimmed).not.toMatch(/[/\\]/);
          expect(hasControlChar(trimmed)).toBe(false);
          expect(trimmed).not.toBe('.');
          expect(trimmed).not.toBe('..');
        }
        const sanitized = sanitizeExportName(value);
        expect(sanitized.length).toBeGreaterThanOrEqual(1);
        expect(sanitized.length).toBeLessThanOrEqual(60);
        expect(sanitized).not.toMatch(/[/\\:*?"<>|]/);
        expect(hasControlChar(sanitized)).toBe(false);
        expect(sanitized.endsWith('.')).toBe(false);
        expect(typeof isAllowedImageFile(value)).toBe('boolean');
        if (isAllowedImageFile(value)) {
          expect(value.toLowerCase()).toMatch(/\.(jpg|jpeg|png|webp|avif|bmp)$/);
        }
        const base = baseName(value);
        expect(typeof base).toBe('string');
        if (!/[/\\]/.test(value)) {
          expect(base).toBe(value);
        }
      }),
      { numRuns: RUNS },
    );
  });

  it('validadores de valor arbitrário nunca lançam e respeitam o contrato', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const validThreshold = isValidThreshold(value);
        expect(typeof validThreshold).toBe('boolean');
        if (validThreshold) {
          expect(typeof value).toBe('number');
          expect(value as number).toBeGreaterThanOrEqual(0.3);
          expect(value as number).toBeLessThanOrEqual(0.8);
        }
        const validState = isValidLibraryState(value);
        expect(typeof validState).toBe('boolean');
        if (validState && typeof value === 'object' && value !== null) {
          const state = value as {
            version: unknown;
            photos: unknown;
            groups: unknown;
            ungroupedFaceKeys: unknown;
          };
          expect(state.version).toBe(1);
          expect(Array.isArray(state.photos)).toBe(true);
          expect(Array.isArray(state.groups)).toBe(true);
          expect(Array.isArray(state.ungroupedFaceKeys)).toBe(true);
        }
      }),
      { numRuns: RUNS },
    );
  });
});
