---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Transferências

Na versão de teste, os formulários originais Web e Android aceitam duas contas ativas com saldo confirmado no mesmo contexto. A origem precisa cobrir o valor em centavos. Um único commit do Firestore grava as duas movimentações e atualiza os dois saldos. As Rules exigem a contraparte no mesmo commit, com valor e data iguais, sentido oposto e conta diferente. Cada conta de referência preserva seu próprio corte de data e sua autoridade atual.

O extrato mostra a ponta correspondente à conta e consulta o nome da contraparte sob as Rules quando o detalhe é aberto. As duas pontas são excluídas dos totais de receitas e despesas. Cada tentativa mantém o ID até a confirmação. Estornar uma transferência nova cancela ambas as pontas e reverte os dois efeitos no mesmo commit. A conta que recebeu a transferência deve cobrir o débito do estorno. O reenvio com o mesmo ID não reaplica a diferença. Os registros cancelados permanecem no Firestore e saem da listagem de lançamentos ativos. A edição de transferência continua indisponível. O Firebase oficial permanece em consulta até [[Migração Financeira Definitiva]].

## Arquivos de apresentação

TransferScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

O formulário Web usa o mesmo espaçamento superior interno dos formulários Web de despesas e ganhos.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

A transferência usa a data financeira. Cada conta no dia da sua referência pede a confirmação correspondente. Cada ponta já contemplada pela referência tem efeito zero. O estorno considera o efeito original de cada ponta. Ver [[Gerenciamento de Bancos]].

Na revisão de 25/11, o seletor recebe as contas elegíveis do contexto ativo. A mensagem que orientava o cadastro em Configurações quando há menos de duas contas elegíveis foi removida. A validação de origem e destino distintos permanece no fluxo financeiro.

Os bancos de vínculos diretos aparecem no seletor de origem e destino. Se as contas pertencem a titulares diferentes, o Firestore grava as pontas nos respectivos contextos e valida as duas permissões no mesmo commit. O estorno atualiza as duas pontas e os respectivos saldos. Na Home, o indicador de atividade usa a origem e o ID do par para contar a transferência uma vez. Os totais de receita e despesa excluem as duas pontas.
