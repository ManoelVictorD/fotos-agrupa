// Testes do pipeline de escaneamento (scanPipeline.ts) com detector falso
// — o motor real (face-api.js) é pesado demais para o teste unitário e é
// validado de ponta a ponta no demo (console-check + verificação visual).

import { describe, expect, it, vi } from 'vitest';

vi.mock('../faceEngine', () => ({
  loadFaceModels: vi.fn(async () => undefined),
  detectFaces: vi.fn(async () => []),
  isFaceEngineReady: () => true,
}));

// jsdom não decodifica imagens: o carregamento via `new Image()` nunca
// dispara onload. O teste cobre o pipeline, não o canvas — as funções de
// imagem são substituídas por fakes determinísticos.
vi.mock('../thumbs', () => ({
  loadImageFromDataUrl: vi.fn(async () => ({ naturalWidth: 100, naturalHeight: 100 })),
  makeThumbnail: vi.fn(() => 'data:image/jpeg;base64,fakethumb'),
  cropFace: vi.fn(() => 'data:image/jpeg;base64,fakecrop'),
}));

import { processFiles, relinkPhotos } from '../scanPipeline';
import type { FileLike } from '../adapters';
import { emptyLibrary } from '../types';

// 1x1 PNG válido.
const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function fakeFile(name: string, path: string, size = 10): FileLike {
  return {
    path,
    name,
    size,
    modifiedAt: 0,
    readDataUrl: async () => PNG_1X1,
    readBytes: async () => new TextEncoder().encode(`bytes-${name}`),
  };
}

describe('processFiles', () => {
  it('detecta, agrupa e ignora arquivo não-imagem', async () => {
    // Detector determinístico: as 2 primeiras fotos são a mesma pessoa
    // (embedding zerado), a 3ª é outra (embedding 0.5).
    let call = 0;
    const detectByCall = async () => {
      call += 1;
      const descriptor = call <= 2 ? Array.from({ length: 128 }, () => 0) : Array.from({ length: 128 }, () => 0.5);
      return [{ key: `x:${call}`, box: { x: 0, y: 0, width: 1, height: 1 }, descriptor, score: 0.99 }];
    };
    const files = [fakeFile('a.jpg', '/a.jpg'), fakeFile('b.jpg', '/b.jpg'), fakeFile('c.jpg', '/c.jpg'), fakeFile('nota.txt', '/nota.txt')];
    const progress: { done: number; total: number }[] = [];
    const lib = await processFiles(files, 'teste', './models', (p) => progress.push(p), detectByCall as never);
    expect(lib).not.toBeNull();
    expect(lib!.photos).toHaveLength(3);
    expect(lib!.groups).toHaveLength(2);
    expect(progress[progress.length - 1]?.done).toBe(3);
    expect(progress[progress.length - 1]?.total).toBe(3);
  });

  it('não quebra quando uma foto é ilegível (A10)', async () => {
    const bad: FileLike = {
      path: '/ruim.jpg',
      name: 'ruim.jpg',
      size: 1,
      modifiedAt: 0,
      readDataUrl: async () => {
        throw new Error('arquivo corrompido');
      },
      readBytes: async () => new Uint8Array([1, 2, 3]),
    };
    const good = fakeFile('boa.jpg', '/boa.jpg');
    const lib = await processFiles([bad, good], 'teste', './models', () => {}, async () => []);
    expect(lib).not.toBeNull();
    expect(lib!.photos).toHaveLength(1);
    expect(lib!.photos[0].name).toBe('boa.jpg');
  });

  it('processa cada foto com hash distinto', async () => {
    const files = [fakeFile('a.jpg', '/a.jpg'), fakeFile('copia.jpg', '/copia.jpg')];
    const lib = await processFiles(files, 'teste', './models', () => {}, async () => []);
    expect(lib!.photos).toHaveLength(2);
  });

  it('cancela no meio quando o callback pede', async () => {
    const files = [fakeFile('a.jpg', '/a.jpg'), fakeFile('b.jpg', '/b.jpg'), fakeFile('c.jpg', '/c.jpg')];
    let cancelled = false;
    const lib = await processFiles(
      files,
      'teste',
      './models',
      (p) => {
        if (p.done >= 1) cancelled = true;
      },
      async () => [],
      () => cancelled,
    );
    expect(lib).toBeNull();
  });
});

describe('relinkPhotos', () => {
  it('religa por nome + tamanho', async () => {
    const state = emptyLibrary('teste');
    state.photos = [
      {
        id: 'hash-a', path: '/antigo/a.jpg', name: 'a.jpg', size: 10, modifiedAt: 0,
        width: 1, height: 1, faces: [], thumb: '', ignored: false,
      },
    ];
    const files = [fakeFile('a.jpg', '/novo/a.jpg', 10)];
    const relinked = await relinkPhotos(state, files);
    expect(relinked.photos[0].path).toBe('/novo/a.jpg');
  });

  it('não muda o caminho quando não há candidato', async () => {
    const state = emptyLibrary('teste');
    state.photos = [
      {
        id: 'hash-a', path: '/antigo/a.jpg', name: 'a.jpg', size: 10, modifiedAt: 0,
        width: 1, height: 1, faces: [], thumb: '', ignored: false,
      },
    ];
    const relinked = await relinkPhotos(state, [fakeFile('outra.jpg', '/novo/outra.jpg', 10)]);
    expect(relinked.photos[0].path).toBe('/antigo/a.jpg');
  });
});
