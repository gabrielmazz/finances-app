---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Transações de Receitas


Implementação local no Firebase Emulator, sem publicação: os formulários originais gravam e editam lançamentos bancários em `financialContexts/{contexto}/movements/{id}`. O extrato existente consulta páginas e permite cancelar sem exclusão física. Valores são inteiros em centavos e as datas civis são persistidas em UTC. A operação atual representa pagamento ou recebimento efetivo; datas futuras e dinheiro físico permanecem indisponíveis.

Cada criação, edição, troca de conta ou cancelamento ajusta atomicamente o `balanceCents` da conta, partindo da abertura imutável. As Rules locais verificam participação, categoria, conta, identidade do lançamento e diferença do saldo. O identificador persistido do cadastro protege reenvios; há verificação de revisão para edições concorrentes. Os dados originais não são modificados.

O extrato combina páginas novas e legadas em ordem por data, mantendo a origem e o ID. Registros pessoais em `gains` e `expenses` só entram na consulta quando declaram explicitamente os três vínculos de grupo como nulos e possuem categoria protegida e tipo compatível. No caminho protegido `financialGroups/{grupo}/movements`, exige participação atual e categoria identificável. Os documentos sem contexto ou tipo verificável não são classificados nem alterados. Leituras não atualizam saldo; consultas incrementais usam cursores independentes. Identidades em caminhos diferentes não são presumidas iguais sem referência verificável; se o mesmo ID e tipo aparecerem em origens distintas, ou se algum documento consultado não puder ser interpretado, os totais do período ficam indisponíveis para não sugerir uma soma confiável. Contas antigas com saldo não conciliado não aceitam novas movimentações. Não há migração, alteração em produção ou suporte a lançamentos previstos.

## Arquivos de apresentação

AddRegisterGainScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Nos formulários Web e Mobile, Formato do ganho e Formato de recebimento usam o mesmo `PaymentChoiceCard`, com borda, largura e alvo mínimo consistentes. O seletor de banco aparece abaixo do cartão somente quando Banco está selecionado; Dinheiro não mostra uma mensagem auxiliar de vínculo bancário. A seleção continua gravando `paymentFormats` e `accountId` conforme as regras atuais.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

Na 1.7.1, o cadastro e a edição usam a data civil de São Paulo. O Firestore registra criação e atualização automaticamente. O extrato mostra a hora histórica quando existe um instante registrado. As contas de referência seguem a conciliação de [[Gerenciamento de Bancos]].

Cada parcela adiantada por um modelo obrigatório fica como movimento bancário próprio, ligado ao ID do modelo, ao ciclo e ao movimento obrigatório anterior. O saldo considera cada movimento. IDs com sufixo de revisão identificam esses movimentos adicionais. A ação Estornar fica disponível no último lançamento do compromisso, tanto no extrato quanto nas últimas movimentações da Home, após confirmar a revisão atual do modelo e a permissão de estorno. O estorno atômico repõe o valor efetivo e as parcelas deste lançamento; as anteriores ficam preservadas.

Na revisão de 25/11, o emulador e a candidata canônica permitem receitas em dinheiro com accountId nulo. Esses lançamentos aparecem no extrato e nos totais sem alterar saldo bancário. Ver [[Transações de Despesas]] e [[Receitas Fixas]].

Na candidata local, o recebimento de um ciclo obrigatório pode registrar um valor efetivo diferente do previsto em `plannedInstallmentCents`. `amountCents` permanece como valor da receita, dos totais e do crédito bancário; a diferença não altera a estimativa do modelo nem os ciclos futuros. O titular ou a pessoa vinculada precisa da concessão **Ajustar valor de recebimentos obrigatórios** e da permissão para confirmar o ciclo. A disponibilidade oficial também depende das Rules compatíveis e de `paymentExtensionsEnabled` no recibo.
