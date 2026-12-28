---
tags: [bancos, saldo, reconciliacao, firebase, formularios, web, mobile]
relacionado: [[Gerenciamento de Bancos]], [[Configurações]], [[Navegação]], [[Visibilidade de Rotas]], [[Privacidade de Valores]]
status: ativo
tipo: feature
versao: 2.0.0
---

# Ajuste de Saldo

O formulário Web e Mobile registra a diferença entre o saldo calculado no Lumus e o saldo real que a pessoa conferiu no banco. O aplicativo não consulta nem altera a instituição financeira.

## Disponibilidade

A entrada fica em **Configurações → Relações dentro do Aplicativo → Ajuste de saldo** no Web e no Mobile sempre que as gravações financeiras estiverem liberadas pelo ambiente. Se o app estiver no contexto de um grupo, a tela permite voltar ao contexto pessoal antes de listar os bancos. Na candidata local, o titular precisa habilitar **Registrar e reverter ajustes de saldo** em **Meu perfil → Conta principal → Permissões** para ajustar as próprias contas pessoais ativas com abertura e saldo confirmados, incluindo contas do tipo **Dinheiro**. Uma pessoa vinculada precisa da concessão equivalente do titular em **Meu perfil → Contas vinculadas → Permissões**. As concessões são independentes das demais permissões e começam desmarcadas. Contas de grupo e contas legadas não são opções. As Rules que guardam a permissão própria e exigem a concessão no registro e na reversão estão na candidata canônica e ainda precisam passar pelo [[Processo de Release]] antes de funcionarem no projeto oficial.

## Prévia e registro

- A pessoa seleciona uma conta pessoal ativa e informa o saldo real, a data e uma descrição opcional.
- Valores são centavos inteiros. O comando registra `saldo informado − saldo calculado`; diferença zero não cria movimento. Se o saldo informado for negativo, a descrição exige três caracteres ou mais e tem limite de 500 caracteres.
- A prévia usa o saldo canônico atual menos os efeitos postados depois da data escolhida. A consulta percorre o histórico paginado e confirma que `balanceRevision` não mudou durante a leitura. Falhas ou histórico parcial não viram saldo zero.
- A data é civil de `America/Sao_Paulo`, não pode ser futura nem anterior à abertura/referência da conta. Em datas passadas, o saldo informado representa o fim daquele dia; movimentos posteriores permanecem preservados.
- O lançamento `operation: balance-adjustment` e a diferença no `bankAccounts.balanceCents` são gravados na mesma transação. A transação exige a revisão observada na prévia; uma mudança concorrente pede nova prévia e preserva os campos.
- A diferença aparece no BankMovements e em **Últimas movimentações** da Home em tom marrom/vermelho, mas `isBalanceAdjustment` a exclui dos totais e gráficos de receitas/despesas. Os detalhes mostram conta, data, autor, saldo anterior e saldo informado.
- O ID de operação fica em AsyncStorage até a confirmação, para repetir com segurança uma tentativa cuja resposta se perdeu.

## Reversão

O titular pode reverter seu ajuste ativo enquanto a permissão da conta principal estiver habilitada. A pessoa vinculada que recebeu a concessão também pode registrar e reverter ajustes enquanto ela continuar ativa. Revogar qualquer concessão bloqueia novas gravações e reversões por aquela conta, sem apagar o histórico; a concessão pode ser reativada para reverter um ajuste existente. A operação marca o movimento original como cancelado e compensa sua diferença no saldo da conta em transação atômica. O registro não pode ser revertido novamente. A reversão não produz receita ou despesa.

## Arquivos

- `screens/mobile/BankBalanceAdjustmentScreen.tsx` e `screens/web/BankBalanceAdjustmentScreen.web.tsx` — composição por plataforma.
- `components/uiverse/banks/bank-balance-adjustment-form.tsx` — formulário compartilhado.
- `hooks/useBankBalanceAdjustmentForm.ts` — contas elegíveis, prévia, validação, repetição e submissão.
- `firebase/movements.ts` e `domain/movements.ts` — consulta e operação do razão canônico.
- `domain/linkedPermissions.ts` e os componentes `components/uiverse/users/*permissions*` — concessões próprias e por vínculo; a ajuda abre em tooltip ao lado do rótulo.
- `firebase/selfAccountPermissions.ts` e `hooks/useSelfAccountPermissionsEditor.ts` — armazenamento e edição da concessão da conta principal.
- `firestore.rules` e `security/financial-canonical.rules` — validação local de criação, saldo, concessões e reversão.

Ver [[Gerenciamento de Bancos]] para a origem do saldo e [[Visibilidade de Rotas]] para os limites por ambiente.
