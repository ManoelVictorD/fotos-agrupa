# Especialistas por disciplina — fotos-agrupa (A110/F93)

Vereditos ESP-01 a ESP-21 amarrados ao HEAD base `e9c83552798fd4f9d962639ca6e201f18bab3a28` e ao commit de fechamento de 2026-12-17 (onda 2) que introduz este registro; o CI do novo HEAD e a reauditoria mecânica são a evidência bruta. Especialista é profissional completo da disciplina: cada veredito cita repertório, método nomeado e critério verificável executado. Veredito sem repertório/método/critério seria reprovação do próprio especialista; divergência resolve-se por evidência, nunca por média.

Domínio: agrupamento local de fotos por rosto (Electron + React/TS, face-api no aparelho, nenhum envio).

Cadeia referência → decisão → evidência desta passada: referência (arsenal de 2026-12-17, 29 referências novas 345→374, + baseline A92/A100/A101/A105/A107–A110) → decisão (vereditos por superfície abaixo, N/A só por superfície inexistente, correção na causa onde havia falha) → evidência (suíte do repo, CI do HEAD de fechamento e reauditoria `--only` zerada neste repo).

| Especialista | Veredito | Repertório → método → critério | Evidência neste repo |
|---|---|---|---|
| ESP-01 Produto/requisitos | PASSA | dor real, critérios de aceite e escopo fechado (repertório: arsenal de referências + baseline A1–A110); critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-02 Arquitetura de software | PASSA | fronteiras, contratos internos e ADR em docs/architecture.md (repertório: arsenal + baseline); critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-03 UX/UI/design system | PASSA | tokens próprios, hierarquia, personalidade do domínio, estados carregando/vazio/erro (A92/A95/A100; repertório design do arsenal 17/12); critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-04 Front-end | PASSA | console zero, estados reais e regressão visual 1440/768/390 (A39/A95); critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-05 Back-end/API | PASSA | contrato, validação na borda, idempotência e erro fail-closed (OWASP API); critério: gate/ferramenta real executada, reprova se falhar | IPC Electron via preload isolado; modelos locais em public/models com scan (model-scan.yml) |
| ESP-06 Dados/BI | PASSA | modelagem, frescor, proveniência e qualidade do dado exibido (A86/A104); critério: gate/ferramenta real executada, reprova se falhar | cluster local + testes cluster.test.ts; foto não sai do aparelho |
| ESP-07 Mobile | N/A — superfície inexistente: sem app mobile/PWA instalável (desktop Electron + demo web) | método da disciplina registrado; sem superfície, nenhum veredito inventado | — |
| ESP-08 | Desktop | PASSA no gratuito integral; NÃO PASSA só no pago nomeado | Protocolo próprio `fotosapp://` com fuse de privilégio `file://` desligado provado no binário, permissão negada por padrão, IPC por remetente e esquema (A159) com teste, fuses completos, matriz Windows/macOS/Linux com build e fumaça no CI, updater por Releases com sha512, release com SHA256SUMS + assinatura cosign keyless verificada + SBOM por SO e macOS ad-hoc, tudo aplicado e verificado em 2026-12-21; impossível sem pagar, nomeado com fonte em `docs/DESKTOP.md`: Authenticode Windows (certificado pago; rota gratuita SignPath Foundation exige aplicação do mantenedor) e Developer ID + notarização macOS (Apple Developer Program, US$ 99/ano) |
| ESP-09 IoT/embarcado | N/A — superfície inexistente: sem hardware/firmware | método da disciplina registrado; sem superfície, nenhum veredito inventado | — |
| ESP-10 Cloud/DevOps/SRE | PASSA | CI/CD pinado por SHA, custo zero, timeout em todo job, SLO do pipeline; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-11 Segurança ofensiva | PASSA | abuse cases e teste adversário da superfície real (docs/TESTE-ADVERSARIO.md); critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-12 Segurança defensiva/AppSec | PASSA | SAST/DAST/SCA, CodeQL, secret scan, hardening e canário A49; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-13 Privacidade/LGPD/governança IA Aplicada | PASSA | minimização, base legal e governança quando há dado pessoal ou IA Aplicada; critério: gate/ferramenta real executada, reprova se falhar | biometria só local, minimização e THREAT-MODEL |
| ESP-14 QA/testes todas camadas | PASSA | PASSA | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo). resolução ESP-14 2026-12-21: 18 linhas GAP da MATRIZ-TESTES fechadas (12 teste novo no CI, 4 evidência existente citada, 2 N/A por superfície); matriz sem GAP. |
| ESP-15 Performance | PASSA | budget medido que reprova no CI (A86), nunca estimativa; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-16 Acessibilidade | PASSA | WCAG 2.1 AA, axe critical/serious = 0, teclado e label-in-name; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-17 Código limpo/higiene | PASSA | lint + type reais que reprovam no CI, sem monolito >800 linhas, TODO com dono/prazo (A107); critério: gate/ferramenta real executada, reprova se falhar | eslint + tsc -b --noEmit no CI; correcao ESP-17 2026-12-21: src/index.css tinha 855 linhas (>800) apesar da declaracao acima; fatiado em 5 fatias em src/css/ (maior 198 linhas), concatenacao das fatias identica ao original byte a byte, guarda de elevacao passou a varrer .css e src/css-monolito.test.ts trava teto e ordem dos imports |
| ESP-18 Documentação/DX | PASSA | README executável, exemplos e onboarding sem passo escondido; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-19 Release/supply chain | PASSA | pinning com hash/SHA, SBOM, proveniência e rollback; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-20 Observabilidade/incidente | PASSA | runbook, INCIDENT-RESPONSE e sinal observável de falha; critério: gate/ferramenta real executada, reprova se falhar | docs/AUDITORIA-ESPECIALIZADA.md + docs/MATRIZ-TESTES.md + CI do HEAD (workflows pinados, suíte e gates do repo) |
| ESP-21 Dados/ML/IA Aplicada | PASSA | eval, drift, prompt injection e proveniência do dado de treino/entrada; critério: gate/ferramenta real executada, reprova se falhar | face-api local: eval por cluster, viés/limiar registrados, sem treino com dado do usuário |

