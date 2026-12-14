// Testes da exportação em ZIP (exportZip.ts) — nomes sanitizados, sem
// caminho dentro do ZIP, sem duplicata de arquivo.

import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { buildGroupZip } from '../exportZip';
import { emptyLibrary, type LibraryState, type PhotoRecord } from '../types';

function makeState(): LibraryState {
  const state = emptyLibrary('teste');
  state.photos = [
    {
      id: 'p1', path: '/a.jpg', name: 'foto.jpg', size: 3, modifiedAt: 0, width: 10, height: 10,
      faces: [{ key: 'p1:0', box: { x: 0, y: 0, width: 1, height: 1 }, descriptor: [], score: 1 }],
      thumb: '', ignored: false,
    },
    {
      id: 'p2', path: '/b.jpg', name: 'foto.jpg', size: 3, modifiedAt: 0, width: 10, height: 10,
      faces: [{ key: 'p2:0', box: { x: 0, y: 0, width: 1, height: 1 }, descriptor: [], score: 1 }],
      thumb: '', ignored: false,
    },
    {
      id: 'p3', path: '/c.jpg', name: 'ignorada.jpg', size: 3, modifiedAt: 0, width: 10, height: 10,
      faces: [{ key: 'p3:0', box: { x: 0, y: 0, width: 1, height: 1 }, descriptor: [], score: 1 }],
      thumb: '', ignored: true,
    },
  ];
  state.groups = [
    { id: 'g1', name: 'Lúcia/Silva', faceKeys: ['p1:0', 'p2:0', 'p3:0'], coverFaceKey: 'p1:0', createdAt: 1 },
  ];
  return state;
}

const readPhoto = async (photo: PhotoRecord) => {
  const data = new TextEncoder().encode(`bytes-de-${photo.id}`);
  return { name: photo.name, data };
};

describe('buildGroupZip', () => {
  it('monta o ZIP na pasta com o nome sanitizado', async () => {
    const zip = await buildGroupZip(makeState(), 'g1', readPhoto);
    expect(zip).not.toBeNull();
    expect(zip!.fileName).toBe('Lúcia-Silva.zip');
    const loaded = await JSZip.loadAsync(zip!.bytes);
    const names = Object.keys(loaded.files).sort();
    expect(names).toEqual(['Lúcia-Silva/', 'Lúcia-Silva/foto-2.jpg', 'Lúcia-Silva/foto.jpg']);
    const content = await loaded.file('Lúcia-Silva/foto.jpg')!.async('string');
    expect(content).toBe('bytes-de-p1');
  });

  it('não inclui foto ignorada', async () => {
    const zip = await buildGroupZip(makeState(), 'g1', readPhoto);
    const loaded = await JSZip.loadAsync(zip!.bytes);
    expect(Object.keys(loaded.files)).not.toContain('Lúcia-Silva/ignorada.jpg');
  });

  it('devolve null para grupo inexistente ou sem foto legível', async () => {
    expect(await buildGroupZip(makeState(), 'inexistente', readPhoto)).toBeNull();
    const empty = await buildGroupZip(makeState(), 'g1', async () => null);
    expect(empty).toBeNull();
  });

  it('usa "sem-nome" quando a pessoa não tem nome', async () => {
    const state = makeState();
    state.groups[0].name = null;
    const zip = await buildGroupZip(state, 'g1', readPhoto);
    expect(zip!.fileName).toBe('sem-nome.zip');
  });
});

describe('buildGroupZip — teto de memória (auditoria 12/12)', () => {
  it('rejeita grupo acima do teto em vez de estourar a memória', async () => {
    await expect(buildGroupZip(makeState(), 'g1', readPhoto, 10)).rejects.toThrow(/256 MB/);
  });
});

