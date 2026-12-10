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

/** Valida a estrutura mínima de um estado de biblioteca lido do cofre. */
export function isValidLibraryState(value: unknown): value is {
  version: 1;
  photos: unknown[];
  groups: unknown[];
  ungroupedFaceKeys: unknown[];
} {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return v.version === 1 && Array.isArray(v.photos) && Array.isArray(v.groups) && Array.isArray(v.ungroupedFaceKeys);
}