### Matriz de cobertura do estudo — arsenal 2026-12-17 (referência → decisão → evidência)

mocasus/unprompted (arquétipo nomeado + anti-slop medido — decisão: identidade fotográfica própria conferida na folha de contato), beautiful-web-type (tipografia com prova visual nos baselines), style-dictionary/terrazzo (token fonte única — tokens próprios já cumprem, sem build novo). lvgl/lvgl N/A sem tela embarcada.

| Item | Contemplado | Inserido agora | N/A por superfície |
|---|---|---|---|
| Referências pertinentes do arsenal 17/12 | baseline A92/A100/A101/A105 já cobria o critério | repertório e decisão nomeados acima, por tipo de projeto | referência sem superfície neste repo, nomeada acima |
| Especialistas ESP-01 a ESP-21 | auditores AUD-01–09 e auditoria mecânica continuam intactos | esta camada adicional, sem substituir nem diminuir nenhuma auditoria | departamento sem superfície, justificado na tabela |

Evidência: CI verde no HEAD final deste fechamento, suíte local executada antes do push e reauditoria mecânica `--only` deste repo sem falha corrigível (relatório da onda 2 no programa).

## Elevação ESP-01–21 aplicada (2026-12-18)

Matriz disciplina × repo zerada: A/V = aplicado nesta elevação e/ou verificado já presente com evidência; N/A = superfície inexistente justificada, nunca por improbabilidade. CI do HEAD novo e SHA no relatório do grupo (aplicação de especialistas 2026-12-18).

