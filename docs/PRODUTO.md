# Produto: Fotos Agrupa

Organização local de fotos por rosto: 100% offline e privada. Agrupa suas fotos por pessoa sem enviar nada para a nuvem.

## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## Arvore de oportunidade e solucao (OST) e North Star (ESP-01, 2026-12-24)

North Star (definicao registrada, sem telemetria afirmada; nenhuma coleta nova e prometida nem medida aqui): bibliotecas de fotos agrupadas por pessoa inteiramente na maquina do dono, com correcao manual possivel e nenhuma foto enviada para nuvem.

Oportunidades (dor real, antes de solucao):
1. Quem tem milhares de fotos sem ordem so encontra agrupamento por rosto subindo a vida da familia para a nuvem de uma empresa.
2. Assinatura e exposicao afastam quem quer privacidade, e a alternativa manual em pastas nunca termina.
3. Modelo erra: junta pessoas diferentes ou separa a mesma pessoa, e sem correcao manual o agrupamento vira bagunca nova.
4. Exportar foto com EXIF e GPS vaza localizacao da familia ao compartilhar o album.

Solucoes comparadas para essas oportunidades:
- App local que escaneia pasta com tetos de seguranca, detecta rostos e embeddings na maquina, agrupa por distancia com limiar ajustavel, permite nomear, mesclar e corrigir e exporta ZIP por pessoa sem EXIF por padrao: adotada. Motivo: entrega o agrupamento sem conta, sem servidor e sem enviar foto alguma.
- Sincronizacao com nuvem propria do autor para agrupar mais rapido: descartada. Motivo: destroi a promessa central de privacidade; velocidade nao compensa.
- Identificacao de quem e quem comparando com rede social: descartada. Motivo: agrupamento dentro da pasta nao e identificacao; cruzar com banco externo e outro produto e outro risco.
- Reagrupamento incremental ao adicionar fotos novas: adiada. Motivo: hoje o escaneamento recria a biblioteca; incremental entra com desenho que preserve correcoes manuais.

Teste de suposicao: Hipotese: se pelo menos 8 em cada 10 usuarios de teste agruparem a biblioteca de demonstracao e corrigirem um rosto movendo para outra pessoa sem ajuda, o fluxo esta claro; abaixo disso, melhorar correcao antes de novo recurso. Limiar e hipotese, sem amostra medida.

## Kano (ESP-01, 2026-12-24)

Classificacao como hipotese de produto, sem amostra de usuarios e sem nenhum coeficiente inventado (nada de satisfacao ou insatisfacao numerica sem pesquisa). Regras: funcionalidade Obrigatória incompleta reprova o lancamento; item Indiferente ou Reversa so entra com justificativa registrada na tabela, nunca por inercia.

| Funcionalidade real ou candidata | Classe Kano | Justificativa |
|---|---|---|
| Nenhuma foto, rosto, nome ou estatistica sai da maquina | Obrigatória | E a razao de existir; vazar reprova tudo. |
| Agrupamento por pessoa com limiar ajustavel na interface | Obrigatória | Sem agrupar, volta a pasta manual infinita. |
| Nomear, mesclar, mover rosto e marcar nao e esta pessoa | Obrigatória | Modelo erra; sem correcao o erro vira verdade. |
| Cofre local cifrado com AES-256-GCM e chave no cofre do sistema operacional | Obrigatória | Embedding e nome de familia em texto claro no disco e exposicao. |
| Exportar por pessoa em ZIP com EXIF e GPS removidos por padrao | Unidimensional | Quanto mais seguro o compartilhamento, mais uso real. |
| Busca por nome sem acento e filtro sem nome | Unidimensional | Achar a pessoa escala com o tamanho da biblioteca. |
| Biblioteca de demonstracao com 4 pessoas ficticias para testar sem expor as suas fotos | Atrativa | Provar sem entregar a propria familia surpreende e destrava o primeiro uso. |
| Telas proprias para fotos sem rosto e rostos sem grupo | Atrativa | Nada some: paisagem e rosto retirado tem lugar visivel. |
| Temas de cor da galeria | Indiferente | Nao muda agrupamento nem privacidade; so com justificativa de acessibilidade. |
| Upload opcional para melhorar o modelo com as suas fotos | Reversa | Publico deste produto rejeita por principio; so com justificativa impossivel no desenho atual, portanto fora. |

## CD3: custo de atraso dividido pela duracao (ESP-01, 2026-12-24)

Custo de atraso por semana em ordem de grandeza declarada como estimativa de trabalho (pontos relativos de dor, retrabalho ou risco por semana de espera; nao e receita medida nem promessa). Duracao e o tempo ate resultado utilizavel, em semanas. Razao e custo dividido pela duracao. Fila ordenada da maior razao para a menor:

| Ordem | Item candidato | Custo de atraso por semana (estimativa) | Duracao ate resultado utilizavel (semanas) | Razao CD3 |
|---|---|---|---|---|
| 1 | Teste de regressao do agrupamento da demonstracao com 13 rostos em 12 fotos | 60 | 1 | 60,0 |
| 2 | Exportacao com relatorio de privacidade do que foi removido de EXIF | 30 | 1 | 30,0 |
| 3 | Deteccao de fotos duplicadas por hash ja guardado | 50 | 2 | 25,0 |
| 4 | Reagrupamento incremental preservando nomes e correcoes manuais | 80 | 4 | 20,0 |
| 5 | Aviso de biblioteca desatualizada quando fotos originais somem da pasta | 40 | 2 | 20,0 |

## Pre-mortem (ESP-01, 2026-12-24)

Premissa: daqui a um ano este produto fracassou de forma espetacular e virou exemplo do que nao fazer. Causas plausiveis e especificas, cada uma convertida em mitigacao, sinal precoce ou decisao com dono:

1. Causa: Modelo junta duas pessoas parecidas e o usuario compartilha ZIP com foto de outra familia. Resposta: Mitigacao: correcao manual visivel, limiar ajustavel e conferencia antes de exportar; dono: mantenedor.
2. Causa: Usuario acha que o app e backup e apaga o original. Resposta: Decisao: declarar que nao copia fotos e nao recupera apagada; dono: mantenedor.
3. Causa: Chave do cofre se perde com troca de maquina e a biblioteca cifrada vira lixo. Resposta: Sinal precoce: relatos de troca de computador; mitigacao: painel de privacidade explicando o cofre e exportacao por pessoa; dono: mantenedor.
4. Causa: Pasta gigante trava o escaneamento e o usuario desiste no meio. Resposta: Mitigacao: tetos de 5.000 fotos e 50 MB por arquivo com barra de progresso; dono: mantenedor.
5. Causa: Manter EXIF por opcao explicita vaza GPS sem o usuario perceber o que marcou. Resposta: Mitigacao: remocao por padrao e opcao rotulada com consequencia; dono: mantenedor.
