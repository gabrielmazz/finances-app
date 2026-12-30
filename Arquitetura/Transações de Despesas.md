---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Transações de Despesas


Implementação local no Firebase Emulator, sem publicação: os formulários originais gravam e editam lançamentos bancários em `financialContexts/{contexto}/movements/{id}`. O extrato existente consulta páginas e permite cancelar sem exclusão física. Valores são inteiros em centavos e as datas civis são persistidas em UTC. A operação atual representa pagamento ou recebimento efetivo; datas futuras e dinheiro físico permanecem indisponíveis.

Cada criação, edição, troca de conta ou cancelamento ajusta atomicamente o `balanceCents` da conta, partindo da abertura imutável. As Rules locais verificam participação, categoria, conta, identidade do lançamento e diferença do saldo. O identificador persistido do cadastro protege reenvios; há verificação de revisão para edições concorrentes. Os dados originais não são modificados.

O extrato combina páginas novas e legadas em ordem por data, mantendo a origem e o ID. Registros pessoais em `gains` e `expenses` só entram na consulta quando declaram explicitamente os três vínculos de grupo como nulos e possuem categoria protegida e tipo compatível. No caminho protegido `financialGroups/{grupo}/movements`, exige participação atual e categoria identificável. Os documentos sem contexto ou tipo verificável não são classificados nem alterados. Leituras não atualizam saldo; consultas incrementais usam cursores independentes. Identidades em caminhos diferentes não são presumidas iguais sem referência verificável; se o mesmo ID e tipo aparecerem em origens distintas, ou se algum documento consultado não puder ser interpretado, os totais do período ficam indisponíveis para não sugerir uma soma confiável. Contas antigas com saldo não conciliado não aceitam novas movimentações. Não há migração, alteração em produção ou suporte a lançamentos previstos.

## Arquivos de apresentação

AddRegisterExpensesScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

Na 1.7.1, o cadastro e a edição usam a data civil de São Paulo. A edição no mesmo dia preserva o horário registrado e a criação original. A data ou conta nova é conciliada conforme [[Gerenciamento de Bancos]].

Cada parcela adiantada por um modelo obrigatório fica como movimento bancário próprio, ligado ao ID do modelo, ao ciclo e ao movimento obrigatório anterior. O saldo considera cada movimento. IDs com sufixo de revisão identificam esses movimentos adicionais e também podem ser usados como compra no crédito. A ação Estornar fica disponível no último lançamento do compromisso, tanto no extrato quanto nas últimas movimentações da Home, após confirmar a revisão atual do modelo e a permissão de estorno. O estorno atômico repõe o valor efetivo e as parcelas deste lançamento; as anteriores ficam preservadas.

## Modalidade de pagamento

Na revisão de 25/11, o emulador e a candidata canônica registram paymentMethod opcional. Novas despesas bancárias começam com Débito selecionado. Registros sem o campo continuam sem classificação até o usuário escolher. Crédito entra nos totais de despesas e tem efeito bancário imediato de zero. Edição e cancelamento calculam a diferença entre os efeitos persistidos. Dinheiro usa accountId nulo, sem modalidade de cartão e sem atualização bancária.

No fluxo de cartão, cada compra a crédito continua sendo uma despesa única. `BankMovements` soma por conta o valor e a quantidade de compras `posted` ainda sem `creditPaymentMovementId` para exibir a fatura aberta. A quitação individual cria a operação `credit-card-payment`, liga a operação à compra original e debita o saldo uma vez. A operação de quitação fica fora dos totais de despesas; cancelá-la restaura o saldo e limpa o vínculo para permitir nova quitação. Uma compra quitada não pode ser editada, cancelada nem ter seu ciclo obrigatório desfeito antes do cancelamento da quitação. A fatura não inclui compras sem conta bancária. A leitura da fatura usa o razão canônico e não depende da liberação de novas gravações no crédito.

Em `AddMandatoryExpenses`, o modelo pode guardar `paymentMethod: credit`. Ao confirmar cada ciclo, o registro mensal herda essa modalidade e a conta escolhida no formulário; o ciclo aparece como pago e a compra entra na fatura daquela conta sem debitar o saldo. O mesmo controle fica visível em cada card do modelo. Despesas sem a marca de crédito continuam no débito. Não há agendamento automático: o ciclo ainda é registrado pela ação de pagamento existente.

Novas gravações e quitações dependem das Rules candidatas e do recibo que habilita `paymentExtensionsEnabled`. A permissão de ajuste do valor efetivo é independente da confirmação do ciclo, mas exige também a permissão de pagamento; o previsto e o efetivo ficam registrados separadamente. A leitura da fatura segue a disponibilidade do razão canônico. A implantação das Rules e a distribuição oficial dos novos atributos não fazem parte da implementação local. As referências migradas são preservadas.

No formulário Web e Mobile, Formato de pagamento e Modalidade do pagamento usam o mesmo `PaymentChoiceCard`, com borda, largura e alvo mínimo consistentes. O seletor de banco aparece somente quando Banco está selecionado; a seleção de Dinheiro não exibe a mensagem auxiliar sobre vínculo bancário. Isso altera apenas a apresentação: a disponibilidade de salvar em dinheiro e o aviso no momento do salvamento seguem as Rules e o recibo atuais.

Em 14/12, a inspeção oficial confirmou o hash de `security/financial-links-published.rules`. Essa revisão exige uma conta bancária em novos lançamentos. Web e Mobile mostram um aviso específico ao tentar salvar em dinheiro com o recibo atual e preservam os dados preenchidos. A confirmação de um ciclo obrigatório continua exigindo conta bancária. Ver [[Processo de Release]].
