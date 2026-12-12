// Testes do escaneador de pastas (electron/scanner.ts).
// @vitest-environment node

import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanFolder } from '../../../electron/scanner';

let root: string;
let outside: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'fa-scan-'));
  outside = mkdtempSync(join(tmpdir(), 'fa-scan-out-'));
  writeFileSync(join(root, 'foto1.jpg'), Buffer.alloc(100, 1));
  writeFileSync(join(root, 'foto2.PNG'), Buffer.alloc(200, 2));
  writeFileSync(join(root, 'documento.pdf'), Buffer.alloc(50, 3));
  mkdirSync(join(root, 'sub'));
  writeFileSync(join(root, 'sub', 'foto3.webp'), Buffer.alloc(300, 4));
  mkdirSync(join(root, '.oculta'));
  writeFileSync(join(root, '.oculta', 'foto4.jpg'), Buffer.alloc(100, 5));
  writeFileSync(join(outside, 'fora.jpg'), Buffer.alloc(100, 6));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe('scanFolder', () => {
  it('encontra as imagens, ignora o resto e não entra em pasta oculta', () => {
    const result = scanFolder(root);
    const names = result.photos.map((p) => p.name).sort();
    expect(names).toEqual(['foto1.jpg', 'foto2.PNG', 'foto3.webp']);
    expect(result.skippedOther).toBeGreaterThanOrEqual(1); // o PDF
  });

  it('calcula o hash SHA-256 de cada foto', () => {
    const result = scanFolder(root);
    for (const photo of result.photos) {
      expect(photo.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    const hashes = new Set(result.photos.map((p) => p.sha256));
    expect(hashes.size).toBe(result.photos.length);
  });

  it('não segue symlink que escapa da raiz (D2)', () => {
    symlinkSync(join(outside, 'fora.jpg'), join(root, 'atalho.jpg'));
    const result = scanFolder(root);
    expect(result.photos.map((p) => p.name)).not.toContain('atalho.jpg');
    expect(result.photos.map((p) => p.name)).not.toContain('fora.jpg');
  });

  it('segue symlink interno à raiz', () => {
    symlinkSync(join(root, 'foto1.jpg'), join(root, 'atalho-interno.jpg'));
    const result = scanFolder(root);
    expect(result.photos.map((p) => p.name)).toContain('atalho-interno.jpg');
  });

  it('rejeita pasta inexistente', () => {
    expect(() => scanFolder(join(root, 'nao-existe'))).toThrow();
  });

  it('ordena as fotos por caminho', () => {
    const result = scanFolder(root);
    const paths = result.photos.map((p) => p.path);
    const sorted = [...paths].sort((a, b) => a.localeCompare(b));
    expect(paths).toEqual(sorted);
  });
});

describe('scanFolder — ciclo de symlink (auditoria 12/12)', () => {
  it('symlink de pasta para ancestral não duplica nem entra em ciclo', () => {
    mkdirSync(join(root, 'a'));
    writeFileSync(join(root, 'a', 'foto-a.jpg'), Buffer.alloc(10, 9));
    symlinkSync(root, join(root, 'a', 'volta'));
    symlinkSync(join(root, 'a'), join(root, 'atalho-a'));
    const result = scanFolder(root);
    const names = result.photos.map((p) => p.name).sort();
    expect(names).toEqual(['foto-a.jpg', 'foto1.jpg', 'foto2.PNG', 'foto3.webp']);
  });
});
