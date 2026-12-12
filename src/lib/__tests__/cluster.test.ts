// Testes do agrupamento de rostos (cluster.ts) — funções puras.

import { describe, expect, it } from 'vitest';
import {
  buildGroupsFromFaces,
  clusterFaces,
  euclideanDistance,
  mergeGroups,
  moveFaceToGroup,
  ungroupFace,
} from '../cluster';
import { emptyLibrary, type DetectedFace, type LibraryState } from '../types';

function descriptor(seed: number): number[] {
  // Vetores determinísticos com base bem distinta por seed (0.5 por
  // unidade) + ruído pequeno. Garante: seeds diferentes ficam longe
  // (distância >> limiar 0.5) e closeTo() fica perto (< 0.5). A versão
  // anterior usava só sin(seed*0.37 + ...) e os seeds 1 e 50 caíam quase
  // em fase — os vetores "distantes" ficavam a 0.25 um do outro.
  return Array.from({ length: 128 }, (_, i) => seed * 0.5 + Math.sin(seed * 1.7 + i * 0.11) * 0.02);
}

function closeTo(a: number[], b: number[]): number[] {
  return a.map((v, i) => v + (b[i] - v) * 0.02);
}

describe('euclideanDistance', () => {
  it('é zero para vetores idênticos', () => {
    const d = descriptor(1);
    expect(euclideanDistance(d, d)).toBe(0);
  });

  it('é simétrica e cresce com a diferença', () => {
    const a = descriptor(1);
    const b = closeTo(a, descriptor(2));
    const c = descriptor(9);
    expect(euclideanDistance(a, b)).toBeCloseTo(euclideanDistance(b, a), 10);
    expect(euclideanDistance(a, b)).toBeLessThan(euclideanDistance(a, c));
  });

  it('rejeita dimensões diferentes', () => {
    expect(() => euclideanDistance([1, 2], [1, 2, 3])).toThrow();
  });
});

