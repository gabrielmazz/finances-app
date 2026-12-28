---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Visibilidade de Rotas

`RouteVisibilityContext` conserva seleção e persistência local de visibilidade. Usa a chave `@finances/route-visibility:frontend-v1`, sem sobrescrever as chaves anteriores. A disponibilidade de arquitetura é independente dessa preferência: Home, cadastro e consulta de bancos, cadastro de categorias, perfil, análise por categoria e previsão financeira estão liberados no cliente. A previsão é somente leitura e não depende de habilitação de escrita. Operações de categorias e bancos permanecem restritas ao emulador. Ajuste de saldo fica disponível quando `financialLedgerAllowsWrites` libera o ambiente, incluindo o projeto oficial com recibo canônico verificado. A tela exige contexto pessoal: o titular pode usar suas contas elegíveis, e uma pessoa vinculada precisa da concessão explícita do titular. Investimentos fica visível no emulador e quando a leitura canônica está disponível; o formulário de cadastro exige o emulador ou um recibo canônico verificado com a extensão de investimentos. A lista está em `utils/availableRoutes.ts` e deve ser atualizada ao concluir cada módulo.

Alterações explícitas continuam respeitadas nos menus e em `Stack.Protected`; ocultar todas preenche as preferências com `false`. Uma preferência antiga não habilita módulo indisponível, inclusive por link direto. O grupo de plataforma alternativo permanece bloqueado. Workspace exige sessão Auth. A visibilidade não substitui a autorização nas Security Rules. Ver [[Fundação Firebase Spark]].

Transferência e saque estão disponíveis somente em builds configurados para o Firebase Emulator. Seus formulários usam as opções de bancos ativos da sessão, e o servidor verifica o contexto e o saldo durante a transação.

Os formulários e as listas originais de gastos e ganhos obrigatórios também estão disponíveis no emulador. A confirmação abre o formulário já existente do lançamento correspondente.

**Lançamentos rápidos** segue o gate de gravação do razão e pode ser ocultado em **Visibilidade das telas**. O item Controle respeita essa preferência. Ver [[Central de Lançamentos Rápidos]].
