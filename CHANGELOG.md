# Changelog — Fotos Agrupa

## [Não lançado]

### Corrigido
- Baseline visual atualizada após a remoção de travessão do texto visível, com captura revisada e teto de diff intacto (auditoria quíntupla de 2026-12-25).
- ESP-17 (2026-12-21): `src/index.css` de 855 linhas fatiado por responsabilidade em `src/css/` (5 fatias, maior com 198 linhas), cascata identica byte a byte; guarda anti-monolito passou a varrer `.css` e teste novo trava teto de 800 linhas e ordem dos imports.

### Adicionado
- Qualidade adaptativa por GPU medida (A169, 2026-12-23): tier define backend de deteccao (WebGL, wasm ou cpu) e tamanho de entrada, com benchmark de tempo de inferencia e fallback visivel sem WebGL no progresso do escaneamento.
- Elevações ESP-01–21 aplicadas (2026-12-18): molde universal de especialistas, catálogo de boas práticas por disciplina, release fechada com SBOM/atestação, acessibilidade de teclado e transversal de repositório.

Todas as mudanças relevantes deste projeto, em ordem cronológica inversa.
Formato: `tipo(escopo): descrição` (commits convencionais).

## [1.0.0] — 2026-12-10

Primeira versão pública (lote noturno de 10/12/2026).

### Adicionado

- App desktop (Electron 45 + React 19 + Vite 6): escaneamento de pasta,
  detecção facial local (face-api.js), agrupamento por pessoa, grade de
  pessoas, vista de pessoa com lightbox e caixas de rosto.
- Correção manual: renomear, mesclar grupos, mover rosto, "não é esta pessoa",
  rostos sem grupo, fotos sem rosto, ignorar foto.
- Busca por nome (sem acento) + filtro "sem nome" + limiar de agrupamento
  ajustável com reagrupamento (preserva nomes por maioria).
- Exportação de um grupo em ZIP (pasta com o nome da pessoa).
- Cofre local AES-256-GCM (chave no cofre do SO via safeStorage; fallback
  arquivo 0600 documentado) + painel de privacidade com apagar-tudo.
- Biblioteca de demonstração: 12 retratos gerados por IA de 4 pessoas
  fictícias, com agrupamento verificado de ponta a ponta.
- Demo web no GitHub Pages (mesmo renderer, modo navegador com IndexedDB).
- CI completo: lint, testes, build, pacote Electron (AppImage + .deb),
  npm audit, Gitleaks, Trivy, Semgrep + CodeQL security-extended (SARIF),
  dependency review, SBOM CycloneDX, actions.lock, zizmor, Scorecard,
  console silencioso (A39) e monitoramento de uptime.
- Documentação: README, SECURITY.md, THREAT-MODEL.md, `docs/architecture.md`,
  `docs/TESTE-ADVERSARIO.md`, `docs/INCIDENT-RESPONSE.md`.