describe('EXIF/GPS na exportação (auditoria 14/12)', () => {
  // JPEG sintético: SOI + APP0(JFIF) + APP1(Exif com "GPS") + COM + SOS + dados + EOI.
  function jpegComExif(): Uint8Array {
    const seg = (marker: number, payload: string) => {
      const body = new TextEncoder().encode(payload);
      const out = new Uint8Array(4 + body.byteLength);
      out[0] = 0xff;
      out[1] = marker;
      const len = body.byteLength + 2;
      out[2] = len >> 8;
      out[3] = len & 0xff;
      out.set(body, 4);
      return out;
    };
    const partes = [
      new Uint8Array([0xff, 0xd8]),
      seg(0xe0, 'JFIF\0'),
      seg(0xe1, 'Exif\0\0GPS:-19.9167,-43.9345'),
      seg(0xfe, 'comentario com localizacao'),
      new Uint8Array([0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 0x3f, 0x00]),
      new TextEncoder().encode('dados-da-imagem'),
      new Uint8Array([0xff, 0xd9]),
    ];
    const total = partes.reduce((n, p) => n + p.byteLength, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const p of partes) {
      out.set(p, offset);
      offset += p.byteLength;
    }
    return out;
  }

  it('remove APP1/EXIF e COM preservando a imagem', async () => {
    const { stripImageMetadata } = await import('../exportZip');
    const original = jpegComExif();
    const result = stripImageMetadata(original);
    expect(result.format).toBe('jpeg');
    expect(result.stripped).toBe(true);
    const texto = new TextDecoder('latin1').decode(result.data);
    expect(texto).not.toContain('Exif');
    expect(texto).not.toContain('GPS');
    expect(texto).not.toContain('localizacao');
    expect(texto).toContain('JFIF');
    expect(texto).toContain('dados-da-imagem');
    expect(result.data[0]).toBe(0xff);
    expect(result.data[1]).toBe(0xd8);
  });

  it('exportação remove EXIF por padrão e mantém só com opção explícita', async () => {
    const state = makeState();
    const ler = async () => ({ name: 'foto.jpg', data: jpegComExif() });
    const padrao = await buildGroupZip(state, 'g1', ler);
    expect(padrao!.metadataStripped).toBe(2);
    const loaded = await JSZip.loadAsync(padrao!.bytes);
    const foto = await loaded.file('Lúcia-Silva/foto.jpg')!.async('uint8array');
    expect(new TextDecoder('latin1').decode(foto)).not.toContain('GPS');

    const manter = await buildGroupZip(state, 'g1', ler, undefined, { stripMetadata: false });
    expect(manter!.metadataStripped).toBe(0);
    const loaded2 = await JSZip.loadAsync(manter!.bytes);
    const foto2 = await loaded2.file('Lúcia-Silva/foto.jpg')!.async('uint8array');
    expect(new TextDecoder('latin1').decode(foto2)).toContain('GPS');
  });

  it('JPEG malformado falha fechado em vez de exportar com metadado', async () => {
    const { stripImageMetadata } = await import('../exportZip');
    const quebrado = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0x45, 0x78]);
    expect(() => stripImageMetadata(quebrado)).toThrow(/malformado/);
  });

  it('remove eXIf/tEXt do PNG e EXIF/XMP do WebP', async () => {
    const { stripImageMetadata } = await import('../exportZip');
    const chunkPng = (type: string, payload: string) => {
      const body = new TextEncoder().encode(payload);
      const out = new Uint8Array(12 + body.byteLength);
      new DataView(out.buffer).setUint32(0, body.byteLength);
      out.set(new TextEncoder().encode(type), 4);
      out.set(body, 8);
      return out;
    };
    const pngPartes = [
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunkPng('IHDR', 'cabecalho'),
      chunkPng('eXIf', 'GPS-aqui'),
      chunkPng('tEXt', 'Author=alguem'),
      chunkPng('IDAT', 'pixels'),
      chunkPng('IEND', ''),
    ];
    const png = new Uint8Array(pngPartes.reduce((n, p) => n + p.byteLength, 0));
    let off = 0;
    for (const p of pngPartes) {
      png.set(p, off);
      off += p.byteLength;
    }
    const pngLimpo = stripImageMetadata(png);
    const pngTexto = new TextDecoder('latin1').decode(pngLimpo.data);
    expect(pngTexto).not.toContain('GPS-aqui');
    expect(pngTexto).not.toContain('Author');
    expect(pngTexto).toContain('pixels');

    const chunkWebp = (type: string, payload: string) => {
      const body = new TextEncoder().encode(payload);
      const out = new Uint8Array(8 + body.byteLength + (body.byteLength % 2));
      out.set(new TextEncoder().encode(type), 0);
      new DataView(out.buffer).setUint32(4, body.byteLength, true);
      out.set(body, 8);
      return out;
    };
    const webpCorpo = [chunkWebp('VP8 ', 'pixels'), chunkWebp('EXIF', 'GPS-webp')];
    const webp = new Uint8Array(12 + webpCorpo.reduce((n, p) => n + p.byteLength, 0));
    webp.set(new TextEncoder().encode('RIFF'), 0);
    new DataView(webp.buffer).setUint32(4, webp.byteLength - 8, true);
    webp.set(new TextEncoder().encode('WEBP'), 8);
    off = 12;
    for (const p of webpCorpo) {
      webp.set(p, off);
      off += p.byteLength;
    }
    const webpLimpo = stripImageMetadata(webp);
    expect(new TextDecoder('latin1').decode(webpLimpo.data)).not.toContain('GPS-webp');
    expect(new DataView(webpLimpo.data.buffer).getUint32(4, true)).toBe(
      webpLimpo.data.byteLength - 8,
    );
  });
});
