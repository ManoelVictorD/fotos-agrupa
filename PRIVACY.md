# Privacidade — Fotos Agrupa

- **Telemetria de terceiros: nenhuma.** Sem analytics, pixel ou fonte
  externa rastreável na demonstração.
- **Dado local fica local.** O que a interface guarda no navegador
  (localStorage/IndexedDB, quando usa) serve só ao funcionamento no
  próprio dispositivo, com expiração e caminho de apagar/exportar na
  própria interface quando há dado do usuário.
- **Minimização:** só o campo necessário à tarefa; nada de CPF, senha
  ou dado sensível em log, URL ou armazenamento em claro.
- **Base legal e finalidade:** execução da tarefa pedida pelo usuário;
  nenhum compartilhamento com terceiros além do serviço que o próprio
  usuário configurar explicitamente.
- **Direitos:** apagar os dados locais do navegador encerra o
  tratamento local; dúvidas pelo canal do SECURITY.md.
- **Atualização do app desktop:** o aplicativo empacotado consulta as
  Releases do GitHub para verificar versão nova (electron-updater).
  A requisição leva o endereço IP e a versão do app ao GitHub, sem
  nenhum dado do estado local, que nunca sai da máquina. A demo web
  não faz essa consulta.

## Programa de governança em privacidade (LGPD, art. 50), 2026-12-27

Rosto é dado pessoal sensível: a biblioteca guarda caminhos das fotos, embeddings de 128 dimensões, grupos e nomes que a pessoa atribui, tudo local e offline. Regras do programa: nenhum embedding sai da máquina, modelo de reconhecimento é baixado uma vez em instalação e não recebe foto, exportação em zip só por ação expressa e nome de pessoa é opcional. Risco avaliado: vazar a biblioteca revela quem aparece com quem; salvaguardas são cofre local, permissão restrita, descarte de embedding inválido e ausência de telemetria e de conta. Plano de incidente: apagar cópias vazadas da origem, trocar credenciais da máquina, avaliar comunicação conforme o art. 48 e registrar pelo `SECURITY.md`. Efetividade demonstrável: testes de cofre, IPC e agrupamento no CI, demo sem envio e revisão desta seção a cada rotação.
