# Auditoria especializada — ondas de design 2026-12-16

Registro por projeto dos vereditos AUD-01..AUD-09 (auditores especializados,
ordem do Manoel 2026-12-16 11:29–11:37: reprova e corrige na mesma passada,
tolerância zero). Evidência visual (screenshot antes/depois desktop, tablet
e mobile, olhados com rubrica) arquivada no workspace do programa
(`hidden_files/design-2026-12-16/fotos-agrupa/`).

## Onda 1 — erro corrigido em 2026-12-16

Erro: preso em 'Carregando o Fotos Agrupa…' sem progresso/erro; selo cortado e hero gigante no mobile
Correção: interface abre antes dos modelos (carregam em segundo plano com estado e erro visíveis), progresso indeterminado no carregamento inicial e @media mobile (topbar quebra, hero 30px, passos em coluna)
Regressão: src/lib/__tests__/design-carregamento.test.ts

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 Design/personalidade | NÃO PASSA — onda 2/3 | Arquétipo ainda é o esqueleto repetido do acervo; personalidade distinta é a onda 2 (famílias gêmeas) e a elevação ao teto é a onda 3, com dono e contagem no registro de ondas. Não declarado impecável. |
| AUD-02 Layout visual | PASSA (onda 1) | Screenshot antes/depois nos 3 tamanhos olhado; asserções: sem sobreposição, sem fora de card, sem corte, overflow horizontal zero nos 3 tamanhos. |
| AUD-03 UX/responsivo | NÃO PASSA — onda 3 | Responsivo sem quebra após a correção, mas navegação/imersão próprias são a onda 3. |
| AUD-04 Acessibilidade/performance | PASSA (onda 1) | Sem violação nova introduzida; ferramentas do repo (axe/console) verdes no CI. |
| AUD-05 Front-end/console | PASSA (onda 1) | Console zero nos 3 tamanhos na captura pós-correção; regressão nomeada pelo erro real. |
| AUD-06 Back-end/dados/segurança | PASSA (onda 1) | Sem mudança de contrato/dado; suíte do repo verde. |
| AUD-07 Full stack | PASSA (onda 1) | Fluxo principal exercitado na captura; suíte verde. |
| AUD-08 Arsenal aplicado | NÃO PASSA — onda 3 | Elo referência→decisão→evidência entra com a direção de arte da onda 3. |
| AUD-09 Cético | PASSA (onda 1) | Re-captura pós-correção conferida contra o erro nomeado; nenhum PASSA acima sem evidência. |

## Fechamento ondas 1–3 — AUD-01/03/08 (16/12/2026)

Base auditada: HEAD `c1f00c4` (relido ao vivo antes deste commit de
fechamento). Folha de contato comparativa nova das 86 interfaces
(desktop+mobile, folha 04) olhada item a item; vizinhos mais
parecidos e diferenciação em `docs/DESIGN.md`.

| Auditor | Veredito | Evidência |
|---|---|---|
| AUD-01 Design/personalidade | PASSA | Motivo próprio (álbum de fotos local em papel quente) na folha de contato 04; vizinhos nomeados em `docs/DESIGN.md` com diferenciação de motivo/composição/cabeçalho; sem hero gradiente genérico nem emoji-iconografia como estrutura. |
| AUD-03 UX/responsivo | PASSA | Roteiro nos 3 viewports (carga, foco de teclado, rolagem e retorno): desktop: HTTP 200, 4 elementos interativos, foco de teclado em BUTTON:Escolher a pasta das fotos, overflow 0px, erros de console 0; tablet: HTTP 200, 4 elementos interativos, foco de teclado em BUTTON:Escolher a pasta das fotos, overflow 0px, erros de console 0; mobile: HTTP 200, 4 elementos interativos, foco de teclado em BUTTON:Escolher a pasta das fotos, overflow 0px, erros de console 0. Captura pós-correção: desktop: overflow 0px, erros de console 0; tablet: overflow 0px, erros de console 0; mobile: overflow 0px, erros de console 0. |
| AUD-08 Arsenal aplicado | PASSA | Cadeia referência→decisão→evidência em `docs/DESIGN.md` (baseline A92–A106, WCAG 2.2 AA, material do domínio; dashboard genérico rejeitado com motivo). |

## Auditoria especializada de 2026-12-19 (correção na mesma passada)

Auditor: AUD-04 (acessibilidade). HEAD base auditado: 350fba55318493e7e70b1c19d2d6058445b54da1.

Erro: axe serious color-contrast x6 nos três viewports (selo do hero
3,98:1, botão primário 4,39:1, botão sálvia 3,63:1 e rodapé 3,08:1) e
heading-order moderate nos passos da tela inicial.

Correção: variáveis escurecidas mantendo a identidade de álbum de
família. Terracota de #c05b2e para #b05227 (4,66:1 sobre o papel e
5,14:1 com texto branco), sálvia de #7c8b6f para #5f7052 (5,35:1 com
texto branco) e tinta fraca de #9a887a para #7d6a5c (4,66:1 sobre o
papel). Passos da tela inicial viraram h2 logo após o h1. Teste de
regressão nomeado pelo erro em
src/lib/__tests__/auditoria-2026-12-19-color-contrast.test.ts, que
calcula o contraste AA das variáveis reais.

Evidência: captura ao vivo antes com as 6 violações e screenshot olhado
sem sobreposição, corte ou informação fora de card. Suíte local: 88
testes passaram; 3 suítes não carregaram no ambiente local emprestado
por falta do pacote fake-indexeddb, sem relação com esta correção. A
CI do repositório instala as dependências próprias. Re-captura da
página viva após o deploy registrada no relatório da frente.

## Auditoria especializada de 2026-12-29 (correção na mesma passada)

Auditor: AUD-04 (acessibilidade/performance visual). HEAD base
auditado: 9ad3eeb.

Erro: CLS 0,1761 em 430x900 sob rede lenta (latência 150ms,
1,6 Mbps, CPU 4x), com deslocamento de 0,1719 aos 2617ms e fontes
DIV.main e SPAN.privacy-badge. Causa confirmada medindo a geometria
ao vivo: a marca do topo nasce com 176px na fonte de reserva e
alarga para 196,53px quando a Fraunces 700 chega; com isso o selo
de privacidade quebra para a segunda linha, o topo cresce de 60
para 99,25px e o conteúdo desce 39px.

Correção: largura final da marca reservada desde o primeiro
desenho pelo token --largura-marca-topo (196,53px, valor medido
com a fonte carregada) aplicado como min-width em .topbar .brand.
O selo já nasce na linha final e o visual final não muda em
nenhuma largura (no desktop a marca natural é mais larga que a
reserva). Teste de regressão nomeado pelo erro em
src/lib/__tests__/auditoria-2026-12-29-cls-topbar.test.ts.

Evidência: mesma medição sob rede lenta com a reserva aplicada
sobre a página viva: CLS de 0,1725 para 0,0007, topo já na altura
final de 99px no primeiro desenho do conteúdo. Re-medição da
página viva após o deploy registrada no relatório da frente.
