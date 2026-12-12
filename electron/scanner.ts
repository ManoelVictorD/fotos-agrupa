// Fotos Agrupa — escaneamento de pastas no processo main (baseline D2/A20).
//
// Varre a pasta escolhida pelo usuário procurando imagens, com tetos duros:
// profundidade máxima, número máximo de fotos, tamanho máximo por arquivo,
// sem seguir symlink que escape da raiz, sem pastas ocultas. O conteúdo das
// fotos NUNCA é lido aqui — só a lista de caminhos + metadados (tamanho,
// modificação) e o hash SHA-256, que o renderer usa como identidade estável.

import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, openSync, readdirSync, readSync, realpathSync } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  MAX_FILE_SIZE_BYTES,
  MAX_PHOTOS_PER_SCAN,
  MAX_SCAN_DEPTH,
} from '../src/lib/types';

export interface ScannedPhoto {
  path: string;
  name: string;
  size: number;
  modifiedAt: number;
  sha256: string;
}

export interface ScanResult {
  root: string;
  photos: ScannedPhoto[];
  skippedTooLarge: number;
  skippedOther: number;
  truncated: boolean;
}

/**
 * SHA-256 em blocos de 1 MiB com teto (auditoria 12/12): antes o arquivo
 * inteiro era lido para a memória antes de qualquer conferência de
 * tamanho — um arquivo gigante (ou que cresce durante a leitura) estourava
 * a memória. Agora a leitura para assim que passa do teto de 50 MB.
 */
function sha256File(path: string): string {
  const hash = createHash('sha256');
  const fd = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(1024 * 1024);
    let total = 0;
    for (;;) {
      const read = readSync(fd, buffer, 0, buffer.length, null);
      if (read === 0) break;
      total += read;
      if (total > MAX_FILE_SIZE_BYTES) throw new Error('Foto maior que o limite de 50 MB.');
      hash.update(buffer.subarray(0, read));
    }
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

export function scanFolder(rootInput: string): ScanResult {
  const root = resolve(rootInput);
  if (!existsSync(root) || !lstatSync(root).isDirectory()) {
    throw new Error('A pasta escolhida não existe ou não é uma pasta.');
  }
  const realRoot = realpathSync(root);
  const prefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
  const photos: ScannedPhoto[] = [];
  // Diretórios reais já visitados (auditoria 12/12): symlink de pasta
  // apontando para um ancestral criava ciclo e duplicava as fotos até o
  // teto de profundidade. Cada diretório real entra uma vez só.
  const visitedDirs = new Set<string>([realRoot]);
  let skippedTooLarge = 0;
  let skippedOther = 0;
  let truncated = false;

  const walk = (dir: string, depth: number): void => {
    if (photos.length >= MAX_PHOTOS_PER_SCAN) {
      truncated = true;
      return;
    }
    if (depth > MAX_SCAN_DEPTH) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      skippedOther += 1;
      return;
    }
    for (const entry of entries) {
      if (photos.length >= MAX_PHOTOS_PER_SCAN) {
        truncated = true;
        return;
      }
      // Pastas ocultas (começam com ponto) não são varridas.
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      let stat;
      try {
        stat = lstatSync(full);
      } catch {
        skippedOther += 1;
        continue;
      }
      // Symlink: só segue se o destino real ficar dentro da raiz.
      if (stat.isSymbolicLink()) {
        let real: string;
        try {
          real = realpathSync(full);
        } catch {
          skippedOther += 1;
          continue;
        }
        if (real !== realRoot && !real.startsWith(prefix)) {
          skippedOther += 1;
          continue;
        }
        try {
          stat = lstatSync(real);
        } catch {
          skippedOther += 1;
          continue;
        }
      }
      if (stat.isDirectory()) {
        let realDir: string;
        try {
          realDir = realpathSync(full);
        } catch {
          skippedOther += 1;
          continue;
        }
        if (visitedDirs.has(realDir)) {
          skippedOther += 1;
          continue;
        }
        visitedDirs.add(realDir);
        walk(full, depth + 1);
      } else if (stat.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (!(ALLOWED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
          skippedOther += 1;
          continue;
        }
        if (stat.size > MAX_FILE_SIZE_BYTES) {
          skippedTooLarge += 1;
          continue;
        }
        try {
          photos.push({
            path: realpathSync(full),
            name: basename(full),
            size: stat.size,
            modifiedAt: stat.mtimeMs,
            sha256: sha256File(full),
          });
        } catch {
          skippedOther += 1;
        }
      }
    }
  };

  walk(realRoot, 0);
  photos.sort((a, b) => a.path.localeCompare(b.path));
  return { root: realRoot, photos, skippedTooLarge, skippedOther, truncated };
}
