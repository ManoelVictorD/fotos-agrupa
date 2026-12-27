# SLO e recuperação — Fotos Agrupa

- **Objetivo:** demonstração/serviço disponível e íntegro; orçamento
  de erro mensal de 1% das verificações de uptime (quando há uptime).
- **Detecção:** workflow de uptime/console do CI; falha abre alerta e
  só fecha com recuperação verificada, nunca por silêncio.
- **Recuperação:** rollback pela release anterior (docs/ROLLBACK.md);
  dado local do usuário não é tocado pela recuperação.
- **Revisão:** SLO e orçamento revistos a cada rotação de especialistas.

## Limitação adaptativa no cliente (ESP-10, A183), 2026-12-27

Foto, embedding e nome de pessoa nunca entram em requisição; a
varredura e o agrupamento são locais. O único cliente de rede é a
consulta de versão nova nas Releases do GitHub. Janela declarada de
12 horas, fator 2, memória persistida em `freio-atualizacao.json`:
recusa repetida por cota ou sobrecarga transforma a abertura
seguinte em recusa local, sem rede, até a janela virar. Código em
`src/lib/freioAtualizacaoFotos.ts`, ligado no processo principal
antes da chamada de atualização.
