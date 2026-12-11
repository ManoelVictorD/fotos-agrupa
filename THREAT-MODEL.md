HTTP 200 — file THREAT-MODEL.md (14200 bytes, sha 3555daffd6a7c48d9e485c908259b0ba37c1eabd):
# Modelo de ameaça — Fotos Agrupa

> Desktop app (Electron) + demo web (GitHub Pages). Tudo local, tudo
> offline. Baseline aplicada: seção 1 + seção 3 (Desktop, D1–D5) de
> `~/workspace/seguranca-baseline-projetos.md` (v2.6). Última revisão:
> 2026-12-10 (criação do projeto).

## 1. O que o app é — e o que ele não é

**É:** um organizador local de fotos por rosto. O usuário escolhe uma pasta,
o app detecta rostos com modelos locais (face-api.js), agrupa por pessoa e
guarda a biblioteca num cofre cifrado na própria máquina. Nada sai da máquina.

**Não é:** nuvem de fotos, rede social, backup, nem identificador de pessoas.
Não há banco de rostos, comparação com foto externa, conta, servidor ou
telemetria. O app não sabe quem as pessoas **são** — só que certos rostos
se parecem entre si, dentro da pasta do usuário.

## 2. Ativos (o que precisa ser protegido)

| Ativo | Onde vive | Sensibilidade |
| ----- | --------- | ------------- |
| Fotos originais do usuário | Pasta escolhida (fora do app) | Alta — vida privada |
| Embeddings faciais (128-d) | Cofre local cifrado | Alta — dado biométrico (LGPD art. 11, dado sensível) |
| Nomes atribuídos às pessoas | Cofre local cifrado | Alta — liga rosto a identidade |
| Miniaturas (320px) | Cofre local cifrado | Alta — derivadas das fotos |
| Chave do cofre (256 bits) | Cofre do SO (safeStorage) ou arquivo 0600 (fallback) | Crítica — abre o cofre |
| Caminhos + hashes SHA-256 | Cofre local cifrado | Média — revela estrutura de pastas |

## 3. Atores de ameaça

| Ator | Capacidade | Interesse |
| ---- | ---------- | --------- |
| Ladrão do computador / HD | Acesso físico ao disco | Fotos, rostos, nomes |
| Malware no computador | Executa como o usuário | Mesma coisa, em escala |
| Site malicioso (modo web) | O usuário abre o demo e outro site | Roubar a biblioteca do IndexedDB (mesma origem não alcança) |
| Foto maliciosa (entrada hostil) | Arquivo de imagem corrompido na pasta | Travar o app, estourar memória, path traversal |
| Dependência comprometida | Código de terceiro no build | Supply-chain (A36) |
| Atacante de rede | Intercepta tráfego | Nada a interceptar — o app não faz rede |

## 4. Vetores e controles

### 4.1 Foto hostil na pasta escaneada (A9/A10/A20)

- **Vetor:** uma imagem corrompida, gigante ou com metadados maliciosos trava
  o decodificador, estoura a memória ou derruba o escaneamento.
- **Controles:** extensão em allowlist (`.jpg/.jpeg/.png/.webp/.avif/.bmp`);
  teto de 50 MB por arquivo; teto de 5.000 fotos por escaneamento; teto de
  profundidade 8; cada foto é processada num `try/catch` — foto ilegível é
  pulada sem quebrar o lote (testado); a decodificação é feita pelo
  decodificador do Chromium (sandbox do renderer), nunca por parser próprio.

### 4.2 Path traversal / symlink no IPC (D2)

- **Vetor:** caminho `../` ou symlink na pasta escaneada faz o main ler
  arquivo fora da pasta (ex.: `~/.ssh/id_ed25519`).
- **Controles:** todo caminho pedido pelo renderer passa por
  `resolveSafePath`: `realpath` + prefixo da raiz aprovada + extensão em
  allowlist; symlink que escape da raiz é rejeitado no escaneador e no
  `photo:read` (testado); as raízes aprovadas são só as pastas que o
  usuário escolheu (persistidas em `userData/approved-roots.json`) e o
  diretório de demonstração do app.

### 4.3 Roubo da biblioteca no disco (D4)

