// Testes de validação de entrada (validate.ts) — baseline A9/D2.

import { describe, expect, it } from 'vitest';
import {
  baseName,
  isAllowedImageFile,
  isValidLibraryState,
  isValidPersonName,
  isValidThreshold,
  sanitizeExportName,
} from '../validate';

describe('isValidPersonName', () => {
  it('aceita nome comum', () => {
    expect(isValidPersonName('Lúcia')).toBe(true);
    expect(isValidPersonName('Maria da Silva')).toBe(true);
    expect(isValidPersonName('João-Pedro')).toBe(true);
  });

  it('rejeita vazio, só-espaço e longo demais', () => {
    expect(isValidPersonName('')).toBe(false);
    expect(isValidPersonName('   ')).toBe(false);
    expect(isValidPersonName('a'.repeat(61))).toBe(false);
  });

  it('rejeita separador de caminho e controle', () => {
    expect(isValidPersonName('../etc')).toBe(false);
    expect(isValidPersonName('a/b')).toBe(false);
    expect(isValidPersonName('a\\b')).toBe(false);
    expect(isValidPersonName('a\u0007b')).toBe(false);
    expect(isValidPersonName('.')).toBe(false);
    expect(isValidPersonName('..')).toBe(false);
  });
});

describe('sanitizeExportName', () => {
  it('troca caracteres perigosos por hífen', () => {
    expect(sanitizeExportName('Lúcia/Silva')).toBe('Lúcia-Silva');
    expect(sanitizeExportName('a:b*c?d"e<f>g|h\\i')).toBe('a-b-c-d-e-f-g-h-i');
  });

  it('nunca devolve vazio nem caminho', () => {
    expect(sanitizeExportName('...')).toBe('sem-nome');
    expect(sanitizeExportName('   ')).toBe('sem-nome');
    expect(sanitizeExportName('../../etc')).not.toContain('/');
  });

  it('corta em 60 caracteres', () => {
    expect(sanitizeExportName('a'.repeat(100))).toHaveLength(60);
  });
});

describe('isAllowedImageFile', () => {
  it('aceita as extensões de imagem', () => {
    for (const name of ['foto.jpg', 'foto.JPEG', 'foto.png', 'foto.webp', 'foto.avif', 'foto.bmp']) {
      expect(isAllowedImageFile(name)).toBe(true);
    }
  });

  it('rejeita executável, script e documento', () => {
    for (const name of ['foto.exe', 'foto.html', 'foto.svg', 'foto.pdf', 'foto.jpg.exe', 'foto']) {
      expect(isAllowedImageFile(name)).toBe(false);
    }
  });
});

describe('baseName', () => {
  it('extrai o nome do arquivo de caminhos unix e windows', () => {
    expect(baseName('/a/b/foto.jpg')).toBe('foto.jpg');
    expect(baseName('C:\\Users\\x\\foto.jpg')).toBe('foto.jpg');
    expect(baseName('foto.jpg')).toBe('foto.jpg');
  });
});

describe('isValidThreshold', () => {
  it('aceita 0.3–0.8 e rejeita o resto', () => {
    expect(isValidThreshold(0.6)).toBe(true);
    expect(isValidThreshold(0.3)).toBe(true);
    expect(isValidThreshold(0.8)).toBe(true);
    expect(isValidThreshold(0.29)).toBe(false);
    expect(isValidThreshold(0.81)).toBe(false);
    expect(isValidThreshold(Number.NaN)).toBe(false);
    expect(isValidThreshold('0.6')).toBe(false);
    expect(isValidThreshold(undefined)).toBe(false);
  });
});

describe('isValidLibraryState', () => {
  it('aceita o formato válido e rejeita lixo', () => {
    expect(isValidLibraryState({ version: 1, photos: [], groups: [], ungroupedFaceKeys: [] })).toBe(true);
    expect(isValidLibraryState(null)).toBe(false);
    expect(isValidLibraryState({ version: 2, photos: [], groups: [], ungroupedFaceKeys: [] })).toBe(false);
    expect(isValidLibraryState({ version: 1, photos: 'x', groups: [], ungroupedFaceKeys: [] })).toBe(false);
    expect(isValidLibraryState('{"version":1}')).toBe(false);
  });
});

describe('isValidLibraryState — validação profunda (auditoria 12/12)', () => {
  const fotoValida = {
    id: 'abc', path: '/fotos/a.jpg', name: 'a.jpg', size: 10, modifiedAt: 1,
    width: 100, height: 100, thumb: '', ignored: false,
    faces: [{
      key: 'abc:0', box: { x: 0, y: 0, width: 10, height: 10 },
      descriptor: Array.from({ length: 128 }, () => 0.1), score: 0.9,
    }],
  };
  const grupoValido = { id: 'g1', name: 'Lúcia', faceKeys: ['abc:0'], coverFaceKey: 'abc:0', createdAt: 1 };
  const estado = (photos: unknown[], groups: unknown[] = [], ungroupedFaceKeys: unknown[] = []) => ({
    version: 1, rootLabel: 'pasta', scannedAt: 1, photos, groups, ungroupedFaceKeys,
  });

  it('aceita estado completo válido', () => {
    expect(isValidLibraryState(estado([fotoValida], [grupoValido]))).toBe(true);
  });

  it('rejeita photos:[null] e itens rasos (antes passava)', () => {
    expect(isValidLibraryState(estado([null]))).toBe(false);
    expect(isValidLibraryState(estado([{ id: 'x' }]))).toBe(false);
    expect(isValidLibraryState(estado([], [null]))).toBe(false);
    expect(isValidLibraryState(estado([], [], [null]))).toBe(false);
  });

  it('rejeita descriptor errado, score fora de 0–1 e id duplicado', () => {
    const ruim = { ...fotoValida, faces: [{ ...fotoValida.faces[0], descriptor: [1, 2, 3] }] };
    expect(isValidLibraryState(estado([ruim]))).toBe(false);
    const scoreRuim = { ...fotoValida, faces: [{ ...fotoValida.faces[0], score: 2 }] };
    expect(isValidLibraryState(estado([scoreRuim]))).toBe(false);
    expect(isValidLibraryState(estado([fotoValida, fotoValida]))).toBe(false);
  });
});
