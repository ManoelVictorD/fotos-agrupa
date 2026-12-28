// Fotos Agrupa — validação de entrada (baseline A9 / D2).
//
// Toda entrada que vem de fora — nome digitado, caminho de arquivo, dados
// do cofre — é validada ANTES de usar. Nada aqui toca o sistema de arquivos:
// estas são as regras puras; a checagem de caminho real (realpath) vive no
// processo main do Electron (`electron/paths.ts`).

import { ALLOWED_IMAGE_EXTENSIONS } from './types';

/** Nome de pessoa: 1–60 caracteres, sem separador de caminho nem controle. */
export function isValidPersonName(name: string): boolean {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (trimmed.length === 0 || trimmed.length > 60) return false;
  if (/[/\\]/.test(trimmed)) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed === '.' || trimmed === '..') return false;
  return true;
}

/** Normaliza o nome para uso como nome de pasta na exportação. */
export function sanitizeExportName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[/\\:*?"<>|]/g, '-')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/g, '')
    .slice(0, 60);
  return cleaned.length > 0 ? cleaned : 'sem-nome';
}

/** Extensão de imagem permitida (só a extensão — o conteúdo é validado ao decodificar). */
export function isAllowedImageFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ALLOWED_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Nome de arquivo seguro para exibição (sem caminho embutido). */
export function baseName(path: string): string {
  const parts = path.split(/[/\\]/).filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

/** Valida um limiar de agrupamento vindo da interface (0.3–0.8). */
export function isValidThreshold(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.3 && value <= 0.8;
}

// --- Validação profunda do estado da biblioteca (auditoria 12/12) ---
// Antes a checagem era rasa (só version + três arrays): `photos: [null]`
// passava e quebrava a interface depois. Agora cada foto, rosto e grupo
// é conferido campo a campo, com tetos de quantidade/tamanho — cofre
// corrompido ou adulterado é rejeitado inteiro (fail-closed), nunca
// carregado pela metade.

const MAX_PHOTOS_STATE = 20000;
const MAX_GROUPS_STATE = 20000;
const MAX_FACES_PER_PHOTO = 256;
const MAX_UNGROUPED_STATE = 100000;
const MAX_FACE_KEYS_PER_GROUP = 100000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBoundedString(value: unknown, maxLength: number, allowEmpty = false): boolean {
  return typeof value === 'string' && value.length <= maxLength && (allowEmpty || value.length > 0);
}

function isFiniteNonNegative(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidFace(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!isBoundedString(value.key, 512)) return false;
  if (!isRecord(value.box)) return false;
  const { x, y, width, height } = value.box;
  if (![x, y, width, height].every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
  if (!Array.isArray(value.descriptor) || value.descriptor.length !== 128) return false;
  if (!value.descriptor.every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
  return typeof value.score === 'number' && Number.isFinite(value.score) && value.score >= 0 && value.score <= 1;
}

function isValidPhoto(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!isBoundedString(value.id, 512)) return false;
  if (!isBoundedString(value.path, 8192)) return false;
  if (!isBoundedString(value.name, 1024)) return false;
  if (!isFiniteNonNegative(value.size) || !isFiniteNonNegative(value.modifiedAt)) return false;
  if (!isFiniteNonNegative(value.width) || !isFiniteNonNegative(value.height)) return false;
  if (!isBoundedString(value.thumb, 5_000_000, true)) return false;
  if (value.thumbPequena !== undefined && !isBoundedString(value.thumbPequena, 5_000_000, true)) return false;
  if (typeof value.ignored !== 'boolean') return false;
  if (!Array.isArray(value.faces) || value.faces.length > MAX_FACES_PER_PHOTO) return false;
  return value.faces.every(isValidFace);
}

function isValidGroup(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!isBoundedString(value.id, 512)) return false;
  if (value.name !== null && !isBoundedString(value.name, 512, true)) return false;
  if (!Array.isArray(value.faceKeys) || value.faceKeys.length > MAX_FACE_KEYS_PER_GROUP) return false;
  if (!value.faceKeys.every((k) => isBoundedString(k, 512))) return false;
  if (value.coverFaceKey !== null && !isBoundedString(value.coverFaceKey, 512)) return false;
  return isFiniteNonNegative(value.createdAt);
}

/** Valida a estrutura completa de um estado de biblioteca lido do cofre. */
export function isValidLibraryState(value: unknown): value is {
  version: 1;
  photos: unknown[];
  groups: unknown[];
  ungroupedFaceKeys: unknown[];
} {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  // rootLabel/scannedAt: opcionais por compatibilidade, mas se vierem
  // têm que ser do tipo certo.
  if (value.rootLabel !== undefined && !isBoundedString(value.rootLabel, 8192, true)) return false;
  if (value.scannedAt !== undefined && !isFiniteNonNegative(value.scannedAt)) return false;
  if (!Array.isArray(value.photos) || value.photos.length > MAX_PHOTOS_STATE) return false;
  if (!Array.isArray(value.groups) || value.groups.length > MAX_GROUPS_STATE) return false;
  if (!Array.isArray(value.ungroupedFaceKeys) || value.ungroupedFaceKeys.length > MAX_UNGROUPED_STATE) return false;
  if (!value.ungroupedFaceKeys.every((k) => isBoundedString(k, 512))) return false;
  const photoIds = new Set<string>();
  for (const photo of value.photos) {
    if (!isValidPhoto(photo)) return false;
    const id = (photo as Record<string, unknown>).id as string;
    if (photoIds.has(id)) return false;
    photoIds.add(id);
  }
  const groupIds = new Set<string>();
  for (const group of value.groups) {
    if (!isValidGroup(group)) return false;
    const id = (group as Record<string, unknown>).id as string;
    if (groupIds.has(id)) return false;
    groupIds.add(id);
  }
  return true;
}
