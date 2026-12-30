---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Receitas Fixas

No emulador, os formulários e a lista originais cadastram, editam e arquivam modelos. Registrar um recebimento abre o formulário de ganho com a categoria e o valor do modelo e solicita a conta. O lançamento, o crédito e a quantidade de parcelas recebidas são gravados juntos. Um reenvio idêntico devolve o mesmo lançamento para o ciclo `YYYY-MM`. **Adiantar parcelas** cria uma movimentação separada para as próximas parcelas, mesmo depois de o recebimento do ciclo atual já estar registrado. O recebimento original fica preservado. O estorno do último lançamento fica disponível inclusive quando há um adiantamento separado no ciclo; restaura o estado anterior, as parcelas e o valor efetivo, sem cancelar os lançamentos anteriores. Para estornar uma operação mais antiga, primeiro estorne a mais recente do mesmo compromisso.

A lista lê automaticamente as páginas autorizadas enquanto a tela está em foco. O calendário e o resumo usam a lista completa, com o mesmo comportamento de consulta e recuperação de [[Despesas Fixas]].

Modelos históricos exigem verificação antes de serem incorporados. Lembretes automáticos e renegociação continuam indisponíveis.

O formulário de ganho bancário permite registrar um recebimento avulso como ganho obrigatório usando uma categoria compatível. O lançamento credita a conta e preserva a categoria e a identificação no extrato. O recebimento avulso é independente dos modelos e ciclos históricos.

O titular pode conceder separadamente o cadastro, a edição e o arquivamento, o registro do recebimento e o estorno a cada pessoa vinculada. O recebimento autorizado usa um banco do titular do compromisso. Ver [[Gerenciamento de Usuários]].

## Arquivos de apresentação

AddMandatoryGainsScreen / MandatoryGainsListScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Nos formulários Web e Mobile, o controle de dia útil fica em um card separado logo abaixo do campo de recebimento, antes do parcelamento e do lembrete. O switch de dia útil só libera depois de preencher o nome do ganho e um valor mensal positivo. Os títulos dos switches usam o rótulo compacto em caixa alta, sem accordion de opções no fim do formulário. Os tooltips alinham o ícone ao rótulo e mantêm área de toque ampliada.

Ganhos obrigatórios pendentes mantêm o acento azul nos valores, cartões e calendário, em Web e Mobile. Após o recebimento confirmado, o estado usa verde-limão. Na Web, os pontos da timeline são preenchidos e sem contorno branco, no padrão da Home. O extrato mantém a identidade de cor quando consegue vincular uma movimentação ao ciclo confirmado. Ganhos comuns preservam a cor normal de receita. Ver [[Despesas Fixas]], [[Gerenciamento de Bancos]] e [[Dashboard Home]].

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

O recebimento do ciclo usa a data financeira. Quando a data coincide com a referência da conta escolhida, a confirmação determina o efeito sobre o saldo. O recebimento do ciclo, a movimentação e a atualização do banco continuam atômicos. Ver [[Gerenciamento de Bancos]].

## Adiantamento de recebimentos

Na candidata local, o fluxo compartilha com [[Despesas Fixas]] a confirmação de uma ou mais parcelas, o cálculo em centavos, a quantidade restante e a alteração individual do valor efetivo. Uma parcela por ciclo pode ser ajustada também em modelos mensais sem limite de parcelas; a diferença vale só para o recebimento daquele ciclo e não altera a previsão dos ciclos futuros. A confirmação soma ao banco o valor recebido. O estorno usa o valor registrado e repõe as parcelas. O titular e cada vínculo precisam habilitar **Ajustar valor de recebimentos obrigatórios**, além da permissão para confirmar o recebimento. No app oficial, essa concessão não libera o campo sozinha: também é necessária a publicação das Rules compatíveis e a habilitação de `paymentExtensionsEnabled`, conforme o mapa em [[Processo de Release]].
