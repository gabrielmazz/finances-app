---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Componentes por Sistema

`components/uiverse` conserva caminhos lógicos; `components/mobile` e `components/web` mantêm as implementações específicas. Os sistemas visuais são navigation, shared, feedback, banks, categories, recurring, transactions, dashboard, reports e investments. `transactions` inclui o `PaymentChoiceCard`: usado nos grupos de formato e modalidade de pagamento das despesas e nos grupos de formato do ganho e recebimento das receitas, nas variantes Web e Mobile. O grupo mantém seu contêiner compartilhado; as opções são radios simples, sem cartões individuais, com indicador circular centralizado, realce semântico para seleção, foco visível no Web e alvo mínimo de toque. Campos de formulário reutilizam o contrato `inputInteraction` de `design-system/tokens.ts`; os adaptadores Mantine o compõem em `design-system/mantine.ts`. Os dropdowns Web reaproveitam `components/web/shared/web-select-field.tsx`; seletores de conta e outros formulários mantêm implementação nativa Gluestack e Web adaptada por plataforma.

Gráficos/editor com `'use dom'` mantêm a fronteira Expo DOM e propriedades serializáveis. Componentes nativos não são convertidos para DOM. `recurring-contracts.tsx` conserva o formulário visual sem executor, consulta ou recuperação financeira. [[Componentes UI]] e [[Remoção do Backend]] descrevem os limites atuais.
