// Fotos Agrupa — cofre local no modo web (IndexedDB + WebCrypto).
//
// No modo web (demo do GitHub Pages) não há processo main: o cofre vive
// no IndexedDB do navegador, cifrado com AES-256-GCM (WebCrypto). A chave
// fica no próprio IndexedDB, não-extratível — ou seja, a proteção aqui é
// contra leitura casual do disco/perfil, não contra um atacante com acesso
// ao perfil do navegador (limitação registrada no THREAT-MODEL.md). No app
// Electron a chave é guardada pelo cofre do sistema operacional
// (`electron/vault.ts`) — essa é a proteção completa.
//
// Nada aqui faz requisição de rede: IndexedDB + WebCrypto são APIs locais.

import { isValidLibraryState } from './validate';
import type { LibraryState } from './types';

const DB_NAME = 'fotos-agrupa';
const DB_VERSION = 1;
const STORE = 'vault';
const KEY_ID = 'vault-key';
const DATA_ID = 'library';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('Não foi possível abrir o banco local (IndexedDB).'));
  });
}

function idbGet(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error('Falha ao ler o cofre local.'));
  });
}

function idbPut(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(new Error('Falha ao gravar o cofre local.'));
  });
}

function idbDelete(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(new Error('Falha ao apagar o cofre local.'));
  });
}

async function getOrCreateKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = (await idbGet(db, KEY_ID)) as CryptoKey | undefined;
  if (existing) return existing;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await idbPut(db, KEY_ID, key);
  return key;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Cifra e grava a biblioteca no cofre local do navegador. */
export async function saveLibraryWeb(state: LibraryState): Promise<void> {
  const db = await openDb();
  try {
    const key = await getOrCreateKey(db);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plain = new TextEncoder().encode(JSON.stringify(state));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    await idbPut(db, DATA_ID, { iv: toBase64(iv), data: toBase64(new Uint8Array(cipher)) });
  } finally {
    db.close();
  }
}

/** Lê e decifra a biblioteca do cofre local. Devolve null se não houver. */
export async function loadLibraryWeb(): Promise<LibraryState | null> {
  const db = await openDb();
  try {
    const stored = (await idbGet(db, DATA_ID)) as { iv: string; data: string } | undefined;
    if (!stored || typeof stored.iv !== 'string' || typeof stored.data !== 'string') return null;
    const key = await getOrCreateKey(db);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(stored.iv) as BufferSource },
      key,
      fromBase64(stored.data) as BufferSource,
    );
    const parsed: unknown = JSON.parse(new TextDecoder().decode(plain));
    if (!isValidLibraryState(parsed)) return null;
    return parsed as unknown as LibraryState;
  } catch {
    // Cofre corrompido ou chave ausente: fail-closed — não devolve dado parcial.
    return null;
  } finally {
    db.close();
  }
}

/** Apaga a biblioteca e a chave do cofre local. */
export async function clearLibraryWeb(): Promise<void> {
  const db = await openDb();
  try {
    await idbDelete(db, DATA_ID);
    await idbDelete(db, KEY_ID);
  } finally {
    db.close();
  }
}
