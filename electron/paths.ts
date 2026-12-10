// Fotos Agrupa — segurança de caminhos no processo main (baseline D2).
//
// Nenhum handler de IPC lê arquivo fora de uma raiz aprovada: a pasta
// escaneada pelo usuário ou o diretório de demonstração do app. Symlink
// que escape da raiz é rejeitado (realpath + prefixo), `..` não atravessa
// a raiz e só extensões de imagem entram.

import { realpathSync, existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { ALLOWED_IMAGE_EXTENSIONS } from '../src/lib/types';

export function isPathInsideRoot(root: string, candidate: string): boolean {
  try {
    const realRoot = realpathSync(root);
    const realCandidate = realpathSync(candidate);
    const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
    return realCandidate === realRoot || realCandidate.startsWith(prefix);
  } catch {
    return false;
  }
}

export function isAllowedImagePath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return ALLOWED_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** Resolve um caminho pedido pelo renderer contra as raízes aprovadas. */
export function resolveSafePath(approvedRoots: string[], requestedPath: string): string | null {
  let absolute: string;
  try {
    absolute = resolve(requestedPath);
  } catch {
    return null;
  }
  if (!existsSync(absolute)) return null;
  for (const root of approvedRoots) {
    if (isPathInsideRoot(root, absolute) && isAllowedImagePath(absolute)) {
      return realpathSync(absolute);
    }
  }
  return null;
}
