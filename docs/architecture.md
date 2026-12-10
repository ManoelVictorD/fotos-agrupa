# Arquitetura — Fotos Agrupa

> Decisões de arquitetura (ADRs) com contexto, decisão e consequências.
> Atualizar este documento no mesmo commit que mudar o código.

## Visão geral

```
┌─────────────────────────────────────────────────────────────┐
│  Renderer (React + Vite) — src/                             │
│  Grade de pessoas · vista de pessoa · lightbox · privacidade│
│  face-api.js (detecção + embeddings, WebGL/CPU local)       │
├─────────────────────────────────────────────────────────────┤
│  Preload (contextBridge) — electron/preload.ts              │
│  Única ponte renderer ↔ main; valida argumentos (leve)      │
├─────────────────────────────────────────────────────────────┤
│  Main (Electron) — electron/                                │
│  main.ts (janela + protocolo fotosapp:// + IPC)             │
│  scanner.ts (varredura com tetos) · paths.ts (realpath)     │
│  vault.ts (AES-256-GCM + safeStorage)                       │
└─────────────────────────────────────────────────────────────┘
  Sem servidor. Sem rede. Modelos em public/models/ (locais).
```

## ADR-1: Electron em vez de Tauri

- **Contexto:** o programa diário usa Tauri como referência de desktop
  (`tauri-apps/tauri` no arsenal), e o guarda-segredos foi feito em Tauri.
- **Decisão:** Electron 45.
- **Por quê:** a VM de build não tem toolchain Rust (`cargo`/`rustc`
  ausentes) nem as bibliotecas de sistema do WebKitGTK; o binário do
  Electron baixa do GitHub (alcançável) e o empacotamento (AppImage + .deb)
  foi testado nesta VM e no CI. Tauri continua sendo a referência de
  desktop do arsenal — a escolha aqui é pragmática, não de princípio.
- **Consequência:** pacote maior (~90 MB) que o Tauri; em compensação, o
  build é reproduzível no CI sem dependência de sistema.

## ADR-2: face-api.js com modelos locais (nunca CDN)

- **Contexto:** detecção + reconhecimento facial offline, sem enviar foto
  para lugar nenhum.
- **Decisão:** `@vladmandic/face-api` 1.7.15 (fork mantido do face-api.js),
  com os 3 modelos commitados em `public/models/` e carregados por
  `loadFromUri` local.
- **Por quê:** é a única biblioteca madura de rostos em JS que roda 100%
  no cliente; o fork do Vlad Mandic mantém o projeto atualizado para o
  tfjs moderno.
- **Consequência:** +7 MB no repo (modelos); a detecção usa WebGL do
  aparelho (SwiftShader no headless). Alternativas avaliadas: `human`
  (mais pesado), ONNX Runtime Web com modelo próprio (sem modelo facial
  pronto e licenciado para redistribuir), MediaPipe Tasks Vision
  (detecção de rosto sem embedding de reconhecimento pronto para agrupar).

## ADR-3: agrupamento por union-find, limiar 0.5

- **Contexto:** agrupar embeddings de 128-d sem servidor e sem treino.
- **Decisão:** union-find sobre distância euclidiana, limiar padrão 0.5,
  ajustável de 0.3 a 0.8 na interface, com reagrupamento que preserva
  nomes por maioria de rostos.
- **Por quê:** simples, determinístico, testável e rápido para bibliotecas
  de até 5.000 fotos (O(n²) sobre rostos, não sobre fotos — o gargalo é a
  detecção, não o agrupamento). O valor inicial era 0.6 (recomendado pelo
  face-api.js), mas na biblioteca de demonstração um único rosto "ponte"
  (0.56–0.60 de duas pessoas diferentes) fundia grupos inteiros por
  transitividade — duas fusões indevidas. Medido na demo: mesma pessoa
  0.18–0.41, pessoas diferentes 0.56–0.83; 0.5 cai no meio do vão. Fusão
  indevida é o erro mais caro (separar é manual, rosto a rosto), enquanto
  divisão indevida se corrige com um toque em "Mesclar grupos".
- **Consequência:** o erro do modelo (duas pessoas parecidas juntas, ou a
  mesma pessoa separada) é corrigido à mão — por isso existem mesclar,
  mover e "não é esta pessoa".

## ADR-4: o app nunca copia as fotos

- **Contexto:** privacidade é o coração do projeto.
- **Decisão:** o app guarda só caminho + hash SHA-256 + embeddings +
  nomes + miniaturas (320px) no cofre. A foto original nunca é copiada,
  movida ou alterada.
