---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Hooks Customizados

`useScreenStyle`, `useKeyboardAwareScroll`, ícones e comportamento de navegação continuam sendo ferramentas de interface. Hooks dos módulos ainda não reconstruídos expõem indisponibilidade explícita. `useBankAccountForm` coordena validação, intenção persistida, recuperação e salvamento; `useBankAccountDetails` coordena consulta/edição/arquivamento. Ambos usam `firebase/banks.ts`, sem SDK em componentes visuais. `useBankBalanceAdjustmentForm` consulta contas canônicas pessoais próprias e contas vinculadas cuja permissão de ajuste foi concedida, calcula a prévia por data, preserva rascunho em conflito e usa o razão de `firebase/movements.ts`. `useHomeScreenData` lê o contexto compartilhado de bancos, com descarte de respostas de outra sessão e total protegido contra páginas incompletas. Ver [[Gerenciamento de Bancos]] e [[Ajuste de Saldo]].

`useSession` consome `SessionContext`, com Auth/perfil compartilhado, revalidação por atualização de token e descarte de respostas antigas. Erro de contexto permanece separado do perfil privado e aparece no aviso global. `useAccountAccess`, `useUserProfile` e `useLogoutConfirmation` chamam a nova fundação, sem importar SDKs. `useFinancialForecastData` usa o escopo e a paginação atuais, descarta respostas de outra sessão e não grava operações. Os hooks específicos do protocolo antigo continuam removidos. Ver [[Segurança e Preparação para Produção]], [[Fundação Firebase Spark]] e [[Previsão de Fluxo de Caixa]].
