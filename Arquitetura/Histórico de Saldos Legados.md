---
tags: [financeiro, arquitetura, legado]
relacionado: [[MOC - Lumus Finanças]], [[Gerenciamento de Bancos]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.1.0
---

# Histórico de Saldos Legados

O fluxo visual de registro mensal foi removido. A rota, os formulários, os atalhos, as preferências de retorno e os módulos de apresentação exclusivos não fazem parte do aplicativo.

Documentos antigos de `monthlyBalances` continuam preservados para compatibilidade e recuperação dos dados legados. Eles não inicializam nem recalculam saldos das contas atuais. O saldo corrente usado no aplicativo vem do razão e do saldo confirmado da conta, conforme [[Gerenciamento de Bancos]].

`firebase/reconciliation.ts` mantém leituras de compatibilidade usadas nos testes de reconciliação e recuperação. Isso não reativa uma tela de saldo mensal nem cria novos snapshots.
