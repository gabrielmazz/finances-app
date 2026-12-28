---
tags: [financeiro, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Gerenciamento de Bancos]], [[Despesas Fixas]], [[Receitas Fixas]], [[Investimentos]]
status: ativo
tipo: arquitetura
versao: 3.1.0
---

# Previsão de Fluxo de Caixa

`/financial-forecast` está disponível na navegação Web e Mobile. O fluxo usa os saldos correntes confirmados das contas ativas como base e trabalha somente em centavos inteiros. A consulta é derivada e não cria, altera ou confirma movimentações.

## Dados projetados

- Horizontes de 3, 6 e 12 meses, incluindo o mês atual.
- Lançamentos bancários futuros, sem repetir transferências, saques, ajustes ou movimentos de investimento que não sejam saídas/entradas de caixa.
- Modelos ativos de despesas e ganhos obrigatórios, com dia útil, ciclo já confirmado e parcelas respeitados.
- Médias por categoria calculadas com os três meses fechados anteriores. Uma categoria só é projetada quando aparece em pelo menos dois desses meses. No mês atual, lançamentos já registrados e movimentos futuros conhecidos reduzem a média restante.
- Vencimento de liquidez de investimento apenas como informação, quando há um evento inicial com data registrada. O valor não entra no saldo final como resgate automático.

Contas sem saldo verificável ficam fora do saldo inicial e são listadas como aviso. Se a consulta de contas antigas ou de vínculos protegidos estiver indisponível, a tela calcula com as contas verificadas disponíveis. O banner de projeção parcial foi removido; o popover de ajuda informa a origem verificada dos dados. A previsão não tenta contornar as Rules nem incorpora dados sem contexto confirmado. Falhas de leitura em outras fontes, páginas incompletas ou registros incompatíveis continuam mostrando erro.

Falhas ao ler contas não iniciam novas consultas automaticamente. O gesto de puxar para atualizar recalcula com as contas carregadas; falhas transitórias de leitura da lista podem ser recarregadas nesse fluxo. Quando a fonte legada permanece bloqueada, o cálculo continua usando as contas verificadas disponíveis. Falhas nas demais leituras podem ser repetidas pela ação de tentar novamente exibida no erro.

Compras de crédito em aberto são exibidas no `InfoCard` compartilhado quando a leitura está disponível. O módulo de faturas não fornece o vencimento, portanto esses valores não são distribuídos nos meses nem somados ao saldo projetado. Falha nessa leitura produz aviso próprio sem apagar o restante da previsão.

## Implementação

`screens/mobile/FinancialForecastScreen.tsx` e `screens/web/FinancialForecastScreen.web.tsx` apresentam o cenário. `hooks/useFinancialForecastData.ts` consulta contas, movimentos, modelos obrigatórios, posições/eventos de investimento e valores de cartão. `utils/financialForecast.ts` contém o cálculo puro; `components/uiverse/reports/financial-forecast-chart.tsx` desenha a série mensal.

O hook pagina até o fim das fontes acessíveis e descarta respostas quando a sessão ou o escopo mudam. `utils/availableRoutes.ts` libera a rota. A preferência local de visibilidade continua podendo ocultá-la neste aparelho.
