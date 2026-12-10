// Fotos Agrupa — recorte do rosto a partir da miniatura (tudo local).
//
// A capa de cada pessoa é o recorte do rosto na miniatura (320px) que já
// vive no cofre — nunca é preciso reler a foto original só para mostrar
// o cartão. A caixa do rosto vem em coordenadas da foto original e é
// reescalada para a miniatura.

import { useEffect, useState } from 'react';
import { cropFace } from '../lib/thumbs';
import type { PhotoRecord } from '../lib/types';

export function FaceCover({ photo, faceKey, className }: { photo: PhotoRecord; faceKey: string | null; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  // O recorte é assíncrono (carrega a miniatura e recorta num canvas).
  // O estado só muda dentro dos callbacks (onload/onerror) — nunca de
  // forma síncrona no corpo do efeito (react-hooks/set-state-in-effect).
  // A troca de rosto reinicia o componente via `key` no uso (PeopleGrid,
  // PersonView), então não há recorte velho visível.
  useEffect(() => {
    let alive = true;
    if (!faceKey) return;
    const face = photo.faces.find((f) => f.key === faceKey);
    if (!face) return;
    const img = new Image();
    img.onload = () => {
      if (!alive) return;
      const scale = img.naturalWidth / photo.width;
      try {
        setSrc(
          cropFace(img, {
            x: face.box.x * scale,
            y: face.box.y * scale,
            width: face.box.width * scale,
            height: face.box.height * scale,
          }),
        );
      } catch {
        setSrc(null);
      }
    };
    img.onerror = () => {
      if (alive) setSrc(null);
    };
    img.src = photo.thumb;
    return () => {
      alive = false;
    };
  }, [photo, faceKey]);

  if (!faceKey || !src) {
    return <div className={className ?? ''} aria-label="Sem rosto de capa"><span className="no-face">◍</span></div>;
  }
  return <img className={className} src={src} alt="Rosto da pessoa" />;
}
