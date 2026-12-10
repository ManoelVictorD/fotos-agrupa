// Fotos Agrupa — processo main do Electron.
//
// Responsabilidades: janela, protocolo local `fotosapp://` (serve o app e
// os modelos faciais sem nenhum servidor de rede), IPC auditado (baseline
// D2: cada handler valida os argumentos e só lê arquivo dentro das raízes
// aprovadas) e o cofre local criptografado (baseline D4).
//
// Segurança do webview (baseline D1): contextIsolation + sandbox, sem
// nodeIntegration, sem remote; CSP restritiva entregue por header em TODAS
// as respostas do protocolo local (script/style só 'self', sem
// 'unsafe-inline'/'unsafe-eval' — 'wasm-unsafe-eval' é permitido porque o
// TensorFlow.js precisa compilar WebAssembly no backend wasm, fallback sem
// WebGL; connect-src 'self' — só a mesma origem: o app busca os modelos
// faciais locais por fetch; origem externa segue bloqueada).

import { app, BrowserWindow, dialog, ipcMain, protocol, session } from 'electron';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { clearVault, loadVault, saveVault, vaultInfo } from './vault';
import { scanFolder } from './scanner';
import { resolveSafePath } from './paths';
import { MAX_FILE_SIZE_BYTES } from '../src/lib/types';
import { sanitizeExportName } from '../src/lib/validate';

const SCHEME = 'fotosapp';
const CSP =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'none'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'";

let mainWindow: BrowserWindow | null = null;
/** Raízes aprovadas para leitura de fotos: pastas escaneadas + demo. */
const approvedRoots = new Set<string>();

/** As raízes aprovadas sobrevivem ao reinício (userData) para a biblioteca
 * carregada do cofre continuar legível sem novo escaneamento. */
function approvedRootsPath(): string {
  return join(app.getPath('userData'), 'approved-roots.json');
}

function loadApprovedRoots(): void {
  try {
    const raw = readFileSync(approvedRootsPath(), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (typeof entry === 'string' && existsSync(entry)) approvedRoots.add(entry);
      }
    }
  } catch {
    // Sem arquivo ainda (primeira execução) — começa vazio.
  }
}

function saveApprovedRoots(): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true });
    writeFileSync(approvedRootsPath(), JSON.stringify([...approvedRoots]), 'utf8');
  } catch {
    // Falha ao persistir raízes não impede o app — o escaneamento atual segue.
  }
}

function appRoot(): string {
  return app.isPackaged ? process.resourcesPath : join(__dirname, '..', '..');
}

function demoDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'demo-photos') : join(__dirname, '..', '..', 'public', 'demo-photos');
}

function distDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'app', 'dist') : join(__dirname, '..', '..', 'dist');
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

function registerProtocol(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false } },
  ]);
  app.whenReady().then(() => {
    protocol.handle(SCHEME, (request) => {
      const url = new URL(request.url);
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/' || pathname === '') pathname = '/index.html';
      // O renderer (dist) e os modelos vivem em pastas diferentes no pacote.
      const candidates = [join(distDir(), pathname)];
      if (pathname.startsWith('/models/')) {
        candidates.push(join(appRoot(), 'models', pathname.slice('/models/'.length)));
      }
      for (const candidate of candidates) {
        if (existsSync(candidate) && !candidate.endsWith('/')) {
          const body = readFileSync(candidate);
          return new Response(body, {
            status: 200,
            headers: {
              'Content-Type': MIME[extname(candidate).toLowerCase()] ?? 'application/octet-stream',
              'Content-Security-Policy': CSP,
              'Cache-Control': 'no-store',
            },
          });
        }
      }
      return new Response('Não encontrado', { status: 404, headers: { 'Content-Security-Policy': CSP } });
    });
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Fotos Agrupa — suas fotos, suas pessoas, só no seu computador',
    backgroundColor: '#FAF3E7',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });
  // CSP também via header de sessão, como segunda camada (D1).
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [CSP],
      },
    });
  });
  const devUrl = process.env.FA_DEV_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadURL(`${SCHEME}://app/index.html`);
  }
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function registerIpc(): void {
  const userData = app.getPath('userData');

  ipcMain.handle('dialog:open-folder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Escolha a pasta com as suas fotos',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('scan:folder', async (_event, folderPath: unknown) => {
    if (!isNonEmptyString(folderPath)) throw new Error('Caminho da pasta inválido.');
    const result = scanFolder(folderPath);
    approvedRoots.add(result.root);
    saveApprovedRoots();
    return result;
  });

  ipcMain.handle('photo:read', async (_event, requestedPath: unknown) => {
    if (!isNonEmptyString(requestedPath)) throw new Error('Caminho da foto inválido.');
    const roots = [...approvedRoots, demoDir()];
    const safe = resolveSafePath(roots, requestedPath);
    if (!safe) throw new Error('Acesso negado: foto fora das pastas aprovadas.');
    const data = readFileSync(safe);
    if (data.length > MAX_FILE_SIZE_BYTES) throw new Error('Foto maior que o limite de 50 MB.');
    const ext = extname(safe).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.avif' ? 'image/avif' : ext === '.bmp' ? 'image/bmp' : 'image/jpeg';
    return `data:${mime};base64,${data.toString('base64')}`;
  });

  ipcMain.handle('vault:save', async (_event, plaintextJson: unknown) => {
    if (!isNonEmptyString(plaintextJson)) throw new Error('Conteúdo do cofre inválido.');
    if (plaintextJson.length > 200 * 1024 * 1024) throw new Error('Biblioteca maior que o limite de 200 MB.');
    return saveVault(userData, plaintextJson);
  });

  ipcMain.handle('vault:load', async () => loadVault(userData));

  ipcMain.handle('vault:info', async () => vaultInfo(userData));

  ipcMain.handle('vault:clear', async () => {
    clearVault(userData);
    return true;
  });

  ipcMain.handle('export:save-zip', async (_event, fileName: unknown, base64: unknown) => {
    if (!isNonEmptyString(fileName) || !isNonEmptyString(base64)) throw new Error('Argumentos da exportação inválidos.');
    const safeName = sanitizeExportName(fileName.replace(/\.zip$/i, '')) + '.zip';
    const result = await dialog.showSaveDialog({
      defaultPath: safeName,
      title: 'Salvar o ZIP com as fotos da pessoa',
      filters: [{ name: 'Arquivo ZIP', extensions: ['zip'] }],
    });
    if (result.canceled || !result.filePath) return null;
    mkdirSync(dirname(result.filePath), { recursive: true });
    writeFileSync(result.filePath, Buffer.from(base64, 'base64'));
    return result.filePath;
  });

  ipcMain.handle('demo:list', async () => {
    const dir = demoDir();
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort()
      .map((f) => join(dir, f));
  });

  ipcMain.handle('app:info', async () => ({
    version: app.getVersion(),
    platform: process.platform,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    vault: vaultInfo(userData),
    userData,
  }));
}

registerProtocol();
void app.whenReady().then(() => {
  loadApprovedRoots();
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// O app nunca usa rede: bloqueia qualquer tentativa de navegação externa.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://`) && !url.startsWith('devtools://')) {
      event.preventDefault();
    }
  });
});

// O app nunca usa rede: nenhuma origem externa é buscada pelo processo main.
