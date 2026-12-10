# Teste adversário — Fotos Agrupa (baseline A21)

> Executado antes da primeira publicação (2026-12-10). Método: tentar
> quebrar o sistema como atacante — injeção, traversal, bypass, vazamento
> de dado, negação de serviço — e registrar vetor, resultado e correção.
> Vetor burlado sem correção = projeto não sobe.

## Vetores tentados

| # | Vetor | Como foi tentado | Resultado | Correção |
| - | ----- | ---------------- | --------- | -------- |
| 1 | Path traversal no `photo:read` | Pedir `../../../etc/passwd` e `~/.ssh/id_ed25519` via IPC | **Bloqueado** — `resolveSafePath` rejeita fora das raízes (teste `paths.test.ts`) | — |
| 2 | Symlink escapando da pasta | Symlink na pasta escaneada apontando para fora | **Bloqueado** — `realpath` + prefixo rejeita (teste `scanner.test.ts`) | — |
| 3 | Nome de pessoa com `/` e `..` | Renomear para `../../etc` e `a/b` | **Bloqueado** — `isValidPersonName` rejeita; exportação usa `sanitizeExportName` (teste `validate.test.ts`) | — |
| 4 | Nome de arquivo malicioso no ZIP | Foto chamada `../../etc/passwd` dentro do ZIP | **Bloqueado** — nomes sanitizados, sem `/` (teste `exportZip.test.ts`) | — |
| 5 | Foto gigante / corrompida | Arquivo de 60 MB e JPEG inválido na pasta | **Tratado** — teto de 50 MB pula o arquivo; foto ilegível é pulada sem quebrar o lote (teste `scanPipeline.test.ts`) | — |
| 6 | Milhares de fotos | Pasta com 5.000+ fotos | **Tratado** — teto de 5.000, com `truncated: true` reportado | — |
| 7 | Cofre adulterado | Trocar bytes do `.vault` | **Bloqueado** — tag GCM inválida, abertura falha (teste `vault.test.ts`) | — |
| 8 | Cofre lido em claro | Abrir o arquivo `.vault` num editor | **Bloqueado** — conteúdo cifrado, sem texto legível (teste `vault.test.ts`) | — |
| 9 | XSS via nome de pessoa | Nome `<img src=x onerror=alert(1)>` | **Bloqueado** — React escapa o texto; validação rejeita `<`? (ver nota) | Nota abaixo |
| 10 | Requisição externa | Abrir o demo e observar a rede | **Bloqueado** — `connect-src 'self'` (só a mesma origem) + `console-check` falha se houver requisição fora de localhost | — |
| 11 | Framing (clickjacking) | Embutir o demo num `<iframe>` | **Bloqueado** — frame-buster quebra para fora (modo web); Electron não permite framing | — |
| 12 | Foto sem rosto / foto duplicada | Pasta com paisagem e com a mesma foto 2× | **Tratado** — sem rosto vai para a tela própria; duplicata por hash não é processada 2× | — |
| 13 | Dependência maliciosa | Grep no lockfile pelas versões comprometidas (A36) | **Limpo** — nenhuma versão comprometida conhecida | — |
| 14 | Segredo no código | Gitleaks (histórico completo) + secret scanning | **Limpo** — 0 alertas | — |

## Nota sobre o vetor 9 (XSS via nome)

O React escapa todo texto renderizado, então `<img onerror>` vira texto
visível — não executa. A validação de nome (`isValidPersonName`) não proíbe
`<` e `>` explicitamente porque o escape do React já neutraliza; a
exportação sanitiza o nome para uso como pasta. Se um dia o nome for usado
em contexto que não escapa (ex.: `dangerouslySetInnerHTML` — proibido neste
projeto), a validação precisa endurecer. Registrado como risco residual
baixo, não como vetor aberto.

## Conclusão

14 vetores tentados, 0 burlados sem correção. O projeto sobe.
