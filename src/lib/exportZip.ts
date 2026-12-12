// Fotos Agrupa — exportação de um grupo como ZIP (JSZip, tudo local).
//
// Copia as fotos de uma pessoa para pastas com o nome dela — o formato que
// qualquer pessoa entende ("fotos da Lúcia") — sem enviar nada para lugar
// nenhum. O ZIP é montado na memória e entregue ao processo main (Electron,
// que grava no disco) ou baixado direto (modo web).

import JSZip from 'jszip';
import { sanitizeExportName } from './validate';
import type { LibraryState, PhotoRecord } from './types';

/** Teto do ZIP montado em memória (auditoria 12/12): sem teto, um grupo
 * com milhares de fotos de 50 MB estourava a memória do renderer. */
export const MAX_EXPORT_TOTAL_BYTES = 256 * 1024 * 1024;

export interface PhotoBytes {
  name: string;
  /** Bytes originais do arquivo. */
  data: Uint8Array;
}

/**
 * Monta o ZIP de um grupo: `nome-da-pessoa/foto-001.jpg`, ... Os nomes de
 * arquivo dentro do ZIP nunca contêm caminho (sanitizados) e arquivos
 * duplicados ganham sufixo numérico.
 */
export async function buildGroupZip(
  state: LibraryState,
  groupId: string,
  readPhoto: (photo: PhotoRecord) => Promise<PhotoBytes | null>,
  maxTotalBytes: number = MAX_EXPORT_TOTAL_BYTES,
): Promise<{ fileName: string; bytes: Uint8Array } | null> {
  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return null;
  const folderName = sanitizeExportName(group.name ?? 'sem-nome');
  const zip = new JSZip();
  const folder = zip.folder(folderName);
  if (!folder) return null;

  const photoIds = [...new Set(group.faceKeys.map((key) => key.split(':')[0]))];
  const usedNames = new Set<string>();
  let added = 0;
  let totalBytes = 0;
  for (const photoId of photoIds) {
    const photo = state.photos.find((p) => p.id === photoId);
    if (!photo || photo.ignored) continue;
    const bytes = await readPhoto(photo);
    if (!bytes) continue;
    totalBytes += bytes.data.byteLength;
    if (totalBytes > maxTotalBytes) {
      throw new Error(
        'O grupo é grande demais para exportar de uma vez (limite de 256 MB). Exporte em partes menores.',
      );
    }
    let fileName = sanitizeExportName(photo.name);
    if (usedNames.has(fileName)) {
      const dot = fileName.lastIndexOf('.');
      const stem = dot > 0 ? fileName.slice(0, dot) : fileName;
      const ext = dot > 0 ? fileName.slice(dot) : '';
      let n = 2;
      while (usedNames.has(`${stem}-${n}${ext}`)) n += 1;
      fileName = `${stem}-${n}${ext}`;
    }
    usedNames.add(fileName);
    folder.file(fileName, bytes.data);
    added += 1;
  }
  if (added === 0) return null;
  const out = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { fileName: `${folderName}.zip`, bytes: out };
}