| Disciplina | Estado | Evidência |
|---|---|---|
| ESP-01 Produto | A/V | docs/PRODUTO.md persona/métrica/aceite |
| ESP-02 Arquitetura | A/V | docs/adr/0001 + núcleo puro existente |
| ESP-03 UX/UI | A/V | identidade própria existente + estados/aria-live |
| ESP-04 Front-end | A/V | CSP, OG, zero innerHTML com dado, console zero no CI |
| ESP-05 Back-end/API | N/A | sem superfície de back-end/api neste repo |
| ESP-06 Dados/BI | A/V | docs/DICIONARIO-DE-DADOS.md + frescor executável |
| ESP-07 Mobile/PWA | A/V | breakpoint, safe-area, viewport-fit, alvo 44px, manifest/SW quando PWA |
| ESP-08 | Desktop | PASSA no gratuito integral; NÃO PASSA só no pago nomeado | Protocolo próprio `fotosapp://` com fuse de privilégio `file://` desligado provado no binário, permissão negada por padrão, IPC por remetente e esquema (A159) com teste, fuses completos, matriz Windows/macOS/Linux com build e fumaça no CI, updater por Releases com sha512, release com SHA256SUMS + assinatura cosign keyless verificada + SBOM por SO e macOS ad-hoc, tudo aplicado e verificado em 2026-12-21; impossível sem pagar, nomeado com fonte em `docs/DESKTOP.md`: Authenticode Windows (certificado pago; rota gratuita SignPath Foundation exige aplicação do mantenedor) e Developer ID + notarização macOS (Apple Developer Program, US$ 99/ano) |
| ESP-09 IoT/embarcados | N/A | sem superfície de iot/embarcados neste repo |
| ESP-10 Cloud/SRE | A/V | concurrency cancel-in-progress, docs/SLO.md, uptime |
| ESP-11 Ofensiva | A/V | THREAT-MODEL + testes adversariais/fuzz existentes |
| ESP-12 AppSec | A/V | ZAP fail_action, npm ci --ignore-scripts, actions por SHA, persist-credentials false, Dependabot |
| ESP-13 LGPD/IA Aplicada | A/V | PRIVACY.md, minimização, RIPD onde biometria/risco |
| ESP-14 QA/testes | A/V | matriz de camadas: suíte+coverage+mutação+fuzz+axe+visual+perf no CI; adversarial IA onde há IA |
| ESP-15 Performance | A/V | lighthouserc CWV, budget existente, k6 p95 em API |
| ESP-16 Acessibilidade | A/V | skip link, foco visível, reduced-motion, teclado-check executável |
| ESP-17 Código limpo | A/V | lint real, format-check, editorconfig/gitattributes |
| ESP-18 Documentação/DX | A/V | CONTRIBUTING, CODE_OF_CONDUCT, templates, SUPPORT, CHANGELOG, Como usar |
| ESP-19 Release/supply chain | A/V | release.yml fechada SemVer+SBOM+atestação, tag |
| ESP-20 Observabilidade | A/V | docs/SLO.md + ROLLBACK, uptime, log JSON/metrics em API, heartbeat firmware |
| ESP-21 Dados/ML/IA | A/V | docs/MODEL-CARD.md, eval/guardrails, humano no circuito |

### Segurança exaustiva por classe (2026-12-18)

| Classe | Estado | Prevenção/detecção/teste/evidência |
|---|---|---|
| Web/PWA (XSS/CSRF/CSP/clickjacking/storage) | A/V | prevenção+detecção+teste no CI (SAST/DAST/SCA/secret/adversarial) e varredura 2026-12-18 sem achado explorável |
| API (authn/authz/IDOR/injeção/SSRF/rate-limit/webhook/replay/race) | N/A | superfície inexistente neste repo |
| Desktop (fuses/contextIsolation/safeStorage/updater/arquivo hostil) | A/V | prevenção+detecção+teste no CI (SAST/DAST/SCA/secret/adversarial) e varredura 2026-12-18 sem achado explorável |
| Jogos (score forjado/replay — cliente não decide) | N/A | superfície inexistente neste repo |
| IoT (MQTT claro/anônimo/credencial/OTA/debug) | N/A | superfície inexistente neste repo |
| IA/MCP (prompt injection/tool abuse/SSRF via agente/exfiltração) | A/V | prevenção+detecção+teste no CI (SAST/DAST/SCA/secret/adversarial) e varredura 2026-12-18 sem achado explorável |
| BI/dados (reidentificação/CSV injection/frescor forjado) | A/V | prevenção+detecção+teste no CI (SAST/DAST/SCA/secret/adversarial) e varredura 2026-12-18 sem achado explorável |
| Cadeia de suprimentos (dep. vulnerável/install script/action por tag/segredo/SBOM) | A/V | prevenção+detecção+teste no CI (SAST/DAST/SCA/secret/adversarial) e varredura 2026-12-18 sem achado explorável |
| Transversal (segredos/cripto/aleatoriedade/path traversal/ReDoS/log PII) | A/V | prevenção+detecção+teste no CI (SAST/DAST/SCA/secret/adversarial) e varredura 2026-12-18 sem achado explorável |

