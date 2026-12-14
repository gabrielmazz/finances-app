---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Auditoria de Design

## Início da etapa 05 — 2026-11-10

Na comparação de `6cdf312` com `7eff3db`, o painel adicional de contas na Home foi identificado como divergência do frontend anterior e retirado das variantes Web e mobile; o carrossel permanece. O aviso permanente no topo também foi retirado, preservando a apresentação de erros reais de sessão/contexto. No navegador, a Home foi aberta em 1440×900 e 390×900 com dados sintéticos; o banco apareceu no carrossel e o painel e o aviso permanente não apareceram. Link direto para categoria indisponível retornou à Home. A comparação não homologa os formulários ou a tela de categorias, que permanecem pendentes. A Home ainda mostra seções e estados de módulos não reconstruídos, e o cadastro/consulta de bancos conserva adições da etapa 04 que ainda exigem recuperação visual seletiva. Nenhuma validação Android foi realizada nesta alteração.

## Fase de remoção do backend — 2026-11-08

Inventário preservado: 51 arquivos de tela e 82 entradas de rota, listados em `docs/backend-removal-manifest.json`. A limpeza mantém componentes, assets, cores, tokens, estilos, navegação e variantes de plataforma.

Correções desta fase: retirar inicialização/ações de dados de componentes mistos; encerrar loading sem fonte de dados; mostrar aviso global e estados de indisponibilidade; adicionar “Explorar telas” no login; remover somente avisos exclusivos de ativação/recuperação da arquitetura encerrada.

Nenhuma nova biblioteca de UI, troca de tema, redesenho ou migração de CSS. O lint continua usando o baseline anterior, sem aumento para acomodar a remoção. Componentes nativos/DOM permanecem separados.

Estados de dados reais, sucesso financeiro, permissões remotas e notificações não podem ser homologados nesta etapa. Resultados da validação local e limitações de dispositivo constam em [[Remoção do Backend]].

## Fundação Firebase Spark — 2026-11-08

Telas, rotas, assets, primitivas e design-system preservados. Formulários existentes recebem Auth/perfil reais no emulador; visitante não entra no workspace e a ação anterior de exploração indica que é necessário entrar. Aviso financeiro aparece no workspace; resumo e compartilhamento continuam explicitamente indisponíveis. Refresh de perfil preserva rascunho e feedback, com descarte explícito. Estados de login inválido, carregamento, cadastro, reset e sucesso de perfil foram exercitados no navegador.

O lint mantém as mesmas métricas da etapa 01. Validação Web em 1440×1000 e 390×844, incluindo o redirecionamento preexistente bank-summary→Home. Sem redesenho ou novos estilos. Execução instalada Android/iOS permanece fora da validação disponível; exports não equivalem a homologação em aparelho. Ver [[Fundação Firebase Spark]] e suas evidências.

## Bancos e abertura — Etapa 04

Preservados AddRegisterBank, Home e BankMovements nas duas plataformas, rotas, hero, seletores, cores e tokens. Novos campos de instituição/tipo/data, estados de carga/erro/sucesso e ações de consulta/arquivo usam as primitivas existentes. Nenhuma dependência ou exceção visual adicionada. Gravidade P2 corrigida: resposta de carga não pode apagar entrada em edição; formulário aguarda carregamento. Gravidade P2 corrigida: listagem pós-save não reaproveita snapshot anterior ao commit. Saldo de legado/total incompleto usa indisponibilidade explícita; indicadores de ganhos/gastos não fingem atividade zero. Capturas sintéticas e resultados por viewport em `artifacts/banks-stage04/`, limites de aparelho no relatório da Etapa 04.

Na conferência física da Etapa 04, o aviso global sobrepunha a barra de status. O contêiner do aviso passa a respeitar a safe area superior, mantendo o conteúdo e os estilos; telas já excluem a borda superior de sua própria safe area. Rótulo nativo “Nome da conta” explícito. Hierarquias de navegação retidas pelo Expo Go podem conter controles repetidos; o driver de homologação usa o controle mais recente, sem alterar a navegação do aplicativo.


### Etapa 06 — extrato e controles originais

