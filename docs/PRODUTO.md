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

## Árvore de oportunidade e solução (OST) e North Star (ESP-01, 2026-12-24)

North Star (definição registrada, sem telemetria afirmada; nenhuma coleta nova é prometida nem medida aqui): bibliotecas de fotos agrupadas por pessoa inteiramente na máquina do dono, com correção manual possível e nenhuma foto enviada para nuvem.

Oportunidades (dor real, antes de solução):
1. Quem tem milhares de fotos sem ordem só encontra agrupamento por rosto subindo a vida da família para a nuvem de uma empresa.
2. Assinatura e exposição afastam quem quer privacidade, e a alternativa manual em pastas nunca termina.
3. Modelo erra: junta pessoas diferentes ou separa a mesma pessoa, e sem correção manual o agrupamento vira bagunça nova.
4. Exportar foto com EXIF e GPS vaza localização da família ao compartilhar o álbum.

Soluções comparadas para essas oportunidades:
- App local que escaneia pasta com tetos de segurança, detecta rostos e embeddings na máquina, agrupa por distância com limiar ajustável, permite nomear, mesclar e corrigir e exporta ZIP por pessoa sem EXIF por padrão: adotada. Motivo: entrega o agrupamento sem conta, sem servidor e sem enviar foto alguma.
- Sincronização com nuvem própria do autor para agrupar mais rápido: descartada. Motivo: destrói a promessa central de privacidade; velocidade não compensa.
- Identificação de quem é quem comparando com rede social: descartada. Motivo: agrupamento dentro da pasta não é identificação; cruzar com banco externo é outro produto e outro risco.
- Reagrupamento incremental ao adicionar fotos novas: adiada. Motivo: hoje o escaneamento recria a biblioteca; incremental entra com desenho que preserve correções manuais.

Teste de suposição: Hipótese: se pelo menos 8 em cada 10 usuários de teste agruparem a biblioteca de demonstração e corrigirem um rosto movendo para outra pessoa sem ajuda, o fluxo está claro; abaixo disso, melhorar correção antes de novo recurso. Limiar é hipótese, sem amostra medida.

## Kano (ESP-01, 2026-12-24)

Classificação como hipótese de produto, sem amostra de usuários e sem nenhum coeficiente inventado (nada de satisfação ou insatisfação numérica sem pesquisa). Regras: funcionalidade Obrigatória incompleta reprova o lançamento; item Indiferente ou Reversa só entra com justificativa registrada na tabela, nunca por inércia.

| Funcionalidade real ou candidata | Classe Kano | Justificativa |
|---|---|---|
| Nenhuma foto, rosto, nome ou estatística sai da máquina | Obrigatória | É a razão de existir; vazar reprova tudo. |
| Agrupamento por pessoa com limiar ajustável na interface | Obrigatória | Sem agrupar, volta a pasta manual infinita. |
| Nomear, mesclar, mover rosto e marcar não é esta pessoa | Obrigatória | Modelo erra; sem correção o erro vira verdade. |
| Cofre local cifrado com AES-256-GCM e chave no cofre do sistema operacional | Obrigatória | Embedding e nome de família em texto claro no disco é exposição. |
| Exportar por pessoa em ZIP com EXIF e GPS removidos por padrão | Unidimensional | Quanto mais seguro o compartilhamento, mais uso real. |
| Busca por nome sem acento e filtro sem nome | Unidimensional | Achar a pessoa escala com o tamanho da biblioteca. |
| Biblioteca de demonstração com 4 pessoas fictícias para testar sem expor as suas fotos | Atrativa | Provar sem entregar a própria família surpreende e destrava o primeiro uso. |
| Telas próprias para fotos sem rosto e rostos sem grupo | Atrativa | Nada some: paisagem e rosto retirado têm lugar visível. |
| Temas de cor da galeria | Indiferente | Não muda agrupamento nem privacidade; só com justificativa de acessibilidade. |
| Upload opcional para melhorar o modelo com as suas fotos | Reversa | Público deste produto rejeita por princípio; só com justificativa impossível no desenho atual, portanto fora. |

## CD3: custo de atraso dividido pela duração (ESP-01, 2026-12-24)

Custo de atraso por semana em ordem de grandeza declarada como estimativa de trabalho (pontos relativos de dor, retrabalho ou risco por semana de espera; não é receita medida nem promessa). Duração é o tempo até resultado utilizável, em semanas. Razão é custo dividido pela duração. Fila ordenada da maior razão para a menor:

| Ordem | Item candidato | Custo de atraso por semana (estimativa) | Duração até resultado utilizável (semanas) | Razão CD3 |
|---|---|---|---|---|
| 1 | Teste de regressão do agrupamento da demonstração com 13 rostos em 12 fotos | 60 | 1 | 60,0 |
| 2 | Exportação com relatório de privacidade do que foi removido de EXIF | 30 | 1 | 30,0 |
| 3 | Detecção de fotos duplicadas por hash já guardado | 50 | 2 | 25,0 |
| 4 | Reagrupamento incremental preservando nomes e correções manuais | 80 | 4 | 20,0 |
| 5 | Aviso de biblioteca desatualizada quando fotos originais somem da pasta | 40 | 2 | 20,0 |

## Pré-mortem (ESP-01, 2026-12-24)

Premissa: daqui a um ano este produto fracassou de forma espetacular e virou exemplo do que não fazer. Causas plausíveis e específicas, cada uma convertida em mitigação, sinal precoce ou decisão com dono:

1. Causa: Modelo junta duas pessoas parecidas e o usuário compartilha ZIP com foto de outra família. Resposta: Mitigação: correção manual visível, limiar ajustável e conferência antes de exportar; dono: mantenedor.
2. Causa: Usuário acha que o app e backup e apaga o original. Resposta: Decisão: declarar que não cópia fotos e não recupera apagada; dono: mantenedor.
3. Causa: Chave do cofre se perde com troca de máquina e a biblioteca cifrada vira lixo. Resposta: Sinal precoce: relatos de troca de computador; mitigação: painel de privacidade explicando o cofre e exportação por pessoa; dono: mantenedor.
4. Causa: Pasta gigante trava o escaneamento e o usuário desiste no meio. Resposta: Mitigação: tetos de 5.000 fotos e 50 MB por arquivo com barra de progresso; dono: mantenedor.
5. Causa: Manter EXIF por opção explícita vaza GPS sem o usuário perceber o que marcou. Resposta: Mitigação: remoção por padrão e opção rotulada com consequência; dono: mantenedor.