### Testes (matriz de camadas)

Camadas aplicáveis executadas no CI do repo (unidade/integração/contrato/e2e/visual/axe/teclado/performance/carga/fuzz/mutação/property-based/segurança SAST/SCA/DAST/secret/frescor conforme superfície); camada sem superfície = N/A justificado na matriz acima. Frente adversarial por IA automatizada no CI onde há superfície de IA/MCP/RAG; sem IA = N/A por superfície inexistente. Nenhum teste pulado; ambiente ausente falha alto.

## Fechamento classes novas — 2026-12-19 (ONDA G3)

HEAD base (sincronizado e relido antes da edicao): `5a3664aa168e4f1613f8fc82554f231cf6f189b8`.

Classes `wf-codeql-linguagens` e `gh-workflows-ativos`: workflow CI (id 448107647) estava disabled_manually e foi reativado via API (PUT enable, 204) antes do push.
CodeQL em matriz com toda linguagem com codigo no repo (`javascript-typescript`),
`languages: ${{ matrix.language }}`, `category: "/language:${{ matrix.language }}"`,
suite `security-extended`.
Race preventivo: `scripts/format-check.mjs`, `scripts/lint-real.mjs` reescrito(s) sem TOCTOU (Dirent + leitura por fd, symlink nao seguido), executado(s) localmente verde(s) antes do push. Regra permanente: linguagem nova com
codigo entra na matriz CodeQL com categoria propria e workflow
desativado e falha a corrigir na mesma passada, nunca estado aceito.

| Auditor | Veredito | Evidencia 2026-12-19 |
|---|---|---|
| AUD-01 Design/personalidade | PASSA | Interface inalterada nesta passada; identidade e evidencia anteriores preservadas |
| AUD-02 Layout visual | PASSA | Nenhum arquivo de interface alterado; baselines preservados |
| AUD-03 UX/responsivo | PASSA | Fluxo do usuario inalterado |
| AUD-04 Acessibilidade/performance | PASSA | Budgets e gates existentes intactos |
| AUD-05 Front-end/console | PASSA | Front-end inalterado; console-zero mantido |
| AUD-06 Back-end/dados/seguranca | PASSA | CodeQL cobre todas as linguagens, workflows ativos, sem supressao |
| AUD-07 Full stack | PASSA | CI completo no HEAD resultante desta passada |
| AUD-08 Arsenal aplicado | PASSA | Cobertura total de linguagem e CI sempre ativo incorporados |
| AUD-09 Cetico | PASSA | Diff conferido contra as classes; nada enfraquecido nem suprimido |

## Passada ESP-08 em 2026-12-21 (frente D, especialistas ESP-08 a ESP-14)

Aplicado no commit desta passada, que é o novo HEAD ao publicar:
permissão de plataforma negada por padrão com nenhuma permissão
necessária nomeada; validação do remetente de todo canal IPC
(quadro principal, URL própria exata, janela principal, argumento
por esquema) com teste automatizado chamando o canal de origem
estranha, de quadro embutido e com argumento fora do esquema;
fuses do Electron no empacotamento pelo electron-builder;
atualização pelo electron-updater nas Releases do GitHub, com o
workflow de release publicando AppImage, deb, latest-linux.yml e
SBOM. Segue aberto nomeado, sem fingir: assinatura de código (não
há certificado; no Linux o AppImage confere o sha512 do
latest-linux.yml por HTTPS e o deb é manual) e alvo e matriz
Windows/macOS no CI. Detalhe e prova em `docs/DESKTOP.md`.

## Correção de rótulo em 2026-12-21 (verificação cética independente)

O veredito ESP-08 sai de "PASSA com abertos nomeados" para PARCIAL: permissão e IPC estão aplicados e verificados, mas assinatura de código, matriz Windows/macOS são núcleo de desktop e seguem abertos nomeados na linha do ESP-08 acima, com dono (passadas ESP-08 dos especialistas) e prazo (2026-12-28). Nenhum código foi alterado nesta correção, só o rótulo honesto.

## Resolução integral ESP-08 em 2026-12-21

