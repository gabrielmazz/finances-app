---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Resgate de Caixa

Na versão de teste, o formulário permite escolher **Saque** ou **Depósito bancário**. O saque debita em centavos uma conta bancária ativa com saldo confirmado e usa a identidade ciano no extrato. O depósito transfere o valor de uma conta ativa do tipo **Dinheiro** para uma conta bancária autorizada, atualizando as duas pontas na mesma transação. Depósitos usam identidade azul e rótulo próprio no extrato e ficam fora dos totais de receitas e despesas, como as demais transferências. Os dois tipos mantêm o identificador da tentativa até a confirmação. O estorno de um saque novo devolve o valor à mesma conta e marca o lançamento como cancelado em um único commit. O saque cancelado fica preservado no Firestore. Lançamentos históricos em dinheiro sem banco podem ser consultados no extrato de dinheiro. A carteira permanece disponível para consulta do histórico, sem saldo próprio estimado.

## Arquivos de apresentação

AddRescueScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

O formulário Web usa o mesmo espaçamento superior interno dos formulários Web de despesas e ganhos. No modo **Depósito bancário**, os seletores de **Conta com dinheiro** e **Banco de destino** seguem o arranjo responsivo de [[Transferências]] e apresentam o saldo logo abaixo de cada conta. Quando não há conta Dinheiro ou banco de destino disponível, o formulário não mostra avisos de cadastro nem a ação de atualização de bancos.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

Saque e depósito usam a data financeira e exigem a permissão correspondente à operação. A validação do saldo disponível se aplica à conta com dinheiro debitada no depósito; saques ou depósitos já incluídos na referência e retroativos entram no histórico com efeito zero, conforme [[Gerenciamento de Bancos]].
