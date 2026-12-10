// Testes do cofre web (vault-web.ts) — AES-GCM + IndexedDB (fake-indexeddb).

import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { clearLibraryWeb, loadLibraryWeb, saveLibraryWeb } from '../vault-web';
import { emptyLibrary } from '../types';

describe('vault-web', () => {
  it('salva e carrega a biblioteca cifrada', async () => {
    const state = emptyLibrary('teste');
    state.photos = [
      {
        id: 'p1', path: '/a.jpg', name: 'a.jpg', size: 1, modifiedAt: 0, width: 10, height: 10,
        faces: [], thumb: '', ignored: false,
      },
    ];
    await saveLibraryWeb(state);
    const loaded = await loadLibraryWeb();
    expect(loaded).not.toBeNull();
    expect(loaded!.photos).toHaveLength(1);
    expect(loaded!.photos[0].id).toBe('p1');
    expect(loaded!.rootLabel).toBe('teste');
  });

  it('devolve null quando não há cofre', async () => {
    await clearLibraryWeb();
    expect(await loadLibraryWeb()).toBeNull();
  });

  it('apagar o cofre remove a biblioteca', async () => {
    await saveLibraryWeb(emptyLibrary('teste'));
    expect(await loadLibraryWeb()).not.toBeNull();
    await clearLibraryWeb();
    expect(await loadLibraryWeb()).toBeNull();
  });

  it('o conteúdo guardado NÃO é o JSON em claro', async () => {
    const state = emptyLibrary('teste-secreto-xyz');
    await saveLibraryWeb(state);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('fotos-agrupa', 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error('open falhou'));
    });
    const stored = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction('vault', 'readonly').objectStore('vault').get('library');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(new Error('get falhou'));
    });
    db.close();
    const text = JSON.stringify(stored);
    expect(text).not.toContain('teste-secreto-xyz');
    expect(stored).toHaveProperty('iv');
    expect(stored).toHaveProperty('data');
  });
});
