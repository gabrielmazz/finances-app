---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Despesas Fixas

No emulador, os formulários e a lista originais cadastram, editam e arquivam modelos. O botão de registrar abre a despesa com a categoria e o valor do modelo e solicita a conta. A confirmação grava a despesa, o saldo bancário e o progresso das parcelas na mesma transação. O ID de lançamento identifica o modelo e o ciclo `YYYY-MM`. O último ciclo confirmado pode ser desfeito por transação, com estorno do saldo e das parcelas. O arquivamento do modelo preserva os lançamentos já confirmados.

Modelos de despesa podem ser marcados para crédito. A próxima confirmação do ciclo herda essa modalidade e registra a despesa na conta escolhida no formulário; o ciclo fica pago, mas o saldo bancário não diminui até a quitação individual no Bank Movement. Cada card identifica esse método. A compra quitada impede edição ou estorno do ciclo até que a operação de quitação seja cancelada. O cadastro e a confirmação continuam sendo ações manuais; não há execução automática na data de vencimento.

A lista lê automaticamente as páginas autorizadas enquanto a tela está em foco. O calendário e o resumo usam a lista completa. Uma consulta obsoleta é interrompida ao sair da tela ou mudar o contexto, e a interface mantém a ação de tentar novamente se uma página falhar.

Parcelas e adiantamentos usam centavos inteiros. A última parcela absorve os centavos restantes. **Adiantar parcelas** registra as próximas parcelas pendentes em uma movimentação própria, inclusive depois do pagamento da parcela do ciclo atual; esse pagamento original permanece intacto no extrato. O modelo mantém o ID da movimentação mais recente e o acumulado do ciclo. O estorno do último lançamento fica disponível inclusive quando há um adiantamento separado no ciclo; restaura o estado anterior, as parcelas e o valor efetivo, sem cancelar os lançamentos anteriores. Para estornar uma operação mais antiga, primeiro estorne a mais recente do mesmo compromisso. Metadados do parcelamento ficam protegidos depois de confirmar parcelas. Modelos históricos exigem verificação antes de serem incorporados. Lembretes automáticos e renegociação continuam indisponíveis.

O formulário de despesa bancária permite registrar um pagamento avulso como gasto obrigatório usando uma categoria compatível. O lançamento debita a conta, mantém a categoria e aparece como despesa obrigatória no extrato. O pagamento avulso é independente dos modelos e ciclos históricos.

O titular pode conceder separadamente o cadastro, a edição e o arquivamento, o registro do pagamento e o estorno a cada pessoa vinculada. O pagamento autorizado usa um banco do titular do compromisso. Ver [[Gerenciamento de Usuários]].

## Arquivos de apresentação

AddMandatoryExpensesScreen / MandatoryExpensesListScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Nos formulários Web e Mobile, o controle de dia útil fica em um card separado logo abaixo do campo de vencimento, antes do parcelamento e do lembrete. O switch de dia útil só libera depois de preencher o nome da despesa e um valor mensal positivo. A opção de pagamento no crédito também tem card próprio e tooltip para explicar quando a fatura e o saldo são atualizados. Não há accordion de opções no fim do formulário; os ícones de informação ficam alinhados aos rótulos e têm área de toque ampliada.

Despesas obrigatórias pendentes mantêm o acento laranja nos valores, cartões e calendário, em Web e Mobile. Após o pagamento confirmado, o estado usa rosa-avermelhado. Na Web, os pontos da timeline são preenchidos e sem contorno branco, no padrão da Home. O extrato mantém a identidade de cor quando consegue vincular uma movimentação ao ciclo confirmado. Gastos comuns preservam a cor normal de despesa. Ver [[Receitas Fixas]], [[Gerenciamento de Bancos]] e [[Dashboard Home]].

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

O pagamento do ciclo usa a data financeira. Quando a data coincide com a referência da conta escolhida, a confirmação determina o efeito sobre o saldo. A baixa do ciclo, a movimentação e a atualização do banco continuam atômicas. Ver [[Gerenciamento de Bancos]].

## Antecipação e valor efetivo

A interface permite escolher parcelas consecutivas a partir da próxima pendente e mostra o intervalo, a quantidade restante e o total previsto. Quando o ciclo atual já foi pago, o adiantamento usa um novo ID de movimento, registra a revisão esperada do modelo e bloqueia a data para manter o lançamento no ciclo atual. O próximo vencimento considera o mês de início e o número acumulado de parcelas concluídas.

`plannedInstallmentCents` registra o total previsto das parcelas selecionadas quando há ajuste. É possível antecipar várias parcelas com desconto ou outro valor efetivo; em modelos mensais sem limite de parcelas continua sendo um ciclo por lançamento. A diferença vale só para o lançamento daquele ciclo e não altera a previsão dos ciclos futuros. O valor efetivo fica em `amountCents` e define o efeito no saldo e no estorno. O estorno repõe a quantidade de parcelas. Ao confirmar o mesmo ciclo após o estorno de um ajuste, `reversalHistory` guarda os valores e a data da operação estornada, com limite de 50 versões. O compromisso mantém o total previsto como referência das parcelas pendentes. O titular e cada vínculo precisam habilitar separadamente **Ajustar valor de pagamentos obrigatórios**; a permissão de confirmar o pagamento continua necessária. A disponibilidade oficial também depende dos gates técnicos em [[Processo de Release]]. Ver [[Receitas Fixas]] e [[Transações de Despesas]].
