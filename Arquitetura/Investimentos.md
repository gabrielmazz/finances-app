---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Investimentos

A Home consulta valores confirmados por investimento. O saldo bruto da carteira ativa soma centavos dos itens verificados. A lista mantém itens arquivados identificados e os exclui do total ativo. Os contextos vinculados identificam cada titular. A projeção CDI, o histórico de avaliações, o aporte, o resgate, a sincronização e o cadastro de novos investimentos seguem indisponíveis. O atalho de investimentos na navegação fica oculto e a rota é bloqueada pelo guard, inclusive por link direto e com preferências locais antigas.

A migração prepara `financialContexts/personal:{uid}/investments/{id}` a partir de `financeInvestments`. Exige UID conhecido e banco já associado ao mesmo contexto canônico, preserva a origem e projeta apenas nome, banco, estado, valores em centavos e data da avaliação. As Rules permitem consulta pelo titular e pelos vínculos diretos aceitos. O cliente não grava nessa coleção. A inspeção oficial de 27/11 encontrou dois registros legados com associação bancária canônica compatível. A carteira oficial depende da aplicação revisada da projeção. Ver [[Migração Financeira Definitiva]] e [[Gerenciamento de Usuários]].

## Arquivos de apresentação

AddFinanceScreen / FinancialListScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.
