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

import { app, BrowserWindow, crashReporter, dialog, ipcMain, protocol, session } from 'electron';
import { autoUpdater } from 'electron-updater';
import { FreioAtualizacaoFotos } from '../src/lib/freioAtualizacaoFotos';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { clearVault, loadVault, saveVault, vaultInfo, writeFileAtomic } from './vault';
import { scanFolder } from './scanner';
import { validatedDevUrl } from './devUrl';
import {
  canalProtegido, esquemaDeDoisTextosNaoVazios, esquemaDeTextoNaoVazio,
  esquemaSemArgumentos, permissaoConcedida, urlSemFragmento,
} from '../src/lib/ipcSeguranca';
import { readFileWithCap, resolveSafePath, resolveStaticFile } from './paths';
import { MAX_FILE_SIZE_BYTES } from '../src/lib/types';
import { sanitizeExportName } from '../src/lib/validate';

// Relatório de falha local (A128, ESP-08): o minidump fica no disco do
// usuário, na pasta de dados do app. uploadToServer false significa
// nenhum envio, nunca; envio futuro só com opt-in explícito do usuário,
// que não existe hoje. Nada sai da máquina.
crashReporter.start({ submitURL: '', uploadToServer: false, compress: true });

const SCHEME = 'fotosapp';
const CSP =
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'none'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'";

let mainWindow: BrowserWindow | null = null;
/** Raízes aprovadas para leitura de fotos: pasta escaneada -> quando foi
 * aprovada (epoch ms). Expiram (auditoria 12/12): antes a lista vivia
 * para sempre em approved-roots.json e nem o vault:clear apagava. */
const approvedRoots = new Map<string, number>();
const APPROVED_ROOT_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
const MAX_APPROVED_ROOTS = 20;
/** Pastas escolhidas no diálogo nativo aguardando o scan:folder. O
 * renderer só escaneia o que a pessoa escolheu no diálogo — caminho
 * inventado pelo renderer é rejeitado. Uso único, validade curta. */
const dialogApprovedFolders = new Map<string, number>();
const DIALOG_APPROVAL_TTL_MS = 5 * 60 * 1000;

/** As raízes aprovadas sobrevivem ao reinício (userData) para a biblioteca
 * carregada do cofre continuar legível sem novo escaneamento. */
function approvedRootsPath(): string {
  return join(app.getPath('userData'), 'approved-roots.json');
}

function pruneApprovedRoots(now: number): void {
  for (const [root, approvedAt] of approvedRoots) {
    if (now - approvedAt > APPROVED_ROOT_TTL_MS) approvedRoots.delete(root);
  }
  // Mantém só as mais recentes.
  const sorted = [...approvedRoots.entries()].sort((a, b) => b[1] - a[1]);
  approvedRoots.clear();
  for (const [root, approvedAt] of sorted.slice(0, MAX_APPROVED_ROOTS)) {
    approvedRoots.set(root, approvedAt);
  }
}

function loadApprovedRoots(): void {
  try {
    const raw = readFileSync(approvedRootsPath(), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        // Formato atual: { path, approvedAt }. Formato antigo (só a
        // string): migra com approvedAt = agora — passa a expirar.
        if (typeof entry === 'string' && existsSync(entry)) {
          approvedRoots.set(entry, now);
        } else if (
          typeof entry === 'object' && entry !== null &&
          typeof (entry as { path?: unknown }).path === 'string' &&
          typeof (entry as { approvedAt?: unknown }).approvedAt === 'number' &&
          existsSync((entry as { path: string }).path)
        ) {
          const e = entry as { path: string; approvedAt: number };
          approvedRoots.set(e.path, e.approvedAt);
        }
      }
    }
    pruneApprovedRoots(now);
  } catch {
    // Sem arquivo ainda (primeira execução) — começa vazio.
  }
}

function saveApprovedRoots(): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true });
    const entries = [...approvedRoots.entries()].map(([path, approvedAt]) => ({ path, approvedAt }));
    writeFileAtomic(approvedRootsPath(), JSON.stringify(entries), 0o600);
  } catch {
    // Falha ao persistir raízes não impede o app — o escaneamento atual segue.
  }
}

