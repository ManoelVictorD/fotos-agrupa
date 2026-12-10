// Testes do motor facial (faceEngine.ts) — fail-closed sem modelos.

import { describe, expect, it } from 'vitest';
import { detectFaces, isFaceEngineReady } from '../faceEngine';

describe('faceEngine', () => {
  it('não está pronto antes de carregar os modelos', () => {
    expect(isFaceEngineReady()).toBe(false);
  });

  it('detectFaces falha fechado sem modelos carregados (A30)', async () => {
    await expect(detectFaces({ image: {} as HTMLImageElement, photoId: 'x' })).rejects.toThrow(/ainda não carregados/);
  });
});
