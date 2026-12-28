/**
 * console-check.mjs — verificação A39 (console totalmente silencioso).
 *
 * Abre o demo construído no Chromium headless com o Playwright
 * (playwright-core, devDependency — sem baixar navegador: o binário vem de
 * CHROMIUM_EXECUTABLE ou do chromium_headless_shell já instalado em
 * ~/.cache/ms-playwright; no CI usa o Chrome pré-instalado no runner).
 *
 * Captura TODAS as mensagens do console (log, info, warning, error),
 * exceções não tratadas (pageerror), requisições falhadas e qualquer
 * requisição para fora de localhost durante o carregamento + a interação
 * básica (abrir a biblioteca de demonstração, aguardar o agrupamento,
 * abrir uma pessoa, abrir o painel de privacidade), e sai com código
 * diferente de zero se houver qualquer achado — imprimindo a lista completa.
 *
 * Uso:
 *   CHROMIUM_EXECUTABLE=/caminho/do/chrome node scripts/console-check.mjs <url> [timeoutMs]
 */
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2];
const timeoutMs = Number(process.argv[3] || 120000);

if (!url) {
  console.error('Uso: node scripts/console-check.mjs <url> [timeoutMs]');
  process.exit(2);
}

function findChromium() {
  const candidates = [];
  if (process.env.CHROMIUM_EXECUTABLE) candidates.push(process.env.CHROMIUM_EXECUTABLE);
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  const cache = join(homedir(), '.cache', 'ms-playwright');
  try {
    for (const entry of readdirSync(cache)) {
      // O Chromium completo tem WebGL via SwiftShader — o tfjs usa o
      // backend webgl e a detecção fica rápida. O headless-shell não tem
      // WebGL: o tfjs cai para wasm/CPU e o escaneamento fica lento demais
      // para o timeout do check.
      if (entry.startsWith('chromium-') && !entry.startsWith('chromium_headless_shell-')) {
        candidates.push(join(cache, entry, 'chrome-linux', 'chrome'));
      }
    }
    for (const entry of readdirSync(cache)) {
      if (entry.startsWith('chromium_headless_shell-')) {
        candidates.push(join(cache, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'));
      }
    }
  } catch {
    // sem cache — tenta os binários do sistema
  }
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    candidates.push(p);
  }
  return candidates.find((p) => p && existsSync(p)) ?? null;
}

const executablePath = findChromium();
if (!executablePath) {
  console.error(
    'FALHOU: nenhum binário Chromium/Chrome encontrado.\n' +
      'Defina CHROMIUM_EXECUTABLE com o caminho do binário (ex.: o chromium_headless_shell em ~/.cache/ms-playwright).',
  );
  process.exit(2);
}

const findings = [];
const seen = new Set();
function addFinding(source, type, text) {
  const key = `${source}|${type}|${text}`;
  if (seen.has(key)) return;
  seen.add(key);
  findings.push({ source, type, text });
}

let browser;
try {
  browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('console', (msg) => {
    addFinding('console', msg.type(), msg.text());
  });
  page.on('pageerror', (error) => {
    addFinding('exception', 'error', String(error));
  });
  page.on('requestfailed', (request) => {
    addFinding('requestfailed', 'error', `${request.url()} — ${request.failure()?.errorText ?? 'falhou'}`);
  });
  page.on('request', (request) => {
    const u = new URL(request.url());
    if (u.protocol.startsWith('http') && u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') {
      addFinding('network-externa', 'error', `Requisição para fora de localhost: ${request.url()}`);
    }
  });

  await page.goto(url, { waitUntil: 'load', timeout: timeoutMs });
  await page.waitForTimeout(1500);

  // 1. Tela inicial carrega (título do app visível).
  await page.getByText('Suas fotos, organizadas por pessoa').waitFor({ timeout: 20000 });

  // 2. Abre a biblioteca de demonstração e aguarda o agrupamento.
  // (Esperar pelo botão "Pessoas" da navegação — ele só existe quando a
  // biblioteca está pronta. O texto "pessoas" aparece no hero e terminaria
  // a espera cedo demais.)
  await page.getByRole('button', { name: /biblioteca de demonstração/i }).click();
  await page.getByRole('button', { name: /^Pessoas$/ }).waitFor({ timeout: timeoutMs });
  await page.waitForTimeout(1000);

  // 3. Abre a primeira pessoa (grade de fotos) e volta.
  const firstPerson = page.locator('.person-card').first();
  await firstPerson.waitFor({ timeout: timeoutMs });
  await firstPerson.click();
  await page.waitForTimeout(1000);
  const firstPhoto = page.locator('.photo-tile').first();
  if (await firstPhoto.count()) {
    await firstPhoto.click();
    await page.waitForTimeout(800);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /Fechar/i }).click().catch((e) => console.error('console-check: fechar a foto ampliada falhou:', e.message));
  }
  await page.getByRole('button', { name: /Todas as pessoas/i }).click();
  await page.waitForTimeout(500);

  // 4. Painel de privacidade.
  await page.getByRole('button', { name: /Privacidade/i }).click();
  await page.getByText(/o que o app sabe de você/i).waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);

  // 5. Volta para pessoas e confirma que a grade continua lá.
  await page.getByRole('button', { name: /^Pessoas$/ }).click();
  await page.locator('.person-card').first().waitFor({ timeout: 20000 });
} catch (error) {
  addFinding('console-check', 'error', `Falha na interação: ${error}`);
} finally {
  if (browser) await browser.close();
}

if (findings.length > 0) {
  console.error(`FALHOU: ${findings.length} achado(s) no console/rede:`);
  for (const f of findings) console.error(`- [${f.source}] (${f.type}) ${f.text}`);
  process.exit(1);
}
console.log('OK: console totalmente silencioso (0 mensagens) e nenhuma requisição externa.');
