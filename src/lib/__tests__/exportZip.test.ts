// Testes da exportação em ZIP (exportZip.ts) — nomes sanitizados, sem
// caminho dentro do ZIP, sem duplicata de arquivo.

import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { buildGroupZip } from '../exportZip';
import { emptyLibrary, type LibraryState, type PhotoRecord } from '../types';

function makeState(): LibraryState {
  const state = emptyLibrary('teste');
  state.photos = [
    {
      id: 'p1', path: '/a.jpg', name: 'foto.jpg', size: 3, modifiedAt: 0, width: 10, height: 10,
      faces: [{ key: 'p1:0', box: { x: 0, y: 0, width: 1, height: 1 }, descriptor: [], score: 1 }],
      thumb: '', ignored: false,
    },
    {
      id: 'p2', path: '/b.jpg', name: 'foto.jpg', size: 3, modifiedAt: 0, width: 10, height: 10,
      faces: [{ key: 'p2:0', box: { x: 0, y: 0, width: 1, height: 1 }, descriptor: [], score: 1 }],
      thumb: '', ignored: false,
    },
    {
      id: 'p3', path: '/c.jpg', name: 'ignorada.jpg', size: 3, modifiedAt: 0, width: 10, height: 10,
      faces: [{ key: 'p3:0', box: { x: 0, y: 0, width: 1, height: 1 }, descriptor: [], score: 1 }],
      thumb: '', ignored: true,
    },
  ];
  state.groups = [
    { id: 'g1', name: 'Lúcia/Silva', faceKeys: ['p1:0', 'p2:0', 'p3:0'], coverFaceKey: 'p1:0', createdAt: 1 },
  ];
  return state;
}

const readPhoto = async (photo: PhotoRecord) => {
  const data = new TextEncoder().encode(`bytes-de-${photo.id}`);
  return { name: photo.name, data };
};

describe('buildGroupZip', () => {
  it('monta o ZIP na pasta com o nome sanitizado', async () => {
    const zip = await buildGroupZip(makeState(), 'g1', readPhoto);
    expect(zip).not.toBeNull();
    expect(zip!.fileName).toBe('Lúcia-Silva.zip');
    const loaded = await JSZip.loadAsync(zip!.bytes);
    const names = Object.keys(loaded.files).sort();
    expect(names).toEqual(['Lúcia-Silva/', 'Lúcia-Silva/foto-2.jpg', 'Lúcia-Silva/foto.jpg']);
    const content = await loaded.file('Lúcia-Silva/foto.jpg')!.async('string');
    expect(content).toBe('bytes-de-p1');
  });

  it('não inclui foto ignorada', async () => {
    const zip = await buildGroupZip(makeState(), 'g1', readPhoto);
    const loaded = await JSZip.loadAsync(zip!.bytes);
    expect(Object.keys(loaded.files)).not.toContain('Lúcia-Silva/ignorada.jpg');
  });

  it('devolve null para grupo inexistente ou sem foto legível', async () => {
    expect(await buildGroupZip(makeState(), 'inexistente', readPhoto)).toBeNull();
    const empty = await buildGroupZip(makeState(), 'g1', async () => null);
    expect(empty).toBeNull();
  });

  it('usa "sem-nome" quando a pessoa não tem nome', async () => {
    const state = makeState();
    state.groups[0].name = null;
    const zip = await buildGroupZip(state, 'g1', readPhoto);
    expect(zip!.fileName).toBe('sem-nome.zip');
  });
});

describe('buildGroupZip — teto de memória (auditoria 12/12)', () => {
  it('rejeita grupo acima do teto em vez de estourar a memória', async () => {
    await expect(buildGroupZip(makeState(), 'g1', readPhoto, 10)).rejects.toThrow(/256 MB/);
  });
});
