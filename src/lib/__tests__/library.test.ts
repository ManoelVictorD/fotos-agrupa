// Testes de estatísticas, busca e listagem da biblioteca (library.ts).

import { describe, expect, it } from 'vitest';
import { computeStats, photosOfGroup, photosWithoutFaces, searchGroups, ungroupedFacesWithPhotos } from '../library';
import { emptyLibrary, type LibraryState } from '../types';

function makeState(): LibraryState {
  const state = emptyLibrary('teste');
  state.photos = [
    {
      id: 'p1', path: '/a.jpg', name: 'a.jpg', size: 1, modifiedAt: 0, width: 100, height: 100,
      faces: [{ key: 'p1:0', box: { x: 0, y: 0, width: 10, height: 10 }, descriptor: [], score: 0.9 }],
      thumb: '', ignored: false,
    },
    {
      id: 'p2', path: '/b.jpg', name: 'b.jpg', size: 1, modifiedAt: 0, width: 100, height: 100,
      faces: [{ key: 'p2:0', box: { x: 0, y: 0, width: 10, height: 10 }, descriptor: [], score: 0.9 }],
      thumb: '', ignored: false,
    },
    {
      id: 'p3', path: '/c.jpg', name: 'c.jpg', size: 1, modifiedAt: 0, width: 100, height: 100,
      faces: [], thumb: '', ignored: false,
    },
    {
      id: 'p4', path: '/d.jpg', name: 'd.jpg', size: 1, modifiedAt: 0, width: 100, height: 100,
      faces: [], thumb: '', ignored: true,
    },
  ];
  state.groups = [
    { id: 'g1', name: 'Lúcia', faceKeys: ['p1:0', 'p2:0'], coverFaceKey: 'p1:0', createdAt: 1 },
    { id: 'g2', name: null, faceKeys: [], coverFaceKey: null, createdAt: 2 },
  ];
  state.ungroupedFaceKeys = ['p2:0'];
  return state;
}

describe('computeStats', () => {
  it('conta fotos, rostos, pessoas e ignora a foto marcada', () => {
    const stats = computeStats(makeState());
    expect(stats.totalPhotos).toBe(3);
    expect(stats.photosWithFaces).toBe(2);
    expect(stats.photosWithoutFaces).toBe(1);
    expect(stats.totalFaces).toBe(2);
    expect(stats.peopleCount).toBe(2);
    expect(stats.unnamedPeople).toBe(1);
    expect(stats.ungroupedFaces).toBe(1);
    expect(stats.ignoredPhotos).toBe(1);
  });

  it('biblioteca vazia zera tudo', () => {
    const stats = computeStats(emptyLibrary('x'));
    expect(stats.totalPhotos).toBe(0);
    expect(stats.totalFaces).toBe(0);
  });
});

describe('photosOfGroup', () => {
  it('devolve só as fotos do grupo, sem as ignoradas', () => {
    const photos = photosOfGroup(makeState(), 'g1');
    expect(photos.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(photosOfGroup(makeState(), 'inexistente')).toEqual([]);
  });
});

describe('searchGroups', () => {
  it('acha por nome sem acento e sem maiúscula', () => {
    const state = makeState();
    expect(searchGroups(state, 'lucia')).toHaveLength(1);
    expect(searchGroups(state, 'LÚCIA')).toHaveLength(1);
    expect(searchGroups(state, 'sem nome')).toHaveLength(1);
    expect(searchGroups(state, 'zzz')).toHaveLength(0);
    expect(searchGroups(state, '')).toHaveLength(2);
  });
});

describe('photosWithoutFaces', () => {
  it('lista só fotos ativas sem rosto', () => {
    expect(photosWithoutFaces(makeState()).map((p) => p.id)).toEqual(['p3']);
  });
});

describe('ungroupedFacesWithPhotos', () => {
  it('casa cada rosto sem grupo com a sua foto', () => {
    const list = ungroupedFacesWithPhotos(makeState());
    expect(list).toHaveLength(1);
    expect(list[0].faceKey).toBe('p2:0');
    expect(list[0].photo.id).toBe('p2');
  });
});
