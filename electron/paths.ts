// Fotos Agrupa — segurança de caminhos no processo main (baseline D2).
//
// Nenhum handler de IPC lê arquivo fora de uma raiz aprovada: a pasta
// escaneada pelo usuário ou o diretório de demonstração do app. Symlink
// que escape da raiz é rejeitado (realpath + prefixo), `..` não atravessa
// a raiz e só extensões de imagem entram.

import { closeSync, existsSync, fstatSync, openSync, readSync, realpathSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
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
      const real = realpathSync(absolute);
      // Diretório com nome de imagem (ex.: "fotos.jpg/") não é foto.
      try {
        if (!statSync(real).isFile()) return null;
      } catch {
        return null;
      }
      return real;
    }
  }
  return null;
}

/**
 * Resolve um caminho do protocolo local `fotosapp://` dentro de UMA raiz
 * (dist ou models) — auditoria 12/12 (bloqueante): antes, o handler fazia
 * `join(dist, pathname)` sem checagem de prefixo, e
 * `fotosapp://app/%2e%2e%2fchave-vault.txt` lia arquivo fora do dist.
 * Agora: realpath + prefixo com separador (isPathInsideRoot), diretório
 * rejeitado e extensão fora da allowlist rejeitada. Devolve o caminho
 * real ou null (404).
 */
export function resolveStaticFile(
  root: string,
  urlPathname: string,
  allowedExtensions: readonly string[],
): string | null {
  if (urlPathname.includes('\0') || urlPathname.includes('\\')) return null;
  const relative = urlPathname.replace(/^\/+/, '');
  if (relative.length === 0) return null;
  const candidate = join(root, relative);
  if (!isPathInsideRoot(root, candidate)) return null;
  let real: string;
  try {
    real = realpathSync(candidate);
    if (!statSync(real).isFile()) return null;
  } catch {
    return null;
  }
  if (!allowedExtensions.includes(extname(real).toLowerCase())) return null;
  return real;
}

/**
 * Lê um arquivo com teto de tamanho SEM alocar o arquivo inteiro antes
 * de conferir (auditoria 12/12): o tamanho é conferido no descritor
 * aberto (fstat) e a leitura para no teto + 1 byte — arquivo que cresce
 * entre o stat e a leitura (TOCTOU) também é rejeitado. Devolve null
 * se passar do teto ou não for arquivo comum.
 */
export function readFileWithCap(filePath: string, maxBytes: number): Buffer | null {
  const fd = openSync(filePath, 'r');
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxBytes) return null;
    const chunks: Buffer[] = [];
    let total = 0;
    const buffer = Buffer.alloc(1024 * 1024);
    for (;;) {
      const read = readSync(fd, buffer, 0, buffer.length, null);
      if (read === 0) break;
      total += read;
      if (total > maxBytes) return null;
      chunks.push(Buffer.from(buffer.subarray(0, read)));
    }
    return Buffer.concat(chunks, total);
  } finally {
    closeSync(fd);
  }
}
