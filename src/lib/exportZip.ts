// Fotos Agrupa — exportação de um grupo como ZIP (JSZip, tudo local).
//
// Copia as fotos de uma pessoa para pastas com o nome dela — o formato que
// qualquer pessoa entende ("fotos da Lúcia") — sem enviar nada para lugar
// nenhum. O ZIP é montado na memória e entregue ao processo main (Electron,
// que grava no disco) ou baixado direto (modo web).
//
// PRIVACIDADE (auditoria 14/12): por padrão os metadados EXIF/GPS são
// REMOVIDOS na exportação — compartilhar o ZIP não pode vazar a
// geolocalização que o app promete proteger. Manter os originais é opção
// explícita da pessoa (com aviso na tela). A remoção é estrutural, sem
// re-encodar a imagem: JPEG perde APP1 (EXIF/XMP), APP12/APP13 e COM;
// PNG perde eXIf/tEXt/zTXt/iTXt; WebP perde os chunks EXIF/XMP. Arquivo
// reconhecido mas malformado falha fechado (erro) em vez de exportar com
// metadado; formato desconhecido vai como está e é contado à parte.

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


export interface StripResult {
  data: Uint8Array;
  /** Verdadeiro se algum segmento/chunk de metadado foi removido. */
  stripped: boolean;
  format: 'jpeg' | 'png' | 'webp' | 'desconhecido';
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function stripJpeg(data: Uint8Array): StripResult {
  const parts: Uint8Array[] = [data.subarray(0, 2)]; // SOI
  let stripped = false;
  let i = 2;
  while (i < data.byteLength) {
    if (data[i] !== 0xff) throw new Error('JPEG malformado: exportação interrompida para não vazar metadados.');
    // Pula preenchimento 0xFF repetido antes do marcador.
    let j = i + 1;
    while (j < data.byteLength && data[j] === 0xff) j += 1;
    if (j >= data.byteLength) throw new Error('JPEG malformado: exportação interrompida para não vazar metadados.');
    const marker = data[j];
    if (marker === 0xda) {
      // SOS: daqui em diante é dado de imagem comprimido — copia verbatim.
      parts.push(data.subarray(i));
      return { data: concatBytes(parts), stripped, format: 'jpeg' };
    }
    if (marker === 0xd9) {
      parts.push(data.subarray(i, j + 1));
      return { data: concatBytes(parts), stripped, format: 'jpeg' };
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      parts.push(data.subarray(i, j + 1)); // marcador sem segmento
      i = j + 1;
      continue;
    }
    if (j + 3 > data.byteLength) throw new Error('JPEG malformado: exportação interrompida para não vazar metadados.');
    const length = (data[j + 1] << 8) | data[j + 2];
    if (length < 2 || j + 1 + length > data.byteLength) {
      throw new Error('JPEG malformado: exportação interrompida para não vazar metadados.');
    }
    // APP1=EXIF/XMP, APP12, APP13=Photoshop IRB, COM=comentário livre.
    const isMetadata = marker === 0xe1 || marker === 0xec || marker === 0xed || marker === 0xfe;
    if (isMetadata) {
      stripped = true;
    } else {
      parts.push(data.subarray(i, j + 1 + length));
    }
    i = j + 1 + length;
  }
  throw new Error('JPEG malformado: exportação interrompida para não vazar metadados.');
}

function stripPng(data: Uint8Array): StripResult {
  const parts: Uint8Array[] = [data.subarray(0, 8)]; // assinatura
  let stripped = false;
  let i = 8;
  const decoder = new TextDecoder('latin1');
  while (i < data.byteLength) {
    if (i + 12 > data.byteLength) throw new Error('PNG malformado: exportação interrompida para não vazar metadados.');
    const length = new DataView(data.buffer, data.byteOffset + i, 4).getUint32(0);
    const type = decoder.decode(data.subarray(i + 4, i + 8));
    const end = i + 12 + length;
    if (end > data.byteLength) throw new Error('PNG malformado: exportação interrompida para não vazar metadados.');
    if (type === 'eXIf' || type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
      stripped = true;
    } else {
      parts.push(data.subarray(i, end));
    }
    i = end;
    if (type === 'IEND') break;
  }
  return { data: concatBytes(parts), stripped, format: 'png' };
}

function stripWebp(data: Uint8Array): StripResult {
  const decoder = new TextDecoder('latin1');
  const parts: Uint8Array[] = [];
  let stripped = false;
  let i = 12; // "RIFF" + tamanho + "WEBP"
  while (i + 8 <= data.byteLength) {
    const type = decoder.decode(data.subarray(i, i + 4));
    const length = new DataView(data.buffer, data.byteOffset + i + 4, 4).getUint32(0, true);
    const end = i + 8 + length + (length % 2);
    if (end > data.byteLength) throw new Error('WebP malformado: exportação interrompida para não vazar metadados.');
    if (type === 'EXIF' || type === 'XMP ') {
      stripped = true;
    } else if (type === 'VP8X' && length >= 1) {
      const chunk = new Uint8Array(data.subarray(i, end));
      chunk[8] &= ~0x0c; // limpa os flags EXIF/XMP do cabeçalho estendido
      parts.push(chunk);
    } else {
      parts.push(data.subarray(i, end));
    }
    i = end;
  }
  const body = concatBytes(parts);
  const header = new Uint8Array(12);
  header.set(data.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, 4 + body.byteLength, true);
  return { data: concatBytes([header, body]), stripped, format: 'webp' };
}

/** Remove metadados EXIF/GPS/texto da imagem sem re-encodar (ver topo). */
export function stripImageMetadata(data: Uint8Array): StripResult {
  if (data.byteLength >= 2 && data[0] === 0xff && data[1] === 0xd8) return stripJpeg(data);
  if (
    data.byteLength >= 8 &&
    data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4e && data[3] === 0x47
  ) {
    return stripPng(data);
  }
  const decoder = new TextDecoder('latin1');
  if (
    data.byteLength >= 12 &&
    decoder.decode(data.subarray(0, 4)) === 'RIFF' &&
    decoder.decode(data.subarray(8, 12)) === 'WEBP'
  ) {
    return stripWebp(data);
  }
  return { data, stripped: false, format: 'desconhecido' };
}

export interface ExportOptions {
  /** Remover EXIF/GPS na exportação (padrão: true — privacidade). */
  stripMetadata?: boolean;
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
  options: ExportOptions = {},
): Promise<{
  fileName: string;
  bytes: Uint8Array;
  /** Fotos das quais metadados foram removidos. */
  metadataStripped: number;
  /** Fotos em formato não reconhecido (metadados não verificáveis). */
  metadataUnknown: number;
} | null> {
  const stripMetadata = options.stripMetadata ?? true;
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
  let metadataStripped = 0;
  let metadataUnknown = 0;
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
    let data = bytes.data;
    if (stripMetadata) {
      const result = stripImageMetadata(data);
      data = result.data;
      if (result.stripped) metadataStripped += 1;
      if (result.format === 'desconhecido') metadataUnknown += 1;
    }
    folder.file(fileName, data);
    added += 1;
  }
  if (added === 0) return null;
  const out = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { fileName: `${folderName}.zip`, bytes: out, metadataStripped, metadataUnknown };
}
