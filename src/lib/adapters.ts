// Fotos Agrupa — adaptadores de ambiente (Electron × navegador).
//
// O mesmo renderer roda nos dois modos. No Electron, as fotos vêm do disco
// via IPC e o cofre é cifrado pelo processo main. No navegador (demo do
// GitHub Pages), as fotos vêm de um `<input type="file" webkitdirectory>`
// e o cofre vive no IndexedDB. Nos dois casos, nada sai da máquina.

import { loadLibraryWeb, saveLibraryWeb, clearLibraryWeb } from './vault-web';
import { isValidLibraryState } from './validate';
import type { LibraryState } from './types';

export type Environment = 'electron' | 'web';

export function detectEnvironment(): Environment {
  return typeof window !== 'undefined' && 'fotosAgrupa' in window ? 'electron' : 'web';
}

export interface FileLike {
  path: string;
  name: string;
  size: number;
  modifiedAt: number;
  readDataUrl: () => Promise<string>;
  readBytes: () => Promise<Uint8Array>;
}

export interface PhotoSource {
  env: Environment;
  /** Abre o seletor de pasta e devolve os arquivos de imagem encontrados. */
  pickFolder: () => Promise<{ rootLabel: string; files: FileLike[] } | null>;
  /** Fotos de demonstração empacotadas com o app. */
  listDemo: () => Promise<{ rootLabel: string; files: FileLike[] }>;
  /** URL base dos modelos faciais (local, sem CDN). */
  modelsBaseUrl: string;
  saveLibrary: (state: LibraryState) => Promise<void>;
  loadLibrary: () => Promise<LibraryState | null>;
  clearLibrary: () => Promise<void>;
  vaultInfo: () => Promise<{ keyStorage: string; exists: boolean }>;
  /** Salva um ZIP (Electron: diálogo; web: download). Devolve o destino ou null. */
  saveZip: (fileName: string, bytes: Uint8Array) => Promise<string | null>;
}

function sha256Hex(bytes: Uint8Array): Promise<string> {
  return crypto.subtle.digest('SHA-256', bytes as BufferSource).then((hash) => {
    const arr = new Uint8Array(hash);
    return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
  });
}

function dataUrlFromBytes(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function mimeForName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/jpeg';
}

/** Adaptador Electron — tudo via IPC auditado. */
export function electronSource(): PhotoSource {
  const api = window.fotosAgrupa;
  if (!api) throw new Error('API Electron indisponível.');
  return {
    env: 'electron',
    modelsBaseUrl: './models',
    async pickFolder() {
      const folder = await api.openFolderDialog();
      if (!folder) return null;
      const scan = await api.scanFolder(folder);
      const files: FileLike[] = scan.photos.map((p) => ({
        path: p.path,
        name: p.name,
        size: p.size,
        modifiedAt: p.modifiedAt,
        readDataUrl: () => api.readPhoto(p.path),
        readBytes: async () => {
          const dataUrl = await api.readPhoto(p.path);
          const base64 = dataUrl.split(',')[1] ?? '';
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
          return bytes;
        },
      }));
      return { rootLabel: scan.root, files };
    },
    async listDemo() {
      const paths = await api.listDemoPhotos();
      const files: FileLike[] = paths.map((p) => {
        const name = p.split(/[/\\]/).pop() ?? p;
        return {
          path: p,
          name,
          size: 0,
          modifiedAt: 0,
          readDataUrl: () => api.readPhoto(p),
          readBytes: async () => {
            const dataUrl = await api.readPhoto(p);
            const base64 = dataUrl.split(',')[1] ?? '';
            const binary = atob(base64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
            return bytes;
          },
        };
      });
      return { rootLabel: 'Biblioteca de demonstração', files };
    },
    async saveLibrary(state) {
      await api.vaultSave(JSON.stringify(state));
    },
    async loadLibrary() {
      const raw = await api.vaultLoad();
      if (!raw) return null;
      try {
        const parsed: unknown = JSON.parse(raw);
        // Mesma validação profunda do modo web: cofre corrompido não
        // vira biblioteca pela metade.
        return isValidLibraryState(parsed) ? (parsed as unknown as LibraryState) : null;
      } catch {
        return null;
      }
    },
    async clearLibrary() {
      await api.vaultClear();
    },
    async vaultInfo() {
      const info = await api.vaultInfo();
      return { keyStorage: info.keyStorage, exists: info.exists };
    },
    async saveZip(fileName, bytes) {
      let binary = '';
      const chunk = 0x8000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return api.saveZip(fileName, btoa(binary));
    },
  };
}

/** Adaptador web — File System Access via `<input webkitdirectory>`. */
export function webSource(pickFiles: () => Promise<File[]>): PhotoSource {
  const memoryFiles = new Map<string, File>();
  return {
    env: 'web',
    modelsBaseUrl: './models',
    async pickFolder() {
      const files = await pickFiles();
      if (files.length === 0) return null;
      const list: FileLike[] = files.map((f) => {
        const path = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
        const key = path;
        memoryFiles.set(key, f);
        return {
          path,
          name: f.name,
          size: f.size,
          modifiedAt: f.lastModified,
          readDataUrl: async () => dataUrlFromBytes(new Uint8Array(await f.arrayBuffer()), mimeForName(f.name)),
          readBytes: async () => new Uint8Array(await f.arrayBuffer()),
        };
      });
      const rootLabel = list[0]?.path.split('/')[0] || 'Pasta escolhida';
      return { rootLabel, files: list };
    },
    async listDemo() {
      const names = [
        'lucia-1.jpg',
        'lucia-2.jpg',
        'lucia-3.jpg',
        'rafael-1.jpg',
        'rafael-2.jpg',
        'rafael-3.jpg',
        'sofia-1.jpg',
        'sofia-2.jpg',
        'sofia-3.jpg',
        'carlos-1.jpg',
        'carlos-2.jpg',
        'lucia-sofia-1.jpg',
      ];
      const files: FileLike[] = names.map((name) => ({
        path: `demo-photos/${name}`,
        name,
        size: 0,
        modifiedAt: 0,
        readDataUrl: async () => {
          const res = await fetch(`./demo-photos/${name}`);
          if (!res.ok) throw new Error(`Foto de demonstração não encontrada: ${name}`);
          const buf = new Uint8Array(await res.arrayBuffer());
          return dataUrlFromBytes(buf, 'image/jpeg');
        },
        readBytes: async () => {
          const res = await fetch(`./demo-photos/${name}`);
          if (!res.ok) throw new Error(`Foto de demonstração não encontrada: ${name}`);
          return new Uint8Array(await res.arrayBuffer());
        },
      }));
      return { rootLabel: 'Biblioteca de demonstração', files };
    },
    async saveLibrary(state) {
      await saveLibraryWeb(state);
    },
    async loadLibrary() {
      return loadLibraryWeb();
    },
    async clearLibrary() {
      await clearLibraryWeb();
    },
    async vaultInfo() {
      const lib = await loadLibraryWeb();
      return { keyStorage: 'indexeddb-aes-gcm', exists: lib !== null };
    },
    async saveZip(fileName, bytes) {
      const blob = new Blob([bytes as BlobPart], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      return fileName;
    },
  };
}

export { sha256Hex };