function clearApprovedRoots(): void {
  approvedRoots.clear();
  dialogApprovedFolders.clear();
  try {
    unlinkSync(approvedRootsPath());
  } catch {
    // Já não existe — nada a apagar.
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
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
};

/** Extensões que o protocolo local pode servir — nada fora dist/models. */
const STATIC_ALLOWED_EXTENSIONS = Object.keys(MIME);

function registerProtocol(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false } },
  ]);
  app.whenReady().then(() => {
    protocol.handle(SCHEME, (request) => {
      const notFound = () =>
        new Response('Não encontrado', { status: 404, headers: { 'Content-Security-Policy': CSP } });
      let url: URL;
      let pathname: string;
      try {
        url = new URL(request.url);
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response('Pedido inválido', { status: 400, headers: { 'Content-Security-Policy': CSP } });
      }
      if (url.hostname !== 'app') return notFound();
      if (pathname === '/' || pathname === '') pathname = '/index.html';
      // O renderer (dist) e os modelos vivem em pastas diferentes no
      // pacote. Cada candidato passa por realpath + prefixo com
      // separador + allowlist de extensão (resolveStaticFile): caminho
      // com ../ codificado (%2e%2e%2f) NÃO sai da raiz (bloqueante da
      // auditoria 12/12 — antes lia arquivo fora do dist).
      const roots: Array<[string, string]> = [[distDir(), pathname]];
      if (pathname.startsWith('/models/')) {
        roots.push([join(appRoot(), 'models'), pathname.slice('/models'.length)]);
      }
      for (const [root, rel] of roots) {
        const safe = resolveStaticFile(root, rel, STATIC_ALLOWED_EXTENSIONS);
        if (safe) {
          const body = readFileSync(safe);
          return new Response(body, {
            status: 200,
            headers: {
              'Content-Type': MIME[extname(safe).toLowerCase()] ?? 'application/octet-stream',
              'Content-Security-Policy': CSP,
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
      }
      return notFound();
    });
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'Fotos Agrupa: suas fotos, suas pessoas, só no seu computador',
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
  const devUrl = validatedDevUrl(process.env.FA_DEV_URL, app.isPackaged);
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadURL(`${SCHEME}://app/index.html`);
  }
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ESP-08 (A159): nenhuma permissão de plataforma é estritamente
// necessária ao produto. Sem câmera, microfone, geolocalização,
// notificação, área de transferência nem dispositivo: arquivo entra e
// sai pelo IPC validado e pelos diálogos nativos. A lista vazia é a
// decisão nomeada; permissão nova só entra aqui com necessidade provada.
const PERMISSOES_NECESSARIAS: readonly string[] = [];

function urlPropria(): string {
  // Em dev não empacotado, a URL própria é a do servidor local
  // validado; no app empacotado, sempre o protocolo próprio.
  return validatedDevUrl(process.env.FA_DEV_URL, app.isPackaged)
    ?? `${SCHEME}://app/index.html`;
}

function senderEsperado(): unknown {
  return mainWindow?.webContents ?? null;
}

// Permissão negada por padrão (ESP-08): pedido e checagem síncrona só
// passam para permissão nomeada acima, no quadro principal e na URL
// própria. Todo o resto, inclusive origem estranha e quadro embutido,
// recebe não.
function registrarPermissoesNegadasPorPadrao(): void {
  session.defaultSession.setPermissionRequestHandler((_webContents, permissao, callback, detalhes) => {
    callback(
      permissaoConcedida(permissao, PERMISSOES_NECESSARIAS)
      && detalhes.isMainFrame
      && urlSemFragmento(detalhes.requestingUrl) === urlPropria(),
    );
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permissao, _origem, detalhes) => (
    permissaoConcedida(permissao, PERMISSOES_NECESSARIAS)
    && detalhes.isMainFrame
    && urlSemFragmento(detalhes.requestingUrl ?? '') === urlPropria()
  ));
}

// Atualização pelo electron-updater nas Releases do GitHub, só no app
// empacotado. Limite honesto, sem fingir assinatura: não há certificado
// de assinatura de código. No Linux, o AppImage baixa o pacote novo e
// confere o sha512 publicado no latest-linux.yml da Release, servido
// por HTTPS pelo GitHub; o pacote deb não se atualiza sozinho e segue
// pela instalação manual da Release. Sem Release publicada ou sem
// rede, a checagem falha em silêncio para o usuário e o app segue
// funcionando local, sem dado de foto ou da biblioteca na requisição.
function verificarAtualizacoes(): void {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('error', () => {
    // Sem atualização disponível ou sem rede: nada a fazer nesta abertura.
  });
  // ESP-10 (A183): limitação adaptativa no cliente. Se as Releases
  // recusarem por sobrecarga ou cota, as proximas aberturas recusam
  // a checagem aqui mesmo, sem chegar a rede, ate a janela virar.
  const arquivoFreio = join(app.getPath('userData'), 'freio-atualização.json');
  let salvo: unknown = null;
  try { salvo = JSON.parse(readFileSync(arquivoFreio, 'utf-8')); } catch { salvo = null; }
  const freio = new FreioAtualizacaoFotos(Date.now(), salvo as never);
  const gravarFreio = (): void => {
    try { writeFileSync(arquivoFreio, JSON.stringify(freio.contadores())); } catch { /* freio e proteção, nunca trava o app */ }
  };
  if (!freio.podeChamar(Date.now())) { gravarFreio(); return; }
  gravarFreio();
  void autoUpdater.checkForUpdatesAndNotify().then(() => {
    freio.registrarAceito(Date.now());
    gravarFreio();
  }).catch(() => {
    // Mesmo tratamento do evento de erro acima.
  });
}

function registerIpc(): void {
  const userData = app.getPath('userData');

  // Todo canal IPC passa pelo canal protegido (A159): remetente no
  // quadro principal da janela principal, na URL própria, e argumento
  // validado por esquema antes de qualquer efeito.
  ipcMain.handle('dialog:open-folder', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaSemArgumentos,
      recusa: null, lancarNaRecusa: true,
    },
    async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Escolha a pasta com as suas fotos',
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    dialogApprovedFolders.set(result.filePaths[0], Date.now());
    return result.filePaths[0];
    },
  ));

  ipcMain.handle('scan:folder', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaDeTextoNaoVazio(4096),
      recusa: null, lancarNaRecusa: true,
    },
    async (_event, folderPath) => {
    // Só escaneia pasta escolhida no diálogo nativo (uso único): o
    // renderer não aponta o escaneador para caminho arbitrário.
    const approvedAt = dialogApprovedFolders.get(folderPath);
    dialogApprovedFolders.delete(folderPath);
    if (approvedAt === undefined || Date.now() - approvedAt > DIALOG_APPROVAL_TTL_MS) {
      throw new Error('Pasta não escolhida no diálogo. Escolha a pasta pelo seletor.');
    }
    const result = scanFolder(folderPath);
    approvedRoots.set(result.root, Date.now());
    pruneApprovedRoots(Date.now());
    saveApprovedRoots();
    return result;
    },
  ));

  ipcMain.handle('photo:read', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaDeTextoNaoVazio(4096),
      recusa: null, lancarNaRecusa: true,
    },
    async (_event, requestedPath) => {
    pruneApprovedRoots(Date.now());
    const roots = [...approvedRoots.keys(), demoDir()];
    const safe = resolveSafePath(roots, requestedPath);
    if (!safe) throw new Error('Acesso negado: foto fora das pastas aprovadas.');
    // Teto conferido no descritor aberto, antes de alocar o arquivo
    // inteiro (antes: readFileSync completo, teto depois).
    const data = readFileWithCap(safe, MAX_FILE_SIZE_BYTES);
    if (!data) throw new Error('Foto maior que o limite de 50 MB.');
    const ext = extname(safe).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.avif' ? 'image/avif' : ext === '.bmp' ? 'image/bmp' : 'image/jpeg';
    return `data:${mime};base64,${data.toString('base64')}`;
    },
  ));

  ipcMain.handle('vault:save', canalProtegido(
    {
      urlPropria, senderEsperado,
      esquema: esquemaDeTextoNaoVazio(200 * 1024 * 1024),
      recusa: null, lancarNaRecusa: true,
    },
    async (_event, plaintextJson) => saveVault(userData, plaintextJson),
  ));

  ipcMain.handle('vault:load', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaSemArgumentos,
      recusa: null, lancarNaRecusa: true,
    },
    async () => loadVault(userData),
  ));

  ipcMain.handle('vault:info', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaSemArgumentos,
      recusa: null, lancarNaRecusa: true,
    },
    async () => vaultInfo(userData),
  ));

  ipcMain.handle('vault:clear', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaSemArgumentos,
      recusa: null, lancarNaRecusa: true,
    },
    async () => {
    clearVault(userData);
    // Limpar a biblioteca também revoga as raízes aprovadas e apaga o
    // approved-roots.json (antes ele sobrevivia ao clear).
    clearApprovedRoots();
    return true;
    },
  ));

  // Teto do ZIP (256 MB, o mesmo do exportZip) conferido no esquema
  // do base64, antes de decodificar para a memória.
  ipcMain.handle('export:save-zip', canalProtegido(
    {
      urlPropria, senderEsperado,
      esquema: esquemaDeDoisTextosNaoVazios(
        1024, Math.ceil((256 * 1024 * 1024 * 4) / 3) + 4,
      ),
      recusa: null, lancarNaRecusa: true,
    },
    async (_event, fileName, base64) => {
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
    },
  ));

  ipcMain.handle('demo:list', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaSemArgumentos,
      recusa: null, lancarNaRecusa: true,
    },
    async () => {
    const dir = demoDir();
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort()
      .map((f) => join(dir, f));
    },
  ));

  // Sem userData (auditoria 12/12): o caminho do cofre não é exposto ao
  // renderer — ele não precisa dele para nada.
  ipcMain.handle('app:info', canalProtegido(
    {
      urlPropria, senderEsperado, esquema: esquemaSemArgumentos,
      recusa: null, lancarNaRecusa: true,
    },
    async () => ({
      version: app.getVersion(),
      platform: process.platform,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      vault: vaultInfo(userData),
    }),
  ));
}

registerProtocol();
// Instância única (A127, ESP-08): segunda abertura foca a janela
// existente em vez de disputar o mesmo estado em disco entre processos.
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const janela = BrowserWindow.getAllWindows()[0];
    if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus(); }
  });
}

void app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  loadApprovedRoots();
  registrarPermissoesNegadasPorPadrao();
  registerIpc();
  createWindow();
  verificarAtualizacoes();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Navegação externa bloqueada: a interface só vive no protocolo próprio.
app.on('web-contents-created', (_event, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://`) && !url.startsWith('devtools://')) {
      event.preventDefault();
    }
  });
});

// A única rede do processo main é a checagem de atualização do app
// empacotado (verificarAtualizacoes), sem dado da biblioteca.
