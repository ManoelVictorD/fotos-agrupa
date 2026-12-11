// Testes do cofre do Electron (electron/vault.ts) com safeStorage falso.
// @vitest-environment node

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (plain: string) => Buffer.from(`enc:${plain}`, 'utf8'),
    decryptString: (buf: Buffer) => {
      const text = buf.toString('utf8');
      if (!text.startsWith('enc:')) throw new Error('não cifrado pelo fake');
      return text.slice(4);
    },
  },
}));

import { mkdtempSync, existsSync, readFileSync, rmSync, statSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearVault, loadVault, saveVault, vaultInfo } from '../../../electron/vault';

let userData: string;

beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), 'fa-vault-'));
});

afterEach(() => {
  rmSync(userData, { recursive: true, force: true });
});

describe('vault (safeStorage disponível)', () => {
  it('salva e carrega o conteúdo cifrado', () => {
    const info = saveVault(userData, JSON.stringify({ segredo: 'teste-123' }));
    expect(info.exists).toBe(true);
    expect(info.keyStorage).toBe('safe-storage');
    expect(loadVault(userData)).toBe(JSON.stringify({ segredo: 'teste-123' }));
  });

  it('o arquivo do cofre NÃO contém o texto em claro', () => {
    saveVault(userData, JSON.stringify({ segredo: 'teste-123-secreto' }));
    const raw = readFileSync(join(userData, 'fotos-agrupa.vault'), 'utf8');
    expect(raw).not.toContain('teste-123-secreto');
    expect(raw).not.toContain('segredo');
  });

  it('devolve null quando não há cofre', () => {
    expect(loadVault(userData)).toBeNull();
    expect(vaultInfo(userData).exists).toBe(false);
  });

  it('deteta adulteração (tag GCM inválida)', () => {
    saveVault(userData, '{"a":1}');
    const path = join(userData, 'fotos-agrupa.vault');
    const raw = readFileSync(path, 'utf8');
    const tampered = raw.slice(0, -4) + 'AAAA';
    writeFileSync(path, tampered);
    expect(() => loadVault(userData)).toThrow();
  });

  it('apagar o cofre remove arquivo e chave', () => {
    saveVault(userData, '{"a":1}');
    expect(existsSync(join(userData, 'fotos-agrupa.vault'))).toBe(true);
    clearVault(userData);
    expect(existsSync(join(userData, 'fotos-agrupa.vault'))).toBe(false);
    expect(loadVault(userData)).toBeNull();
  });

  it('o cofre tem permissão restrita (0600)', () => {
    saveVault(userData, '{"a":1}');
    const mode = statSync(join(userData, 'fotos-agrupa.vault')).mode & 0o777;
    expect(mode).toBe(0o600);
  });

  it('a escrita é atômica: nenhum temporário fica para trás', () => {
    // Passada 4: o save grava num .tmp e renomeia por cima — depois do
    // save (inclusive do segundo, por cima do primeiro) não pode restar
    // temporário no diretório, e o cofre continua legível.
    saveVault(userData, '{"a":1}');
    saveVault(userData, '{"a":2}');
    const arquivos = readdirSync(userData);
    expect(arquivos.filter((f) => f.includes('.tmp-'))).toEqual([]);
    expect(loadVault(userData)).toBe('{"a":2}');
    // A chave cifrada também é escrita atomicamente e nasce 0600.
    const keyMode = statSync(join(userData, '.fotos-agrupa-key.enc')).mode & 0o777;
    expect(keyMode).toBe(0o600);
  });
});