describe('clusterFaces', () => {
  it('agrupa rostos próximos e separa rostos distantes', () => {
    const baseA = descriptor(1);
    const baseB = descriptor(50);
    const faces = [
      { key: 'a1', descriptor: baseA },
      { key: 'a2', descriptor: closeTo(baseA, descriptor(2)) },
      { key: 'b1', descriptor: baseB },
      { key: 'b2', descriptor: closeTo(baseB, descriptor(51)) },
    ];
    const groups = clusterFaces(faces);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveLength(2);
    expect(groups.flat()).toHaveLength(4);
  });

  it('cada rosto sozinho vira um grupo de 1', () => {
    const groups = clusterFaces([
      { key: 'x', descriptor: descriptor(1) },
      { key: 'y', descriptor: descriptor(80) },
    ]);
    expect(groups).toHaveLength(2);
  });

  it('ignora embedding inválido (dimensão errada)', () => {
    const groups = clusterFaces([
      { key: 'ok', descriptor: descriptor(1) },
      { key: 'ruim', descriptor: [1, 2, 3] },
    ]);
    expect(groups.flat()).toEqual(['ok']);
  });

  it('respeita o limiar informado', () => {
    const a = descriptor(1);
    const b = closeTo(a, descriptor(2));
    const dist = euclideanDistance(a, b);
    expect(clusterFaces([{ key: 'a', descriptor: a }, { key: 'b', descriptor: b }], dist + 0.01)).toHaveLength(1);
    expect(clusterFaces([{ key: 'a', descriptor: a }, { key: 'b', descriptor: b }], Math.max(0.01, dist - 0.01))).toHaveLength(2);
  });

  it('agrupa por transitividade (A~B, B~C, A longe de C)', () => {
    // Cadeia: cada passo fica dentro do limiar, as pontas ficam fora.
    const a = Array.from({ length: 128 }, () => 0);
    const b = Array.from({ length: 128 }, (_, i) => (i < 64 ? 0.04 : 0));
    const c = Array.from({ length: 128 }, (_, i) => (i < 64 ? 0.08 : 0));
    const groups = clusterFaces(
      [
        { key: 'a', descriptor: a },
        { key: 'b', descriptor: b },
        { key: 'c', descriptor: c },
      ],
      0.35,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(3);
  });
});

function makeState(): LibraryState {
  const state = emptyLibrary('teste');
  const faces: DetectedFace[] = [
    { key: 'f1:0', box: { x: 0, y: 0, width: 10, height: 10 }, descriptor: descriptor(1), score: 0.99 },
    { key: 'f1:1', box: { x: 0, y: 0, width: 10, height: 10 }, descriptor: descriptor(50), score: 0.99 },
    { key: 'f2:0', box: { x: 0, y: 0, width: 10, height: 10 }, descriptor: closeTo(descriptor(1), descriptor(2)), score: 0.98 },
  ];
  state.photos = [
    {
      id: 'f1', path: '/tmp/f1.jpg', name: 'f1.jpg', size: 10, modifiedAt: 0,
      width: 100, height: 100, faces: [faces[0], faces[1]], thumb: '', ignored: false,
    },
    {
      id: 'f2', path: '/tmp/f2.jpg', name: 'f2.jpg', size: 10, modifiedAt: 0,
      width: 100, height: 100, faces: [faces[2]], thumb: '', ignored: false,
    },
  ];
  state.groups = buildGroupsFromFaces(faces);
  return state;
}

describe('buildGroupsFromFaces', () => {
  it('cria um grupo por pessoa detectada', () => {
    const state = makeState();
    expect(state.groups).toHaveLength(2);
    const sizes = state.groups.map((g) => g.faceKeys.length).sort();
    expect(sizes).toEqual([1, 2]);
  });
});

describe('mergeGroups', () => {
  it('junta dois grupos e some com o absorvido', () => {
    const state = makeState();
    const [a, b] = state.groups;
    const merged = mergeGroups(state, a.id, b.id);
    expect(merged.groups).toHaveLength(1);
    expect(merged.groups[0].faceKeys).toHaveLength(3);
  });

  it('não faz nada com ids iguais ou inexistentes', () => {
    const state = makeState();
    expect(mergeGroups(state, state.groups[0].id, state.groups[0].id)).toBe(state);
    expect(mergeGroups(state, 'inexistente', state.groups[0].id)).toBe(state);
  });
});

describe('moveFaceToGroup', () => {
  it('move o rosto para outro grupo', () => {
    const state = makeState();
    const [a, b] = state.groups;
    const faceToMove = a.faceKeys[0];
    const moved = moveFaceToGroup(state, faceToMove, b.id);
    expect(moved.groups.find((g) => g.id === b.id)?.faceKeys).toContain(faceToMove);
    expect(moved.groups.find((g) => g.id === a.id)?.faceKeys).not.toContain(faceToMove);
  });

  it('cria um grupo novo quando o alvo é null', () => {
    const state = makeState();
    const faceToMove = state.groups[0].faceKeys[0];
    const moved = moveFaceToGroup(state, faceToMove, null);
    expect(moved.groups).toHaveLength(3);
    expect(moved.groups.some((g) => g.faceKeys.length === 1 && g.faceKeys[0] === faceToMove)).toBe(true);
  });

  it('apaga o grupo de origem quando ele fica vazio', () => {
    const state = makeState();
    const single = state.groups.find((g) => g.faceKeys.length === 1);
    const other = state.groups.find((g) => g.id !== single?.id);
    const moved = moveFaceToGroup(state, single!.faceKeys[0], other!.id);
    expect(moved.groups).toHaveLength(1);
  });
});

describe('ungroupFace', () => {
  it('tira o rosto do grupo e o põe em sem-grupo', () => {
    const state = makeState();
    const faceKey = state.groups[0].faceKeys[0];
    const next = ungroupFace(state, faceKey);
    expect(next.ungroupedFaceKeys).toContain(faceKey);
    expect(next.groups.flatMap((g) => g.faceKeys)).not.toContain(faceKey);
  });
});

describe('clusterFaces — poda e embedding inválido (auditoria 12/12)', () => {
  it('ignora embedding com NaN/Infinity', () => {
    const comNan = Array.from({ length: 128 }, () => Number.NaN);
    const groups = clusterFaces([
      { key: 'ok', descriptor: descriptor(1) },
      { key: 'nan', descriptor: comNan },
    ]);
    expect(groups.flat()).toEqual(['ok']);
  });

  it('muitas cópias do mesmo rosto viram um grupo só (poda por componente)', () => {
    const base = descriptor(3);
    const faces = Array.from({ length: 500 }, (_, i) => ({ key: `f${i}`, descriptor: [...base] }));
    const groups = clusterFaces(faces);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveLength(500);
  });

  it('limiar inválido não agrupa nada', () => {
    const faces = [
      { key: 'a', descriptor: descriptor(1) },
      { key: 'b', descriptor: descriptor(1) },
    ];
    expect(clusterFaces(faces, Number.NaN)).toHaveLength(2);
    expect(clusterFaces(faces, 0)).toHaveLength(2);
  });
});
