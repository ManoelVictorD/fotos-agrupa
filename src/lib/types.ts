// Fotos Agrupa — tipos centrais do domínio.
//
// O app nunca copia as fotos do usuário: guarda só o caminho, o hash do
// arquivo e os embeddings faciais (vetores de 128 números) — tudo dentro
// do cofre local criptografado (ver `electron/vault.ts` e `vault-web.ts`).
// A foto em si continua onde sempre esteve, na pasta do usuário.

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFace {
  /** Chave estável do rosto: `${photoId}:${indice}`. */
  key: string;
  box: FaceBox;
  /** Embedding facial de 128 dimensões (face-api.js / faceRecognitionNet). */
  descriptor: number[];
  /** Confiança da detecção (0–1). */
  score: number;
}

export interface PhotoRecord {
  /** SHA-256 hex dos bytes do arquivo — identidade estável da foto. */
  id: string;
  /** Caminho absoluto (Electron) ou nome do arquivo (modo web). */
  path: string;
  name: string;
  size: number;
  modifiedAt: number;
  width: number;
  height: number;
  faces: DetectedFace[];
  /** Miniatura 320px (data URL JPEG) — vive SÓ dentro do cofre. */
  thumb: string;
  /** Miniatura 160px para telas estreitas (srcset, ESP-15). Opcional:
   *  bibliotecas gravadas antes dela seguem validas sem o campo. */
  thumbPequena?: string;
  /** O usuário marcou "não é foto de pessoa" — some das contagens. */
  ignored: boolean;
}

export interface PersonGroup {
  id: string;
  /** null = "Sem nome" — o usuário ainda não nomeou a pessoa. */
  name: string | null;
  /** Chaves dos rostos que pertencem a esta pessoa. */
  faceKeys: string[];
  /** Rosto usado como capa do cartão da pessoa. */
  coverFaceKey: string | null;
  createdAt: number;
}

export interface LibraryState {
  version: 1;
  /** Raiz escaneada (Electron) ou "Biblioteca do navegador" (web). */
  rootLabel: string;
  scannedAt: number;
  photos: PhotoRecord[];
  groups: PersonGroup[];
  /** Rostos que o usuário tirou de um grupo ("não é esta pessoa"). */
  ungroupedFaceKeys: string[];
}

export function emptyLibrary(rootLabel: string): LibraryState {
  return {
    version: 1,
    rootLabel,
    scannedAt: Date.now(),
    photos: [],
    groups: [],
    ungroupedFaceKeys: [],
  };
}

/**
 * Limiar padrão de agrupamento: distância euclidiana entre dois embeddings
 * abaixo da qual dois rostos vão para o mesmo grupo.
 *
 * O face-api.js sugere 0.6 como ponto de partida, mas o union-find é
 * transitivo — um único rosto "ponte" (distância 0.56–0.60 de duas pessoas
 * diferentes) funde os grupos inteiros, e foi exatamente o que aconteceu
 * na biblioteca de demonstração com 0.6 (duas fusões indevidas). Medido na
 * demo: pares da mesma pessoa ficam em 0.18–0.41 e pares de pessoas
 * diferentes em 0.56–0.83 — 0.5 cai no meio do vão, com margem dos dois
 * lados. Fusão indevida é o erro mais caro (separar um grupo misturado é
 * manual, rosto a rosto), enquanto uma divisão indevida se corrige com um
 * toque em "Mesclar grupos". O limiar continua ajustável na interface.
 */
export const CLUSTER_THRESHOLD = 0.5;

/** Limites de segurança do escaneamento (baseline D2 / A20). */
export const MAX_PHOTOS_PER_SCAN = 5000;
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_SCAN_DEPTH = 8;
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.bmp'] as const;