- **Vetor:** alguém com acesso ao disco lê o cofre e extrai rostos e nomes.
- **Controles:** biblioteca cifrada com AES-256-GCM; chave de 256 bits no
  cofre do SO via `safeStorage` (DPAPI/Keychain/libsecret) quando disponível;
  arquivos do cofre com permissão 0600; o cofre carrega a tag GCM — adulteração
  é detectada na abertura (testado).

### 4.4 Chave em arquivo 0600 (fallback Linux sem libsecret)

- **Vetor:** sem serviço de segredos no Linux, a chave vive num arquivo
  0600 em `userData`. Um processo rodando como o usuário lê o arquivo.
- **Controles:** permissão 0600; arquivo fora do repo e fora da pasta de
  fotos; documentado aqui como limitação conhecida (ver §7). A proteção
  completa depende do cofre do SO — no Linux, instalar `gnome-keyring` ou
  `kwallet` faz o `safeStorage` passar a usar o cofre do sistema.
- **Não é exceção autorizada:** é o comportamento documentado do fallback,
  com a mitigação registrada e o caminho de melhora escrito.

### 4.5 Webview / XSS / framing (D1, A7, A39)

- **Vetor:** script injetado no renderer (via nome de arquivo, nome de
  pessoa ou metadado) executa no webview e chama o IPC.
