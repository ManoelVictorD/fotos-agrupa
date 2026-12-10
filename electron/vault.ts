// Fotos Agrupa — cofre local do app Electron (baseline D4).
//
// A biblioteca (caminhos, hashes, embeddings, nomes, miniaturas) é cifrada
// com AES-256-GCM e guardada em `userData/fotos-agrupa.vault`. A chave de
// 256 bits vive no cofre do sistema operacional via `safeStorage`
// (DPAPI no Windows, Keychain no macOS, libsecret no Linux). Quando o
// `safeStorage` não está disponível (ex.: Linux sem serviço de segredos),
// a chave é gerada e guardada num arquivo com permissão 0600 dentro de
// `userData` — proteção por permissão de arquivo, documentada no
// THREAT-MODEL.md como limitação conhecida (nunca em texto claro no repo
// e nunca junto de dado que identifique o usuário fora da máquina).

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { safeStorage } from 'electron';

const VAULT_FILE = 'fotos-agrupa.vault';
const KEY_FILE = '.fotos-agrupa-key';
const ENCRYPTED_KEY_FILE = '.fotos-agrupa-key.enc';

export interface VaultInfo {
  /** Como a chave está guardada: cofre do SO ou arquivo 0600 (fallback). */
  keyStorage: 'safe-storage' | 'file-0600';
  exists: boolean;
}

// Sem `existsSync` + uso do arquivo (TOCTOU — CodeQL js/file-system-race
// #8/#9, auditoria dupla 10/12/2026): a tentativa de ler/apagar É a
// verificação — ENOENT significa "ainda não existe" e qualquer outro erro
// propaga. O comportamento é o mesmo de antes (ler a chave existente ou
// criar uma nova; migrar apagando a chave antiga), sem a janela em que o
// arquivo poderia mudar entre o check e o uso.
function getOrCreateKey(userDataPath: string): { key: Buffer; storage: 'safe-storage' | 'file-0600' } {
  const encPath = join(userDataPath, ENCRYPTED_KEY_FILE);
  const rawPath = join(userDataPath, KEY_FILE);
  if (safeStorage.isEncryptionAvailable()) {
    try {
      const decrypted = safeStorage.decryptString(readFileSync(encPath));
      if (!decrypted) throw new Error('Não foi possível decifrar a chave do cofre.');
      return { key: Buffer.from(decrypted, 'base64'), storage: 'safe-storage' };
    } catch (err) {
      // ENOENT = ainda não há chave cifrada: criar uma nova abaixo.
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
    const key = randomBytes(32);
    writeFileSync(encPath, safeStorage.encryptString(key.toString('base64')));
    chmodSync(encPath, 0o600);
    // Migração: apaga chave antiga em arquivo, se existir (ENOENT = já não existe).
    try {
      unlinkSync(rawPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
    return { key, storage: 'safe-storage' };
  }
  try {
    return { key: readFileSync(rawPath), storage: 'file-0600' };
  } catch (err) {
    // ENOENT = ainda não há chave em arquivo: criar uma nova abaixo.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  const key = randomBytes(32);
  writeFileSync(rawPath, key);
  chmodSync(rawPath, 0o600);
  return { key, storage: 'file-0600' };
}

export function vaultPath(userDataPath: string): string {
  return join(userDataPath, VAULT_FILE);
}

export function vaultInfo(userDataPath: string): VaultInfo {
  const keyStorage = safeStorage.isEncryptionAvailable() ? 'safe-storage' : 'file-0600';
  return { keyStorage, exists: existsSync(vaultPath(userDataPath)) };
}

/** Cifra e grava a biblioteca (JSON) no cofre. */
export function saveVault(userDataPath: string, plaintextJson: string): VaultInfo {
  mkdirSync(userDataPath, { recursive: true });
  const { key, storage } = getOrCreateKey(userDataPath);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const cipherText = Buffer.concat([cipher.update(plaintextJson, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const payload = Buffer.concat([iv, tag, cipherText]).toString('base64');
  const path = vaultPath(userDataPath);
  writeFileSync(path, payload, 'utf8');
  chmodSync(path, 0o600);
  return { keyStorage: storage, exists: true };
}

/** Lê e decifra o cofre. Devolve null se não existir. */
export function loadVault(userDataPath: string): string | null {
  const path = vaultPath(userDataPath);
  let raw: string;
  try {
    // A tentativa de ler É a verificação (sem existsSync + leitura —
    // mesma classe de TOCTOU do #8/#9): ENOENT = ainda não há cofre.
    raw = readFileSync(path, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    return null;
  }
  const { key } = getOrCreateKey(userDataPath);
  const payload = Buffer.from(raw, 'base64');
  if (payload.length < 28) throw new Error('Cofre corrompido (curto demais).');
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const cipherText = payload.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv, {
    // O formato do cofre fixa a tag em 16 bytes (bytes 12–28 do payload):
    // exigir o comprimento impede que uma tag mais curta seja aceita como
    // válida (regra Semgrep gcm-no-tag-length). 16 é o padrão do Node, mas
    // tem que estar explícito — implícito não conta como verificação.
    authTagLength: 16,
  });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(cipherText), decipher.final()]).toString('utf8');
}

/** Apaga o cofre e a chave local. */
export function clearVault(userDataPath: string): void {
  for (const f of [VAULT_FILE, KEY_FILE, ENCRYPTED_KEY_FILE]) {
    const p = join(userDataPath, f);
    // Mesma classe de TOCTOU do #8/#9: tentar apagar (ENOENT = já não existe).
    try {
      unlinkSync(p);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
}

