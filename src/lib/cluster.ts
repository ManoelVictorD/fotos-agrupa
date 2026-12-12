// Fotos Agrupa — agrupamento de rostos por embedding.
//
// Algoritmo: union-find sobre a distância euclidiana entre os embeddings
// de 128 dimensões do faceRecognitionNet. Dois rostos vão para o mesmo
// grupo quando a distância entre eles é menor que o limiar (0.5, validado
// na biblioteca de demonstração — ver CLUSTER_THRESHOLD em types.ts). O
// limiar é configurável na interface, mas o padrão é o validado no modelo.
//
// Tudo aqui é função pura e testada — nenhuma E/S, nenhum acesso a rede.

import { CLUSTER_THRESHOLD, type DetectedFace, type LibraryState, type PersonGroup } from './types';

export function euclideanDistance(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new Error('Embeddings com dimensões diferentes não podem ser comparados.');
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/** Union-find mínimo, sem dependência externa. */
class UnionFind {
  private readonly parent: number[];

  constructor(size: number) {
    this.parent = Array.from({ length: size }, (_, i) => i);
  }

  find(i: number): number {
    let root = i;
    while (this.parent[root] !== root) root = this.parent[root];
    // Compressão de caminho.
    let node = i;
    while (this.parent[node] !== root) {
      const next = this.parent[node];
      this.parent[node] = root;
      node = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

export interface FaceInput {
  key: string;
  descriptor: number[];
}

/**
 * Agrupa rostos por similaridade de embedding. Devolve os grupos como
 * listas de chaves, ordenados pelo maior grupo primeiro.
 */
/**
 * Distância euclidiana ao quadrado com corte antecipado: para de somar
 * assim que a soma parcial já passa do limiar ao quadrado — o resultado
 * exato não importa, só se ficou abaixo do limiar. É a poda que evita o
 * custo cheio de 128 dimensões em cada par distante (auditoria 12/12).
 */
function squaredDistanceBelow(a: readonly number[], b: readonly number[], limitSquared: number): boolean {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
    if (sum >= limitSquared) return false;
  }
  return sum < limitSquared;
}

export function clusterFaces(faces: FaceInput[], threshold: number = CLUSTER_THRESHOLD): string[][] {
  // Embedding com NaN/Infinity é inválido (antes: distância NaN nunca
  // agrupava, mas o rosto entrava como grupo fantasma de 1).
  const valid = faces.filter(
    (f) =>
      Array.isArray(f.descriptor) &&
      f.descriptor.length === 128 &&
      f.descriptor.every((n) => Number.isFinite(n)),
  );
  const uf = new UnionFind(valid.length);
  const limitSquared = threshold * threshold;
  if (Number.isFinite(limitSquared) && threshold > 0) {
    for (let i = 0; i < valid.length; i += 1) {
      for (let j = i + 1; j < valid.length; j += 1) {
        // Poda: par já no mesmo grupo não precisa de distância — em
        // biblioteca com muitas fotos da mesma pessoa, isso corta a
        // maioria dos pares do O(n²).
        if (uf.find(i) === uf.find(j)) continue;
        if (squaredDistanceBelow(valid[i].descriptor, valid[j].descriptor, limitSquared)) {
          uf.union(i, j);
        }
      }
    }
  }
  const byRoot = new Map<number, string[]>();
  valid.forEach((face, i) => {
    const root = uf.find(i);
    const list = byRoot.get(root) ?? [];
    list.push(face.key);
    byRoot.set(root, list);
  });
  return [...byRoot.values()].sort((a, b) => b.length - a.length);
}

/** Monta os grupos iniciais de uma biblioteca recém-escaneada. */
export function buildGroupsFromFaces(faces: DetectedFace[], threshold: number = CLUSTER_THRESHOLD): PersonGroup[] {
  const now = Date.now();
  return clusterFaces(faces, threshold).map((faceKeys, i) => ({
    id: `pessoa-${now}-${i}`,
    name: null,
    faceKeys,
    coverFaceKey: faceKeys[0] ?? null,
    createdAt: now + i,
  }));
}

/** Junta dois grupos num só (o destino absorve a origem). */
export function mergeGroups(state: LibraryState, keepId: string, absorbId: string): LibraryState {
  if (keepId === absorbId) return state;
  const keep = state.groups.find((g) => g.id === keepId);
  const absorb = state.groups.find((g) => g.id === absorbId);
  if (!keep || !absorb) return state;
  const merged: PersonGroup = {
    ...keep,
    faceKeys: [...new Set([...keep.faceKeys, ...absorb.faceKeys])],
    coverFaceKey: keep.coverFaceKey ?? absorb.coverFaceKey,
  };
  return {
    ...state,
    groups: state.groups.map((g) => (g.id === keepId ? merged : g)).filter((g) => g.id !== absorbId),
  };
}

/** Move um rosto para outro grupo (ou para um grupo novo, se targetId for null). */
export function moveFaceToGroup(state: LibraryState, faceKey: string, targetId: string | null): LibraryState {
  const without = state.groups.map((g) => ({
    ...g,
    faceKeys: g.faceKeys.filter((k) => k !== faceKey),
    coverFaceKey: g.coverFaceKey === faceKey ? (g.faceKeys.find((k) => k !== faceKey) ?? null) : g.coverFaceKey,
  }));
  const nonEmpty = without.filter((g) => g.faceKeys.length > 0);
  if (targetId === null) {
    const now = Date.now();
    const created: PersonGroup = {
      id: `pessoa-${now}-split`,
      name: null,
      faceKeys: [faceKey],
      coverFaceKey: faceKey,
      createdAt: now,
    };
    return { ...state, groups: [...nonEmpty, created], ungroupedFaceKeys: state.ungroupedFaceKeys.filter((k) => k !== faceKey) };
  }
  const target = nonEmpty.find((g) => g.id === targetId);
  if (!target) return state;
  const moved: PersonGroup = {
    ...target,
    faceKeys: [...new Set([...target.faceKeys, faceKey])],
    coverFaceKey: target.coverFaceKey ?? faceKey,
  };
  return {
    ...state,
    groups: nonEmpty.map((g) => (g.id === targetId ? moved : g)),
    ungroupedFaceKeys: state.ungroupedFaceKeys.filter((k) => k !== faceKey),
  };
}

/** Tira um rosto do grupo ("não é esta pessoa") — vai para a lista sem grupo. */
export function ungroupFace(state: LibraryState, faceKey: string): LibraryState {
  const groups = state.groups
    .map((g) => ({
      ...g,
      faceKeys: g.faceKeys.filter((k) => k !== faceKey),
      coverFaceKey: g.coverFaceKey === faceKey ? (g.faceKeys.find((k) => k !== faceKey) ?? null) : g.coverFaceKey,
    }))
    .filter((g) => g.faceKeys.length > 0);
  return {
    ...state,
    groups,
    ungroupedFaceKeys: [...new Set([...state.ungroupedFaceKeys, faceKey])],
  };
}

/** Encontra o grupo de um rosto, se houver. */
export function findGroupOfFace(state: LibraryState, faceKey: string): PersonGroup | undefined {
  return state.groups.find((g) => g.faceKeys.includes(faceKey));
}
