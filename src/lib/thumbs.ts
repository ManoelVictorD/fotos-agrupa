// Fotos Agrupa — miniaturas e recortes de rosto (canvas, tudo local).
//
// A miniatura (320px) e o recorte do rosto (160px) são gerados no aparelho
// a partir dos bytes da foto — nunca saem da máquina e vivem dentro do
// cofre criptografado, junto com o resto da biblioteca.

import type { FaceBox } from './types';

/** Carrega uma imagem a partir de uma data URL (rejeita URL externa). */
export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (!dataUrl.startsWith('data:image/')) {
      reject(new Error('Só data URLs de imagem são aceitas.'));
      return;
    }
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível decodificar a imagem.'));
    img.src = dataUrl;
  });
}

/** Gera uma miniatura JPEG (lado maior = maxSize) como data URL. */
export function makeThumbnail(img: HTMLImageElement | HTMLCanvasElement, maxSize = 320): string {
  const width = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const height = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.72);
}

/** Recorta o rosto (com margem de 25%) como data URL quadrada. */
export function cropFace(img: HTMLImageElement | HTMLCanvasElement, box: FaceBox, size = 160): string {
  const width = img instanceof HTMLImageElement ? img.naturalWidth : img.width;
  const height = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
  const padX = box.width * 0.25;
  const padY = box.height * 0.25;
  const sx = Math.max(0, box.x - padX);
  const sy = Math.max(0, box.y - padY);
  const sw = Math.min(width - sx, box.width + padX * 2);
  const sh = Math.min(height - sy, box.height + padY * 2);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível.');
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.8);
}

/** srcset honesto da miniatura (ESP-15): so declara largura que existe.
 *  Sem a miniatura pequena (biblioteca antiga), devolve undefined e a
 *  tela usa apenas o src de 320px. */
export function thumbSrcSet(photo: { thumb: string; thumbPequena?: string }): string | undefined {
  if (!photo.thumbPequena || photo.thumbPequena === photo.thumb) return undefined;
  return `${photo.thumbPequena} 160w, ${photo.thumb} 320w`;
}

/** sizes das grades de miniatura (ESP-15): larguras reais geradas. */
// design-lint-allow: sizes de imagem responsiva declara a largura real da miniatura, nao espacamento de layout
export const THUMB_SIZES = '(max-width: 640px) 160px, 320px';
