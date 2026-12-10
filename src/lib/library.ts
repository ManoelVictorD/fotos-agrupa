// Fotos Agrupa — estatísticas e busca da biblioteca (funções puras).

import type { LibraryState, PhotoRecord } from './types';

export interface LibraryStats {
  totalPhotos: number;
  photosWithFaces: number;
  photosWithoutFaces: number;
  totalFaces: number;
  peopleCount: number;
  unnamedPeople: number;
  ungroupedFaces: number;
  ignoredPhotos: number;
}

export function computeStats(state: LibraryState): LibraryStats {
  const active = state.photos.filter((p) => !p.ignored);
  const withFaces = active.filter((p) => p.faces.length > 0);
  return {
    totalPhotos: active.length,
    photosWithFaces: withFaces.length,
    photosWithoutFaces: active.length - withFaces.length,
    totalFaces: active.reduce((n, p) => n + p.faces.length, 0),
    peopleCount: state.groups.length,
    unnamedPeople: state.groups.filter((g) => !g.name).length,
    ungroupedFaces: state.ungroupedFaceKeys.length,
    ignoredPhotos: state.photos.length - active.length,
  };
}

/** Fotos de um grupo, na ordem em que foram escaneadas. */
export function photosOfGroup(state: LibraryState, groupId: string): PhotoRecord[] {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return [];
  const ids = new Set(group.faceKeys.map((key) => key.split(':')[0]));
  return state.photos.filter((p) => ids.has(p.id) && !p.ignored);
}

/** Busca pessoas pelo nome (sem acento, sem maiúscula/minúscula). */
export function searchGroups(state: LibraryState, query: string): LibraryState['groups'] {
  const q = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!q) return state.groups;
  return state.groups.filter((g) => {
    const name = (g.name ?? 'sem nome')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return name.includes(q);
  });
}

/** Fotos sem nenhum rosto detectado. */
export function photosWithoutFaces(state: LibraryState): PhotoRecord[] {
  return state.photos.filter((p) => !p.ignored && p.faces.length === 0);
}

/** Rostos sem grupo (o usuário tirou de um grupo) com a foto de origem. */
export function ungroupedFacesWithPhotos(state: LibraryState): { faceKey: string; photo: PhotoRecord }[] {
  const byId = new Map(state.photos.map((p) => [p.id, p]));
  const out: { faceKey: string; photo: PhotoRecord }[] = [];
  for (const key of state.ungroupedFaceKeys) {
    const photo = byId.get(key.split(':')[0]);
    if (photo && !photo.ignored) out.push({ faceKey: key, photo });
  }
  return out;
}