- **Consequência:** se o usuário mover a foto, o app perde o caminho
  (o hash permite religar no futuro); a miniatura no cofre é a única
  "cópia" que existe — e ela vive cifrada.

## ADR-5: cofre AES-256-GCM, chave no cofre do SO

- **Contexto:** embeddings são dado biométrico (LGPD art. 11) — não podem
  ficar em texto claro no disco.
- **Decisão:** biblioteca inteira cifrada com AES-256-GCM (`node:crypto`
  no Electron, WebCrypto no modo web); chave de 256 bits guardada pelo
  `safeStorage` do Electron quando disponível; fallback: arquivo aleatório
  com permissão 0600 em `userData` (documentado no THREAT-MODEL §4.4).
- **Consequência:** sem o cofre do SO, a proteção é por permissão de
  arquivo — honesto e documentado, não escondido.

## ADR-6: mesmo renderer no desktop e na web

- **Contexto:** o Manoel precisa testar sem instalar; o GitHub Pages
  precisa de um demo.
- **Decisão:** o renderer detecta `window.fotosAgrupa` (preload) e escolhe
  o adaptador: Electron (IPC) ou web (`<input webkitdirectory>` +
  IndexedDB). O pipeline de escaneamento e o agrupamento são os mesmos.
- **Consequência:** o modo web tem limitações honestas (as fotos precisam
  ser re-escolhidas após reload — há o botão "religar"; a chave do cofre
  vive no IndexedDB). O app desktop é o produto completo.

## ADR-7: protocolo `fotosapp://` em vez de `file://`

- **Contexto:** o renderer precisa buscar os modelos por `fetch` e a CSP
  precisa valer.
- **Decisão:** esquema privilegiado `fotosapp://` (standard + secure +
  supportFetchAPI) servindo `dist/` e os modelos, com CSP por header em
  todas as respostas.
- **Consequência:** `fetch` funciona, a CSP vale de verdade (não só a meta)
  e `file://` nunca é usado — o que também fecha a porta de leitura
  arbitrária de arquivo pelo renderer.

## ADR-8: processo main em CommonJS — package.json SEM "type": "module"

- **Contexto:** o `tsconfig.electron.json` compila o main em CommonJS
  (`exports`, `require`, `__dirname`), porque o main usa `__dirname` nos
  caminhos do app.
- **Decisão:** o `package.json` NÃO tem `"type": "module"`. Com ele, o
  Electron trata `dist-electron/electron/main.js` como ESM e o app morre
  na abertura com `ReferenceError: exports is not defined in ES module
  scope` — defeito real encontrado no teste de fumaça do AppImage em
  10/12/2026 (o build e o CI passavam; só o app empacotado quebrava).
- **Consequência:** o renderer não é afetado (o Vite empacota o bundle e o
  navegador o carrega como módulo pelo `<script type="module">`), os
  scripts `.mjs` continuam ESM explícito, e o CI agora tem um teste de
  fumaça que abre o AppImage extraído sob Xvfb e falha se o processo
  main registrar erro — para esse defeito nunca mais passar batido.

## Estrutura de pastas

```
electron/            processo main + preload (IPC, scanner, cofre)
src/
  lib/               núcleo puro e testado (cluster, validação, cofre web,
                     exportação, pipeline, adaptadores)
  components/        React (grade, vista de pessoa, privacidade, …)
  App.tsx            shell: estado, telas, persistência
  main.tsx           entrada + fontes locais (@fontsource)
public/
  models/            modelos do face-api.js (commitados, offline)
  demo-photos/       12 retratos de demonstração (IA, pessoas fictícias)
scripts/             console-check.mjs (A39), download-models.mjs, setup-env.sh
.github/workflows/   CI, Pages, Scorecard, uptime, actions.lock
docs/                architecture.md, TESTE-ADVERSARIO.md, INCIDENT-RESPONSE.md
```

## Fluxo de dados (escaneamento)

1. Usuário escolhe a pasta → main varre (tetos D2) e devolve lista + hashes.
2. Renderer lê cada foto (IPC `photo:read` ou `File`), decodifica, detecta
   rostos (face-api.js) e gera a miniatura.
3. `clusterFaces` agrupa os embeddings → grupos iniciais.
4. Estado salvo no cofre (debounce 500 ms) a cada mudança.
5. Nenhum passo toca a rede: o `console-check` do CI prova isso.
