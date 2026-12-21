---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Análise por Categoria

A análise reaproveita as leituras paginadas do extrato no contexto escolhido. Compara o mês atual com dias equivalentes dos meses completos no intervalo histórico. Exibe categorias com movimentações verificadas e identifica o titular em contextos vinculados. Transferências, saques e operações de patrimônio ficam fora dos indicadores de receita e despesa. Cada categoria tem identidade por titular e fonte. A exportação usa o relatório do contexto e período confirmados. Ver [[Gerenciamento de Usuários]] e [[Dashboard Home]].

A tela atualiza a análise ao abrir e quando o período muda. A atualização manual permanece disponível pelo gesto de atualizar a lista; o botão “Atualizar análise” foi removido.

Na Web, a rolagem ocupa toda a página, incluindo o cabeçalho; a navegação permanece fora da área rolável. O conteúdo do relatório mantém a largura máxima do layout.

## Arquivos de apresentação

CategoryAnalysisScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.