- **Controles:** `contextIsolation: true`, `sandbox: true`,
  `nodeIntegration: false`; CSP restritiva por header em todas as respostas
  do protocolo `fotosapp://` (`script-src 'self' 'wasm-unsafe-eval'`, sem
  `unsafe-inline` / `unsafe-eval` — o token `wasm-unsafe-eval` só libera a
  compilação de WebAssembly para o backend wasm do TensorFlow.js, fallback
  quando não há WebGL; `connect-src 'self'`); nomes de pessoa e de arquivo são
  renderizados como texto pelo React (escape automático) e validados
  (1–60 caracteres, sem `/` ou `\`); no modo web, a CSP vai por `<meta>`
  (sem `frame-ancestors` — a diretiva só vale por header) e a proteção de
  framing é o frame-buster `public/frame-buster.js`; console verificado
  silencioso por leitura real (A39).

### 4.6 Exfiltração de rede (o coração do projeto)

- **Vetor:** o app (ou uma dependência) envia fotos/embeddings para fora.
- **Controles:** `connect-src 'self'` na CSP (só a mesma origem — os
  modelos e as fotos de demonstração são buscados por fetch local); o main
  bloqueia navegação externa e `window.open`; os modelos são arquivos locais (nunca CDN);
  nenhuma dependência de telemetria/analytics; o `console-check` do CI falha
  se houver qualquer requisição para fora de localhost durante a demonstração
  completa (carregamento + agrupamento + navegação).

### 4.7 Cadeia de suprimentos (A2/A17/A34/A36)

- **Vetor:** dependência ou Action comprometida injeta código no build.
- **Controles:** `npm audit --audit-level=high` bloqueante; Trivy fs
  (CRITICAL/HIGH bloqueiam); Semgrep + CodeQL `security-extended` com SARIF;
  Actions fixadas por SHA + `actions.lock` verificado no CI + zizmor;
  `npm ci` (lockfile) no CI, nunca `npm install` solto; nenhuma dependência
  por URL git/tarball; dependências auditadas: `electron`, `face-api.js`
  (+ `@tensorflow/tfjs`), `jszip`, `react`, fontes `@fontsource`.
  **Verificação A36 (10/12/2026):** o lockfile não contém nenhuma versão
  comprometida conhecida (`flat-cache@6.1.24`, `keyv@6.0.0`,
  `file-entry-cache@11.1.6/11.1.7`, `cacheable-request@13.0.20`,
  `crypt-validater`, `node-crypto-validater`, `regex-linter@12.0.0`,
  `connect-express-redis@1.0.1`, `yourtar-cli@2.2.1`) — conferido por grep
  no `package-lock.json` antes do push.
- **Binários vendados (`public/tfjs-backend-wasm*.wasm`, Scorecard
  BinaryArtifactsID #2/#3):** os dois arquivos são byte-idênticos aos do
  pacote oficial `@tensorflow/tfjs-backend-wasm` no npm (tarball
  4.15.0–4.22.0 — o binário é estável entre essas versões), conferido por
  SHA-256 em 10/12/2026 na auditoria dupla: `tfjs-backend-wasm.wasm`
  `70a5d516060464e5269f01c74bac1772d6b8ab6cb612acf16b5cdaf61f78d892` e
  `tfjs-backend-wasm-simd.wasm`
  `77ebb28a6d34f371dbbf2086b7f2de8994acd8ea5a3cf1fa24d2c26c840cac7b`.
  São necessários em tempo de execução (`faceEngine.setWasmPaths`, mesma
  origem, CSP `wasm-unsafe-eval` em §4.5) e não são executáveis opacos sem
  origem — por isso os alertas #2/#3 foram dispensados como "won't fix"
  com esta evidência, e não removidos.

### 4.8 Vazamento de segredo no código (A1/A5)

- **Vetor:** chave ou token commitado por engano.
- **Controles:** Gitleaks com histórico completo no CI (bloqueante); secret
  scanning + push protection habilitados no repositório; `.gitleaks.toml`
  sem allowlist (nenhum segredo — nem falso — no código); o projeto não tem
  nenhum segredo: não há chave de API, não há conta, não há backend.

### 4.9 Modelos faciais como superfície de ataque

- **Vetor:** arquivo de modelo adulterado (no repo ou no disco) executa
  código via desserialização do tfjs.
- **Controles:** modelos versionados no repo e carregados por `fetch` local
  do arquivo (o tfjs desserializa pesos, não executa código arbitrário);
  o diretório `public/models/` é só-leitura no pacote; o CI verifica o
  lockfile e o Trivy varre o repo; os modelos vêm do repositório oficial
  `vladmandic/face-api` (MIT) via `scripts/download-models.mjs`.

### 4.10 Erro que vaza informação (A8/A10)

- **Vetor:** mensagem de erro expõe caminho interno ou stack trace.
- **Controles:** erros do IPC devolvem mensagens genéricas ao renderer
  ("Acesso negado", "Foto ilegível"); stack traces ficam no processo main
  (log local, sem envio); a interface mostra só o essencial ao usuário.

### 4.11 Sondagem silenciosa do repositório — canary token (A49)

- **A49 (canary tokens):** PLANTADA 11/12 — URL: https://canarytokens.com/stuff/traffic/vuit0g0lkvnmo2noq7zmucvpr/contact.php, alerta para victorduarterabelo@gmail.com (tipo URL, nunca credencial). Se a URL for acessada, um alerta vai para o e-mail de monitoramento.

## 5. Mapa OWASP Top 10:2025 (baseline A30)

| Categoria | Achado / cobertura |
| --------- | ------------------ |
| A01 Broken Access Control | IPC só lê dentro das raízes aprovadas (§4.2) — testado. |
| A02 Security Misconfiguration | CSP restritiva, sandbox, sem `unsafe-inline` (§4.5). |
| A03 Supply Chain Failures | Audit + Trivy + SHA pins + lockfile + zizmor (§4.7). |
| A04 Cryptographic Failures | AES-256-GCM + chave no cofre do SO; sem cripto própria (§4.3). |
| A05 Injection | Nomes/arquivos validados e escapados; sem SQL; sem eval (§4.5). |
| A06 Insecure Design | Fail-closed: sem modelos, sem detecção; cofre corrompido não abre (§4.3). |
| A07 Authentication Failures | N/A — sem conta nem login (app local, usuário único). |
| A08 Software/Data Integrity | SBOM (CycloneDX) por release; instaladores gerados pelo CI (§4.7). |
| A09 Logging and Alerting Failures | Nenhum log com dado pessoal; sem telemetria por desenho (§4.6). |
| A10 Mishandling of Exceptional Conditions | Foto ilegível não quebra o lote; erro de IPC não vaza detalhe (§4.1/§4.10). |

## 6. Itens da baseline que NÃO se aplicam (seção 3)

| Item | Motivo |
| ---- | ------ |
| B1/B2/B3/B6/B7/B8/B9/B12–B32 (back-end/dados de usuário em servidor) | Não há servidor, conta, banco remoto nem pagamento. O "banco" é o cofre local cifrado (D4 cobre). |
| A20 (timeout/limite de payload de API) | Sem API/servidor; o análogo local são os tetos do escaneador (§4.1). |
| A24 (container) | Sem Docker. |
| A27 (domínio) | Sem domínio próprio (o demo usa `*.github.io`). |
| A29 (PWA/service worker) | O demo web não é PWA (sem service worker — nada a cachear além do shell público). |
| M1–M7 (MCP) | Não é servidor MCP. |
| B5 (segredos em variável de ambiente) | Não há segredo de serviço: a única credencial é a chave do cofre local (§4.3/§4.4). |

## 7. Riscos residuais aceitos

1. **Chave em arquivo 0600 no Linux sem libsecret** (§4.4): um processo
   rodando como o usuário lê a chave. Mitigação: permissão 0600 + aviso no
   painel de privacidade + recomendação de instalar `gnome-keyring`.
2. **Instaladores sem assinatura por certificado** (D5): não há certificado
   de assinatura de código; o SO vai avisar na instalação. Mitigação:
   instaladores gerados só pelo CI, a partir do commit do `main`.
3. **Precisão do agrupamento**: o modelo pode juntar duas pessoas parecidas
   ou separar a mesma pessoa (óculos, idade, luz). Mitigação: limiar
   ajustável + correção manual em 1 clique (mesclar/mover/"não é esta
   pessoa") — o erro do modelo nunca é silencioso: o usuário vê e corrige.
4. **Modo web (demo)**: a chave do cofre vive no IndexedDB do navegador —
   protege contra leitura casual do perfil, não contra atacante com acesso
   ao perfil. O modo web é demonstração; a proteção completa é o app desktop.

## 8. Plano de resposta a incidente (baseline A26)

Ver `docs/INCIDENT-RESPONSE.md` (quem age, como conter, prazo, como
comunicar, como registrar). Resumo: vulnerabilidade no app → corrigir,
publicar release, avisar no CHANGELOG/advisory; cofre comprometido na
máquina do usuário → apagar o cofre no painel de privacidade e reescanear;
dependência comprometida → pinar na versão anterior ao incidente e conferir
tag + changelog + checksum (A35).

## 9. Exceções registradas

Nenhuma. Nenhum item obrigatório da baseline ficou em NÃO PASSA sem
correção — e nenhuma exceção foi autorizada pelo Manoel (não há nenhuma
autorizada para este projeto).

## 10. Histórico de auditoria

| Data | O quê | Resultado |
| ---- | ----- | --------- |
| 2026-12-10 | Auditoria pré-publicação (criação): baseline A1–A40 + D1–D5, teste adversário (`docs/TESTE-ADVERSARIO.md`), console silencioso por leitura real | Ver relatório final do lote 10/12 |
| 2026-12-10 | Auditoria dupla pós-publicação (frente 1): CodeQL #10 (`download-models.mjs`, file-system-race) e #8/#9 (`electron/vault.ts`, file-system-race) corrigidos de verdade — `existsSync` + uso trocado por tentativa com tratamento de ENOENT (`clearVault` e `loadVault` no mesmo padrão); #11 (http-to-file-access) mitigado com verificação SHA-256 do download contra MANIFEST (hashes conferidos contra o upstream em 10/12/2026) — o CodeQL fechou o #11 como corrigido no run do novo HEAD e re-detectou o mesmo fluxo na nova localização como #12, dispensado como falso positivo com esta evidência (URL fixa + allowlist fixa + hash verificado antes de gravar; o CodeQL não modela a verificação de hash como sanitizante); #2/#3 (BinaryArtifacts) dispensados como "won't fix" — os `.wasm` são byte-idênticos ao tarball oficial `@tensorflow/tfjs-backend-wasm` (ver §4.7) | Alertas #8/#9/#10/#11 fechados pelo novo run do CodeQL no novo HEAD; #12/#2/#3 dispensados com evidência; CI re-verificado verde no novo HEAD; testes 72/72 |
| 2026-12-10 | Baseline v2.7 (A32): Node 24.22.3 → 24.24.0 (release de segurança de 09/dez/2026, 17 CVEs) — `engines`, CI (`setup-node`), pages.yml, README e `scripts/setup-env.sh` (binário oficial 24.24.0) | CI re-verificado verde no novo HEAD |

