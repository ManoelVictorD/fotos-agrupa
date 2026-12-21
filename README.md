# Fotos Agrupa

[![CI](https://github.com/ManoelVictorD/fotos-agrupa/actions/workflows/ci.yml/badge.svg)](https://github.com/ManoelVictorD/fotos-agrupa/actions/workflows/ci.yml)
[![Pages](https://github.com/ManoelVictorD/fotos-agrupa/actions/workflows/pages.yml/badge.svg)](https://github.com/ManoelVictorD/fotos-agrupa/actions/workflows/pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-terracotta.svg)](LICENSE)

**Suas fotos, organizadas por pessoa. Sem nuvem. Sem conta. Sem ninguém olhando.**

> Demonstração no ar: **https://manoelvictord.github.io/fotos-agrupa/** · app desktop (Electron) com instaladores Linux (AppImage + .deb) gerados pelo CI.

## A dor

Você tem milhares de fotos sem ordem — e a única forma de organizar por rosto que existe é subir a vida da sua família para a nuvem de uma empresa. Google Photos e Apple Photos fazem isso: as fotos saem do seu computador, vivem em servidores de terceiros e o agrupamento por rosto acontece lá fora. Quem não quer pagar assinatura nem expor a vida privada fica com pastas manuais — e nunca mais acha a foto de ninguém.

O **Fotos Agrupa** resolve isso de outro jeito: ele escaneia uma pasta do seu computador, encontra os rostos em cada foto com modelos rodando **na sua máquina** e agrupa tudo por pessoa — **sem conta, sem servidor e sem enviar foto alguma para lugar nenhum**
(o app empacotado só consulta as Releases do GitHub para verificar
atualização, sem dado da biblioteca).

## O que a v1 faz

- **Escaneia uma pasta** (Electron: diálogo do sistema; web: seletor de pasta) com tetos de segurança: até 5.000 fotos, 50 MB por arquivo, sem seguir symlink que escape da pasta.
- **Detecta rostos e calcula embeddings** (face-api.js: TinyFaceDetector + faceRecognitionNet, 128 dimensões) — tudo local, com barra de progresso.
- **Agrupa por pessoa** (distância euclidiana, limiar 0,5 ajustável na interface) e mostra cada pessoa com o rosto de capa, o número de fotos e o número de rostos.
- **Nomear, mesclar, corrigir**: dê nome a cada pessoa; junte dois grupos que são a mesma pessoa; mova um rosto para outra pessoa (ou para uma pessoa nova); marque "não é esta pessoa" quando o modelo errar.
- **Fotos sem rosto e rostos sem grupo**: telas próprias para paisagens/objetos e para os rostos que você tirou de um grupo.
- **Busca por nome** (sem acento, sem maiúscula) e filtro "sem nome".
- **Exportar por pessoa em ZIP**: as fotos de uma pessoa vão para uma pasta com o nome dela — o formato que qualquer pessoa entende. **EXIF/GPS é removido por padrão** na exportação (compartilhar o ZIP não vaza sua localização); manter os metadados originais é opção explícita na tela.
- **Biblioteca de demonstração**: 12 retratos gerados por IA de 4 pessoas fictícias (Lúcia, Rafael, Sofia e Carlos), para testar o agrupamento sem expor as suas fotos.
- **Cofre local criptografado**: a biblioteca (caminhos, hashes, embeddings, nomes e miniaturas) vive cifrada com AES-256-GCM; a chave fica no cofre do sistema operacional (DPAPI / Keychain / libsecret). O painel de privacidade mostra tudo isso e apaga o cofre em um clique.

## O que o app NÃO faz — de propósito

- **Não envia nada**: nenhuma foto, rosto, nome ou estatística sai da máquina. Não há servidor, conta, telemetria nem requisição de rede — a verificação de console do CI também falha se houver qualquer requisição para fora de localhost.
- **Não copia as suas fotos**: o app lê as fotos onde elas estão e guarda só o caminho, o hash SHA-256 e os embeddings faciais.
- **Não reconhece quem é quem na internet**: não há banco de rostos, não há comparação com foto de rede social, não há identificação — só agrupamento dentro da sua pasta.
- **Não é backup**: se você apagar a foto original, o app não a recupera. Use junto com o seu backup de sempre.

## Exemplo verificado à mão

Biblioteca de demonstração (12 fotos, 4 pessoas fictícias + 1 foto em dupla):

| Pessoa | Fotos | Rostos |
| ------ | ----- | ------ |
| Lúcia | 4 (3 sozinha + 1 em dupla) | 4 |
| Rafael | 3 | 3 |
| Sofia | 4 (3 sozinha + 1 em dupla) | 4 |
| Carlos | 2 | 2 |
| **Total** | **12 fotos** | **13 rostos** |

O agrupamento é o dado dos testes de ponta a ponta: o `console-check` do CI abre a demonstração, aguarda o agrupamento real e navega pelas telas — e falha se o console tiver qualquer mensagem ou se houver requisição externa.

## Como rodar em 5 minutos

Pré-requisito: **Node ≥ 24.24.0** (o patch de segurança vigente — ver `scripts/setup-env.sh`, que baixa o binário oficial para `~/workspace/toolchain` se o Node do sistema for mais antigo).

```bash
git clone https://github.com/ManoelVictorD/fotos-agrupa.git
cd fotos-agrupa
npm ci
npm run build        # compila o Electron (main + preload) e o renderer (Vite)
npm start            # abre o app desktop
```

Outros comandos:

```bash
npm run dev          # renderer em http://localhost:5173 (modo web)
npm test             # testes (Vitest)
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm run dist         # build + instaladores Linux (AppImage + .deb) em release/
npm run console-check # verificação A39 (precisa de CHROMIUM_EXECUTABLE)
```

Modelos faciais: os 3 modelos do face-api.js vivem em `public/models/` (commitados — o app precisa deles offline). Para baixá-los de novo: `node scripts/download-models.mjs`.

## Privacidade, em uma frase

Se você desligar a internet, o app continua funcionando exatamente igual — porque ele nunca precisou dela.

O modelo de ameaça completo está em [`THREAT-MODEL.md`](THREAT-MODEL.md) e a política de reporte de vulnerabilidade em [`SECURITY.md`](SECURITY.md). A arquitetura está em [`docs/architecture.md`](docs/architecture.md).

## Segurança

- **Canary token (A49):** tripwire de detecção — https://canarytokens.com/stuff/traffic/vuit0g0lkvnmo2noq7zmucvpr/contact.php, — se alguém acessar essa URL, um alerta vai para o e-mail de monitoramento do mantenedor.

## Roadmap

- [ ] Reagrupamento incremental ao adicionar fotos novas a uma biblioteca existente (hoje o escaneamento recria a biblioteca).
- [ ] Detecção de fotos duplicadas por hash (o hash já é guardado).
- [ ] Suporte a HEIC (conversão local) e a vídeos (extrair quadros).
- [ ] Agrupamento por data/evento ("todas as fotos desta viagem") ao lado do agrupamento por rosto.
- [ ] Instaladores Windows (.exe) e macOS (.dmg) no CI, além do Linux.
- [ ] Exportação direta para pastas no disco (sem passar pelo ZIP) no modo Electron.

## Licença

MIT — ver [`LICENSE`](LICENSE).




Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).

## Como usar

```bash
npm ci --ignore-scripts
npm start
npm run dev
```

Testes: rode a suíte do repositório antes de qualquer mudança (comando no `package.json`/CI). Contribuição: veja `CONTRIBUTING.md`.
