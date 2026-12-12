// Testes do processo main — segurança de caminhos (electron/paths.ts).
// @vitest-environment node

import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isAllowedImagePath, isPathInsideRoot, readFileWithCap, resolveSafePath, resolveStaticFile } from '../../../electron/paths';

let root: string;
let outside: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'fa-root-'));
  outside = mkdtempSync(join(tmpdir(), 'fa-out-'));
  writeFileSync(join(root, 'foto.jpg'), 'fake');
  writeFileSync(join(outside, 'secreto.jpg'), 'fake');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe('isPathInsideRoot', () => {
  it('aceita arquivo dentro da raiz', () => {
    expect(isPathInsideRoot(root, join(root, 'foto.jpg'))).toBe(true);
  });

  it('rejeita arquivo fora da raiz', () => {
    expect(isPathInsideRoot(root, join(outside, 'secreto.jpg'))).toBe(false);
  });

  it('rejeita `..` que escapa da raiz', () => {
    expect(isPathInsideRoot(root, join(root, '..', 'fora.jpg'))).toBe(false);
  });

  it('rejeita symlink que aponta para fora da raiz (D2)', () => {
    const link = join(root, 'atalho.jpg');
    symlinkSync(join(outside, 'secreto.jpg'), link);
    expect(isPathInsideRoot(root, link)).toBe(false);
  });

  it('aceita symlink que aponta para dentro da raiz', () => {
    const link = join(root, 'atalho-interno.jpg');
    symlinkSync(join(root, 'foto.jpg'), link);
    expect(isPathInsideRoot(root, link)).toBe(true);
  });
});

describe('isAllowedImagePath', () => {
  it('aceita imagem e rejeita executável', () => {
    expect(isAllowedImagePath(join(root, 'foto.JPG'))).toBe(true);
    expect(isAllowedImagePath(join(root, 'foto.png'))).toBe(true);
    expect(isAllowedImagePath(join(root, 'foto.exe'))).toBe(false);
    expect(isAllowedImagePath(join(root, 'foto.jpg.exe'))).toBe(false);
  });
});

describe('resolveSafePath', () => {
  it('resolve arquivo aprovado e devolve o caminho real', () => {
    const resolved = resolveSafePath([root], join(root, 'foto.jpg'));
    expect(resolved).toBe(join(root, 'foto.jpg'));
  });

  it('devolve null para arquivo fora das raízes ou inexistente', () => {
    expect(resolveSafePath([root], join(outside, 'secreto.jpg'))).toBeNull();
    expect(resolveSafePath([root], join(root, 'inexistente.jpg'))).toBeNull();
    expect(resolveSafePath([root], join(root, '..', 'etc', 'passwd'))).toBeNull();
  });
});

// Regressões da auditoria 12/12 — protocolo fotosapp:// sem checagem de
// prefixo lia arquivo fora do dist (bloqueante).
describe('resolveStaticFile (protocolo local)', () => {
  const EXT = ['.html', '.js', '.json', '.bin', '.jpg'];

  it('serve arquivo dentro da raiz', () => {
    writeFileSync(join(root, 'index.html'), '<html></html>');
    expect(resolveStaticFile(root, '/index.html', EXT)).toBe(join(root, 'index.html'));
  });

  it('rejeita ../ que escapa da raiz (o caso %2e%2e%2f já decodificado)', () => {
    writeFileSync(join(outside, 'chave-vault.txt'), 'segredo');
    expect(resolveStaticFile(root, '/../chave-vault.txt', EXT)).toBeNull();
    expect(resolveStaticFile(root, '/sub/../../chave-vault.txt', EXT)).toBeNull();
  });

  it('rejeita pasta irmã com prefixo parecido e symlink para fora', () => {
    symlinkSync(join(outside, 'secreto.jpg'), join(root, 'atalho.jpg'));
    expect(resolveStaticFile(root, '/atalho.jpg', EXT)).toBeNull();
  });

  it('rejeita diretório e extensão fora da allowlist', () => {
    mkdirSync(join(root, 'pasta.html'));
    writeFileSync(join(root, 'segredo.txt'), 'x');
    expect(resolveStaticFile(root, '/pasta.html', EXT)).toBeNull();
    expect(resolveStaticFile(root, '/segredo.txt', EXT)).toBeNull();
    expect(resolveStaticFile(root, '/', EXT)).toBeNull();
  });
});

describe('readFileWithCap', () => {
  it('lê até o teto e rejeita acima dele sem alocar tudo', () => {
    writeFileSync(join(root, 'pequena.jpg'), Buffer.alloc(100, 7));
    expect(readFileWithCap(join(root, 'pequena.jpg'), 100)).toHaveLength(100);
    expect(readFileWithCap(join(root, 'pequena.jpg'), 99)).toBeNull();
  });

  it('rejeita diretório', () => {
    mkdirSync(join(root, 'dir.jpg'));
    expect(readFileWithCap(join(root, 'dir.jpg'), 1000)).toBeNull();
  });
});