O painel adicional Dados da conta foi removido das variantes Web e mobile do extrato. As ações de edição e arquivamento utilizam a tabela e o modal já existentes no acordeão Bancos de Configurações. Fluxos com dados sintéticos foram verificados no navegador em 1440 e 390 pixels. A validação física Android não ocorreu; histórico sem autoridade verificável e conciliação antiga permanecem limitados.

## Revisão funcional de 25/11

- Navegação de Configurações. O hero decorativo fica restrito ao conteúdo e ignora ponteiros. O menu Web fica acima da área rolável. Execução nativa pendente.
- Bancos. A coluna de ações foi compactada e o contêiner usa a largura disponível. As ações mantêm alvos interativos e rótulos.
- Categorias. Filtros por nome/tipo e estados de carregamento, vazios e erro permanecem visíveis; listas completas são agregadas antes da apresentação, sem paginação visível. O seletor filtra por nome e tipo vinculado.
- Formulários financeiros. A modalidade de pagamento e o valor previsto entram no formulário existente. Foram mantidos os componentes de interação do Lumus.

## Contas vinculadas em 27/11

A remoção da rota de vínculos e a ausência de estados de consentimento bloqueavam o fluxo na Web e no Mobile. O Perfil reutiliza seu painel, o formulário compartilhado comunica solicitações e vínculo ativo, e os botões mantêm rótulo, estado, foco e toque conforme o design system. A consulta vinculada identifica titulares e desativa as ações de gravação aplicáveis. Carregamento, nova tentativa e confirmação de revogação ficam no fluxo existente.

## Refinamento de perfil e vínculos — 2026-11-29

- **Moderado — agrupamento visual:** solicitações recebidas, enviadas e vínculos ativos apareciam como títulos e mensagens sem separação. Agrupados em superfícies do design system, com contagem e estados vazios explícitos.
- **Moderado — feedback da cópia:** a confirmação do ID dependia de um verificador inativo. O sucesso agora aciona diretamente a notificação existente.
- **Validação:** revisão das variantes Web e Mobile, detector de layout sem achados, `npm run lint:styles` e `npm run typecheck` aprovados. Sem captura em navegador ou aparelho nesta alteração.
- **Risco residual:** confirmar a composição visual final em navegador e aparelho continua pendente.


Na revisão da busca de vínculos, a confirmação separa nome autorizado e ID selecionável. O formulário comunica a visibilidade do nome no mesmo fluxo e permite revogar a exibição.

## Busca de categorias — 2026-12-14

- **Moderado — descoberta de categorias:** seletores e acordeão mostravam resultados em lotes com paginação explícita. Os componentes compartilhados agora reúnem as páginas internas antes de apresentar a lista; seletores usam campos simples para nome e tipo, e Configurações mantém seus filtros de nome, destino e situação sem páginas visíveis.
- **Correção:** a seleção filtra localmente por nome e tipo vinculado. Configurações filtra o nome localmente e lista todos os resultados, preservando destino, situação, estado vazio e mensagem de carregamento/erro. Os controles de nome e tipo ficam lado a lado, com labels Lumus; o tipo usa o seletor padrão em vez do cartão de categoria.
- **Validação da lista completa:** `npm run lint:styles`, `npm run typecheck`, exportação Web e bundle Android passaram. Após este refinamento visual, lint de estilos e typecheck passaram novamente.
- **Risco residual:** a consulta completa ainda percorre cursores internos; a composição final dos dois campos não foi verificada em navegador nem em aparelho Android.

## Ícones de categorias na Web — 2026-12-14

- **Moderado — legibilidade dos ícones:** cinco fontes TTF usadas pelo bundle público retornaram HTTP 404. A exportação local continha as fontes sob `assets/node_modules`; a configuração padrão do Firebase Hosting exclui esse caminho. A inicialização registrava a falha, mas seguia renderizando os ícones como quadrados.
- **Correção:** foi criada uma configuração Hosting dedicada ao diretório `dist`, removendo o ignore de `node_modules` apenas para os assets gerados do Expo, além de um verificador que confere a presença das fontes e a configuração antes do deploy.
- **Validação:** consulta somente leitura ao Hosting confirmou os 404; exportação Web de produção local e `npm run web:verify-icon-fonts` confirmaram os 19 arquivos TTF e as cinco famílias necessárias.
- **Risco residual:** a Web oficial continua sem essas fontes até uma publicação Hosting autorizada; confirmar os HTTP 200 após a publicação.
