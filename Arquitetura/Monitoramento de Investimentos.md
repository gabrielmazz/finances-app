---
tags: [frontend, arquitetura]
relacionado: [[Investimentos]], [[Dashboard Home]]
status: ativo
tipo: arquitetura
versao: 4.0.0
---

# Monitoramento de Investimentos

A lista mantém o resumo, seletor de período, gráfico, timeline de posições e modais do Lumus. O patrimônio registrado usa a avaliação informada, ajustada pelas movimentações registradas. O patrimônio ativo exclui itens arquivados; os resultados conhecidos continuam no histórico. O resultado acumulado é o patrimônio mais os resgates líquidos e proventos menos o capital aportado. Descontos do resgate aparecem no histórico e são considerados pelo valor líquido recebido. O resultado de período compara o resultado acumulado com o saldo histórico anterior ao início, isolando novos aportes e resgates da variação financeira. Valores persistidos e cálculos são em centavos inteiros.

Os pontos da timeline são preenchidos e sem contorno branco no Web e no Mobile.

A tela consulta os eventos do período escolhido, em páginas. O seletor segue o controle segmentado do Lumus usado na Análise por Categoria e em Movimentações Bancárias, com adaptação Mantine no Web e Gluestack no Mobile. **Total** consulta todo o histórico. Posições sem histórico anterior verificável exibem o saldo registrado e sinalizam que o resultado não está disponível.

O histórico aparece em uma timeline com data, tipo da operação, valor e saldo após cada evento. Cada linha pode ser expandida para mostrar a data completa, o saldo anterior e descontos, quando houver. “Ver mais registros” mantém a paginação e os valores respeitam a preferência de privacidade.

Para aplicações com percentual contratado, **Estimar pelo CDI** consulta as taxas diárias públicas da série SGS 12 do Banco Central quando solicitado. A estimativa composta parte da última avaliação registrada e aplica os aportes e resgates conforme suas datas. Mostra o valor bruto e a data de referência das taxas. A estimativa fica na tela e o saldo bancário, o patrimônio registrado e o histórico continuam baseados no extrato. Outros regimes, preços de mercado e câmbio são acompanhados pelo saldo bruto informado pela instituição. Ver [[Investimentos]].

Veja a [Metodologia de DI acumulado da B3](https://www.b3.com.br/pt_br/market-data-e-indices/indices/indices-de-segmentos-e-setoriais/di/metodologia-de-calcudo-acumulado-de-di/) e [API de séries temporais do BCB](https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=09%2F12%2F2026&dataFinal=17%2F12%2F2026).
