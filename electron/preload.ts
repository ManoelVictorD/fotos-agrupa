// Fotos Agrupa — preload (contextBridge, baseline D2).
//
// A única ponte entre o renderer e o main. Expõe funções nomeadas com
// validação leve de argumentos; o processo main revalida tudo de novo
// (nunca se confia no renderer).

import { contextBridge, ipcRenderer } from 'electron';

export interface FotosAgrupaApi {
  openFolderDialog: () => Promise<string | null>;
  scanFolder: (folderPath: string) => Promise<import('./scanner').ScanResult>;
  readPhoto: (photoPath: string) => Promise<string>;
  vaultSave: (plaintextJson: string) => Promise<import('./vault').VaultInfo>;
  vaultLoad: () => Promise<string | null>;
  vaultInfo: () => Promise<import('./vault').VaultInfo>;
  vaultClear: () => Promise<boolean>;
  saveZip: (fileName: string, base64: string) => Promise<string | null>;
  listDemoPhotos: () => Promise<string[]>;
  appInfo: () => Promise<{
    version: string;
    platform: string;
    electron: string;
    chrome: string;
    node: string;
    vault: import('./vault').VaultInfo;
    userData: string;
  }>;
}

const api: FotosAgrupaApi = {
  openFolderDialog: () => ipcRenderer.invoke('dialog:open-folder'),
  scanFolder: (folderPath: string) => ipcRenderer.invoke('scan:folder', folderPath),
  readPhoto: (photoPath: string) => ipcRenderer.invoke('photo:read', photoPath),
  vaultSave: (plaintextJson: string) => ipcRenderer.invoke('vault:save', plaintextJson),
  vaultLoad: () => ipcRenderer.invoke('vault:load'),
  vaultInfo: () => ipcRenderer.invoke('vault:info'),
  vaultClear: () => ipcRenderer.invoke('vault:clear'),
  saveZip: (fileName: string, base64: string) => ipcRenderer.invoke('export:save-zip', fileName, base64),
  listDemoPhotos: () => ipcRenderer.invoke('demo:list'),
  appInfo: () => ipcRenderer.invoke('app:info'),
};

contextBridge.exposeInMainWorld('fotosAgrupa', api);

declare global {
  interface Window {
    fotosAgrupa: FotosAgrupaApi;
  }
}
