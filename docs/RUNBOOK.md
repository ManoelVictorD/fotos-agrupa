# Runbook de operação: Fotos Agrupa

Procedimento derivado do README, dos workflows em `.github/workflows/`,
de `docs/SLO.md` e de `docs/ROLLBACK.md` deste repositório. O que não
existe aqui não entra neste roteiro.

## Escopo

Organizador local de fotos por pessoa, em duas superfícies: a
demonstração web no GitHub Pages, em
`https://manoelvictord.github.io/fotos-agrupa/`, e o aplicativo
desktop Electron com instaladores Linux gerados pelo CI. Não há
servidor, conta nem envio de foto: detecção e agrupamento rodam na
máquina de quem usa, a biblioteca vive cifrada com AES-256-GCM e a
chave fica no cofre do sistema operacional. O app empacotado só
consulta as Releases do GitHub para verificar atualização, sem dado
da biblioteca.

## Subida local

Conforme o README, com Node na versão indicada nele:

```bash
npm ci
npm run build
npm start
```

Isso compila o Electron e o renderer e abre o app desktop. Modo web
de desenvolvimento: `npm run dev`, em `http://localhost:5173`.
Instaladores Linux em `release/`: `npm run dist`. Os modelos faciais
vivem em `public/models/`, commitados para o app funcionar offline;
para baixá-los de novo, `node scripts/download-models.mjs`.

## Publicação

A demonstração web publica sozinha: o workflow `Deploy Pages` roda a
cada push na branch `main` e também aceita disparo manual. O
aplicativo desktop sai pelo workflow de release, disparado por tag
`v*.*.*`. O workflow `model-scan` vigia os modelos faciais em push,
pull request e na rotina semanal dele. Não há publicação manual fora
desses workflows.

Antes do push ou da tag, a suíte precisa estar verde: `npm test`,
`npm run lint`, `npm run typecheck` e `npm run build`, conforme o
README.

## Saúde e verificação

- O workflow `Monitoramento (uptime)` roda de hora em hora sobre a
  demonstração publicada. Alvo de `docs/SLO.md`: orçamento de erro
  mensal de 1% das verificações de uptime; falha só fecha com
  recuperação verificada, nunca por silêncio.
- Depois de publicar, abra a demonstração como visitante e carregue a
  biblioteca de demonstração: 12 fotos de 4 pessoas fictícias, 13
  rostos no total, com a contagem por pessoa do exemplo do README.
  Console do navegador limpo e nenhuma requisição para fora de
  localhost, que é a prova de privacidade do `console-check`.
- No desktop, abra o app, escaneie uma pasta pequena de teste e
  confira progresso, agrupamento e o painel de privacidade. Exportar
  por pessoa em ZIP remove EXIF e GPS por padrão; manter metadados é
  opção explícita na tela.

## Incidente

- Demonstração fora do ar: veja o último run do `Deploy Pages` e o
  monitoramento de uptime. Deploy falho mantém a versão anterior no
  ar; conteúdo errado publicado pede o rollback abaixo.
- Qualquer requisição de rede com foto, rosto, nome ou estatística é
  incidente de privacidade, não defeito comum: pare a publicação,
  preserve a evidência e trate pelo canal de `SECURITY.md`.
- Agrupamento errado em massa depois de troca de modelo: confira o
  `model-scan`, volte ao modelo anterior pelo rollback e só publique
  de novo com a biblioteca de demonstração batendo a contagem do
  README.
- Dado de quem usa nunca é tocado pela recuperação: fotos originais,
  cofre local cifrado e chave no cofre do sistema ficam fora de
  qualquer procedimento de deploy ou rollback. Apagar o cofre é ação
  de quem usa, no painel de privacidade, nunca da operação.
- Registre o observado, o commit ou a tag publicados e o horário
  antes de corrigir. Correção entra pelo fluxo normal, com CI verde,
  nunca por edição direta no artefato publicado.
- Vulnerabilidade ou segredo exposto nunca vai para issue pública:
  siga o canal privado de `SECURITY.md` e `docs/INCIDENT-RESPONSE.md`.

## Rollback

Conforme `docs/ROLLBACK.md`:

1. Identifique a última release ou tag boa em GitHub Releases.
2. Restaure o artefato dela: na demonstração, redeploy do commit da
   tag no Pages; no desktop, o instalador da release anterior. Sem
   tocar dado do usuário.
3. Verifique depois da restauração: demonstração abrindo com a
   biblioteca de exemplo agrupando certo, console limpo e suíte verde
   no commit restaurado; no desktop, o app abre e lê o cofre existente.
4. Registre causa e correção no `CHANGELOG.md` antes de nova release.
5. Exercite este roteiro a cada release maior.

## Contatos e papéis

- Mantenedor: conta `ManoelVictorD` no GitHub, dona deste repositório.
- Dúvida de uso e bug: templates de issue do repositório, sem dado
  pessoal nem segredo, conforme `SUPPORT.md`.
- Segurança: somente o relato privado descrito em `SECURITY.md`.
- Não há plantão, telefone nem e-mail de suporte publicados neste
  repositório; não prometa prazo que não esteja em `SUPPORT.md` ou em
  `docs/SLO.md`.
