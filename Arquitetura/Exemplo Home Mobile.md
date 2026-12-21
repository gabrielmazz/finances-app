---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Exemplo Home Mobile

A composição mobile da Home preserva hero, imagens, cards, carrossel, gráficos, timeline e navegação inferior. Próximos compromissos aparece em uma lista cronológica de cards recolhidos, com data, nome, ciclo/situação, valor e chevron. Os cabeçalhos recolhidos e os botões de informação não desenham bordas; o badge de data mantém seu contorno colorido. O cabeçalho segue as proporções tipográficas de BankMovements: título e valor em 15 px, subtítulo em 12 px e data em 11 px. O badge mostra somente a data; em itens vencidos, “Atrasado · Ciclo mensal” aparece no subtítulo, como “Recebido · Ciclo mensal”. Ao abrir uma linha, o card de detalhes usa o gradiente nativo de BankMovements e mostra resumo, tipo, data, situação, ciclo e valor. Pagamentos e recebimentos confirmados também podem ser consultados; apenas uma pendência autorizada mostra Pagar ou Receber no detalhe. Essa ação abre o formulário de lançamento pré-preenchido, onde a confirmação permanece explícita. O período começa limitado ao mês atual e pode ser ajustado nos seletores nativos de data; caixas de seleção filtram pendentes, pagos e recebidos, todos selecionados inicialmente. Os componentes continuam nativos ou Expo DOM conforme o projeto original. Ver [[Dashboard Home]] e [[Auditoria de Design]].

“Gastos por dia”, “Atividade no ano” e “Últimas movimentações” usam o mesmo cabeçalho expansível com chevron dentro do botão e tooltip de informações em um alvo de 44×44. Os tooltips dos gráficos descrevem os períodos e dados apresentados. As seções compartilham o mesmo intervalo recolhidas ou expandidas; o conteúdo expandido mantém o mesmo espaço após o cabeçalho. Os títulos das seções ficam alinhados ao contêiner, sem padding à esquerda.
