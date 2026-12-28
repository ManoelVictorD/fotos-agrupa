// Fotos Agrupa — pipeline de escaneamento (detecção + agrupamento).
//
// Recebe a lista de arquivos, detecta os rostos de cada foto (motor
// injetável — nos testes entra um detector falso), gera a miniatura e
// monta a biblioteca com os grupos iniciais. O progresso é reportado foto
// a foto para a interface não travar.

import { buildGroupsFromFaces } from './cluster';
import { detectFaces, loadFaceModels } from './faceEngine';
import { cropFace, loadImageFromDataUrl, makeThumbnail } from './thumbs';
import { isAllowedImageFile } from './validate';
import { sha256Hex, type FileLike } from './adapters';
import type { DetectedFace, LibraryState, PhotoRecord } from './types';
import { emptyLibrary } from './types';

export type DetectFn = (args: { image: HTMLImageElement; photoId: string }) => Promise<DetectedFace[]>;

export interface ScanProgress {
  done: number;
  total: number;
  currentName: string;
  facesFound: number;
}

/**
 * Processa uma lista de arquivos e devolve a biblioteca agrupada.
 * `modelsBaseUrl` é a pasta local dos modelos (nunca CDN).
 */
export async function processFiles(
  files: FileLike[],
  rootLabel: string,
  modelsBaseUrl: string,
  onProgress: (p: ScanProgress) => void,
  detect: DetectFn = detectFaces,
  isCancelled: () => boolean = () => false,
): Promise<LibraryState | null> {
  await loadFaceModels(modelsBaseUrl);
  const library = emptyLibrary(rootLabel);
  const allowed = files.filter((f) => isAllowedImageFile(f.name));
  let facesFound = 0;
  for (let i = 0; i < allowed.length; i += 1) {
    if (isCancelled()) return null;
    const file = allowed[i];
    onProgress({ done: i, total: allowed.length, currentName: file.name, facesFound });
    try {
      const bytes = await file.readBytes();
      const id = await sha256Hex(bytes);
      // Evita processar a mesma foto duas vezes (mesmo conteúdo, outro caminho).
      if (library.photos.some((p) => p.id === id)) continue;
      const dataUrl = await file.readDataUrl();
      const img = await loadImageFromDataUrl(dataUrl);
      const faces = await detect({ image: img, photoId: id });
      // Se o canvas 2D falhar (ambiente sem canvas), a própria foto vira a
      // miniatura — o agrupamento não pode depender da miniatura (A10).
      let thumb: string;
      let thumbPequena: string | undefined;
      try {
        thumb = makeThumbnail(img);
        thumbPequena = makeThumbnail(img, 160);
      } catch {
        thumb = dataUrl;
        thumbPequena = undefined;
      }
      const photo: PhotoRecord = {
        id,
        path: file.path,
        name: file.name,
        size: file.size,
        modifiedAt: file.modifiedAt,
        width: img.naturalWidth,
        height: img.naturalHeight,
        faces,
        thumb,
        thumbPequena,
        ignored: false,
      };
      library.photos.push(photo);
      facesFound += faces.length;
    } catch {
      // Foto ilegível ou sem decodificação: pula sem quebrar o lote (A10).
      continue;
    }
    // Devolve o controle à interface a cada foto (não congela a janela).
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  onProgress({ done: allowed.length, total: allowed.length, currentName: '', facesFound });
  const allFaces = library.photos.flatMap((p) => p.faces);
  library.groups = buildGroupsFromFaces(allFaces);
  library.scannedAt = Date.now();
  return library;
}

/**
 * Religa as fotos de uma biblioteca carregada do cofre aos arquivos
 * escolhidos de novo (modo web: os `File` não sobrevivem ao reload).
 * Casa por nome + tamanho; em empate, confere o hash SHA-256.
 */
export async function relinkPhotos(state: LibraryState, files: FileLike[]): Promise<LibraryState> {
  const byNameSize = new Map<string, FileLike[]>();
  for (const f of files) {
    const key = `${f.name}|${f.size}`;
    const list = byNameSize.get(key) ?? [];
    list.push(f);
    byNameSize.set(key, list);
  }
  const photos = await Promise.all(
    state.photos.map(async (photo) => {
      const candidates = byNameSize.get(`${photo.name}|${photo.size}`) ?? [];
      if (candidates.length === 0) return photo;
      if (candidates.length === 1) return { ...photo, path: candidates[0].path };
      for (const c of candidates) {
        try {
          const hash = await sha256Hex(await c.readBytes());
          if (hash === photo.id) return { ...photo, path: c.path };
        } catch {
          continue;
        }
      }
      return photo;
    }),
  );
  return { ...state, photos };
}

/** Gera o recorte do rosto de capa de um grupo (data URL) a partir da foto. */
export async function faceCoverDataUrl(
  photo: PhotoRecord,
  faceKey: string,
  readDataUrl: (photo: PhotoRecord) => Promise<string>,
): Promise<string | null> {
  const face = photo.faces.find((f) => f.key === faceKey);
  if (!face) return null;
  try {
    const dataUrl = await readDataUrl(photo);
    const img = await loadImageFromDataUrl(dataUrl);
    return cropFace(img, face.box);
  } catch {
    return null;
  }
}