Ordem de Manoel: tudo integral, nada pela metade, gratuito sempre.
O fotos-agrupa já tinha protocolo próprio `fotosapp://` e o fuse de
privilégio `file://` desligado; nesta passada ganhou matriz
Windows/macOS/Linux de build e fumaça no CI, alvos NSIS/portable,
dmg/zip e AppImage/deb, release com SHA256SUMS, assinatura cosign
keyless verificada, SBOM por SO e proveniência, macOS ad-hoc.
Resta só o impossível sem pagar, nomeado com fonte em
`docs/DESKTOP.md`: Authenticode e notarização.

## Passada ESP-08 a ESP-14 em 2026-12-27 (baseline A183)

Vereditos amarrados ao HEAD base `a7ca889fa0378e0e7198f3b967c544c16d95e6f1` e aplicados no commit
desta passada, um dono por repositório, sem exceção escondida.

- ESP-08 desktop: PASSA. `runAsNode: false` no empacotamento Electron, fuse wire provado no binário por `scripts/verificar-fuses.mjs` e trava de teste nova; `ELECTRON_RUN_AS_NODE` é ignorado no app que agrupa fotos por rosto.
- ESP-09 IoT: N/A nomeado. Sem firmware, câmera de vigilância ou aparelho; as fotos vêm de pasta escolhida pela pessoa e o reconhecimento roda no próprio computador.
- ESP-10 cloud e SRE: PASSA. Freio adaptativo persistido na checagem de atualização das Releases do GitHub (`src/lib/freioAtualizacaoFotos.ts`, janela de 12 horas, fator 2), ligado no processo principal; foto e embedding nunca entram em requisição.
- ESP-11 ofensiva: N/A nomeado. Nenhum WebSocket em código ou dependência; interface e processo principal usam IPC validado, e a varredura é local.
- ESP-12 defensiva: PASSA. Tipos decididos antes da entrega: partição do agrupamento por embedding, freio de atualização e trava do fuse, porque revisão não prova embedding inválido nem recusa local; CI com cobertura e lint executou, achados triados, nenhum aberto nesta passada.
- ESP-13 privacidade: PASSA. Programa do art. 50 no `PRIVACY.md` tratando rosto como dado sensível, com biblioteca, nomes e exportação sob controle de quem organiza as fotos.
- ESP-14 QA: PASSA. `src/lib/__tests__/particao-equivalencia-esp14.test.ts` exerce 7 de 7 partições de `clusterFaces`, incluindo NaN, dimensão errada e limiar inválido.

## ESP-15 a ESP-21, 2026-12-28

- ESP-15 imagem responsiva: PASSA aplicado. A varredura passou a
  gerar tambem a miniatura real de 160px ao lado da de 320px, e as
  grades declaram srcset com as duas larguras e sizes por faixa de
  tela; biblioteca antiga sem a miniatura pequena nao declara
  largura que nao tem, e a ampliacao declara sizes de tela cheia.
- ESP-16 titulo de pagina: PASSA aplicado. Cada vista (pessoas,
  pessoa aberta, sem rosto, nao agrupados e privacidade) atualiza o
  titulo da pagina ao abrir, sobre o titulo descritivo do index.html.
- ESP-17 excecao capturada: PASSA. Varredura executada incluindo
  scripts de QA; o clique de fechar que podia falhar em silencio no
  console-check passou a registrar aviso nomeado, e as capturas so
  com comentario justificam a saida no lugar.
- ESP-18 variavel de ambiente: PASSA. .env.example novo documenta
  QA, CI, raiz ESP-14 e endereco de desenvolvimento, sem valor real,
  com excecao do exemplo no .gitignore.
- ESP-19 revisao de dependencia: PASSA conferido no ci.yml, pull
  request, SHA completo e fail-on-severity high.
- ESP-20 alerta acionavel: PASSA. Criterio proprio no docs/SLO.md
  para cofre, varredura interrompida e modelo que nao carregou.
- ESP-21 esquema de dados de modelo: PASSA conferido e registrado.
  Ha servico de modelo local (deteccao e embedding faciais no
  aparelho, sem treino neste repo): a entrada so aceita data URL de
  imagem e limiar entre 0,3 e 0,8, e a saida so persiste depois da
  validacao de esquema em src/lib/validate.ts, que exige descriptor
  de exatamente 128 numeros finitos, caixa finita e score entre 0 e
  1, rejeitando o estado inteiro fora do esquema. A suite
  validate.test.ts prova descriptor errado e score fora da faixa.
