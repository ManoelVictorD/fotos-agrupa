# Política de segurança

## Reportar uma vulnerabilidade

**Não abra uma issue pública** para reportar uma vulnerabilidade de segurança.

Reporte de forma privada em [GitHub Security Advisories](https://github.com/ManoelVictorD/fotos-agrupa/security/advisories/new)
("Report a vulnerability"). Descreva o problema, os passos para reproduzir e,
se possível, o impacto.

## O que acontece depois

1. Confirmamos o recebimento em até 5 dias úteis.
2. Investigamos, corrigimos e publicamos a correção com crédito a quem reportou
   (se desejar).
3. Divulgamos a correção no CHANGELOG e, quando aplicável, em um advisory do
   GitHub.

## Escopo

Este projeto é um app desktop local: não há servidor, conta, nem dado
pessoal trafegando. A única rede do app empacotado é a checagem de
atualização nas Releases do GitHub (electron-updater), sem dado da
biblioteca. O escopo de segurança cobre o código do app (main,
preload e renderer), suas dependências, os modelos faciais locais e o
pipeline de CI (incluindo o deploy da demonstração no GitHub Pages). O
modelo de ameaça completo está em [`THREAT-MODEL.md`](THREAT-MODEL.md).

## Boas práticas para quem usa o app

- Os dados ficam no seu computador (cofre AES-256-GCM em `userData`, ou
  IndexedDB no modo web): caminhos, hashes, embeddings, nomes e miniaturas.
  Apagar o cofre no painel de privacidade apaga tudo — antes de trocar de
  computador, exporte os grupos em ZIP.
- As fotos originais nunca são tocadas nem copiadas: se você apagar a foto
  original, o app não a recupera. Mantenha o seu backup de sempre.
- Nunca abra uma biblioteca de demonstração ou um arquivo `.vault` de origem
  desconhecida: o cofre só deve conter a sua biblioteca.
- Os instaladores (AppImage/.deb) gerados pelo CI não são assinados por
  certificado (não há certificado de assinatura) — o sistema vai avisar
  isso na instalação. Baixe os instaladores só da aba Releases/Actions
  deste repositório.
