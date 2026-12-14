# Arquitetura.md — Lumus Finanças

Leia este guia antes de alterar o projeto. O vault `Arquitetura/` descreve a base atual; o histórico da arquitetura encerrada está no ponto de recuperação, fora do código ativo.

## Estado atual

O Firebase oficial usa o modelo canônico da migração concluída em 22/11. A 1.7.1 registra movimentações pela data financeira de São Paulo e concilia as contas que têm saldo de referência confirmado. O recibo oficial vincula o cliente ao hash das Rules publicadas. Ver [[Migração Financeira Definitiva]] e [[Processo de Release]].

Frontend Expo 58 / React Native 0.88 / React 19.3 / TypeScript 6. Fundação Firebase Spark reconstruída com SDK oficial: Auth, perfis, contexto de acesso e Rules locais testadas. Etapa 03 acrescenta autorização verificada, isolamento, exportação criptografada e recuperação isolada. Bancos, Saldo Inicial, Categorias e operações bancárias de receitas e despesas têm implementação local para o emulador; o extrato inclui o histórico legado cujo contexto e tipo possam ser comprovados; os demais formatos, a conciliação antiga e a homologação física permanecem pendentes. Ver [[Fundação Firebase Spark]] e [[Segurança e Preparação para Produção]].

A entrada mantém os formulários existentes, agora integrados ao Auth emulator. Workspace exige sessão real no ambiente isolado. Fixtures sintéticas existem somente no emulador, por seed explícito; não criar identidade fictícia no frontend ou confirmar operações indisponíveis. Em 09/11, as Rules restritivas foram publicadas com autorização e o hash exato foi verificado. O cliente permite configuração produtiva explícita do mesmo projeto/app, sem fallback automático; o novo frontend não foi distribuído. Uma cópia real criptografada de 987 documentos Firestore foi restaurada em rede isolada com hashes iguais. Contas Auth têm agora cópia cifrada separada autorizada (três contas), com integridade verificada. Web real homologada com identidade autorizada; observação contínua das Rules comprovada. Estado atual e limites em [[Homologação e Recuperação da Etapa 03]].

## Mapa de trabalho

- Visão geral e módulos: [[MOC - Lumus Finanças]].
- Escopo, inventário, recuperação e verificações da limpeza: [[Remoção do Backend]].
- Fundação atual, ambiente, Rules, testes, consumo e preservação: [[Fundação Firebase Spark]], [[Autenticação]], [[Perfil do Usuário]].
- Segurança, compatibilidade publicada, backup/restore e implantação: [[Segurança e Preparação para Produção]], [[Homologação e Recuperação da Etapa 03]].
- Código e rotas: [[Organização do Código]], [[Navegação]], [[Visibilidade de Rotas]].
- UI e temas: [[Componentes UI]], [[Componentes por Sistema]], [[Sistema de Temas]], [[Auditoria de Design]].
- Estados e preferências: [[Hooks Customizados]], [[Privacidade de Valores]], [[Comportamento Pós-Registro]].
- Execução local: [[COMO-RODAR]], [[Versão Web]], [[Processo de Release]].
- Telas de domínio: consulte o documento do mesmo módulo no vault antes de alterar sua apresentação.

## Fronteiras

`app/` delega a `screens/mobile` e `screens/web`. Componentes reutilizáveis ficam em `components/`; tokens e contratos visuais em `design-system/`. `application/` contém operações de conta/erros; `domain/` valida e interpreta perfis sem SDK; `firebase/` concentra persistência/configuração. `SessionContext` compartilha uma sessão e perfil. `BankAccountsContext` compartilha páginas de contas por contexto, sem listeners duplicados; hooks de formulário/consulta coordenam as operações de banco. Hooks mantêm interação e indisponibilidade dos módulos ainda não reconstruídos. Telas, componentes e `types/presentation/` não importam SDKs.

Os antigos diretórios `backend`, `functions`, `services` e `repositories` foram eliminados. Não recriar sua API sob uma nova fachada. Qualquer futuro serviço deve ser definido independentemente, em uma funcionalidade pequena, verificável e autorizada.

## Regras de preservação

- Manter todas as rotas, telas, variantes, assets e identidade visual.
- Preservar o frontend original nas próximas etapas: recuperar seletivamente pelo histórico quando necessário e adaptar o backend aos componentes, formulários e navegação existentes. Não introduzir controles, informações ou painéis sem necessidade funcional comprovada.
- Manter NativeWind 4.2.1, Tailwind 3.4.18 e Gluestack 3.0.12.
- Usar tokens/classes de `design-system/`; não introduzir estilos visuais inline ou novas exceções sem necessidade de plataforma.
- Preservar acessibilidade, foco, labels e responsividade. Campos e rascunhos não podem ser apagados por uma falsa confirmação.
- Valores recebidos pelos modelos visuais continuam em centavos inteiros; máscaras de entrada e conversão de exibição não constituem cálculo de saldo ou transação.
- Preservar UIDs, documentos e campos legados. Inspeção oficial somente leitura, sem copiar PII para o repositório. Testes de gravação com dados sintéticos no projeto demo e no Spark isolado de homologação.
- Ações remotas exigem autorização específica: a publicação de Rules de 09/11 foi autorizada e concluída. Nenhuma autorização para migrar, excluir ou alterar dados financeiros/contas/infraestrutura paga está implícita.
- Diretriz permanente: usar exclusivamente recursos disponíveis no Firebase Spark gratuito, sem Blaze, faturamento, Cloud Functions ou Cloud Run. Minimizar consultas, gravações, listeners e carregamentos integrais; preservar dados e IDs. Testar no emulador antes de publicação e consultar a documentação oficial em caso de dúvida sobre custos ou cotas. Não criar dependência de recursos pagos; propor alternativa gratuita se uma funcionalidade segura não for viável no Spark.

## Verificação e documentação

Executar `npm run lint:styles` em mudanças de UI, tipos e os testes pertinentes. `npm run check` reúne estilos, tipos e testes do frontend. Exportar Web e bundles nativos quando a mudança afetar inicialização/imports. Distinguir exportação de execução instalada.

Atualizar o documento do módulo e este Active Context quando comportamento/arquitetura mudar. Usar `[[wiki-links]]` e nomes de arquivo com espaços no vault. Preservar alterações do usuário e criar recuperação antes de remoções amplas.

## Active Context

- 2026-12-14, atualizações Android por OTA: `expo-updates` usa o EAS Update com runtime por versão do app; builds locais apontam para `preview` por padrão, builds de produção usam `production`, e o emulador não busca atualizações remotas. A primeira instalação precisa de um APK compatível, com o pacote e certificado já instalados. Nenhuma publicação OTA foi feita. Ver [[Processo de Release]].

- 2026-12-14, categorias: seletores oferecem busca local por nome e tipo vinculado; o acordeão de Configurações mantém busca por nome e filtros de destino/situação. Os campos de nome e tipo ficam lado a lado, com labels e controles do formulário Lumus. Todas as categorias são agregadas antes da exibição, sem controles de paginação ou carregar mais. Os cursores continuam internos às consultas Firestore. Ver [[Gerenciamento de Tags]] e [[Configurações]].
- 2026-12-14, ícones de categoria: a Web oficial responde 404 para as cinco fontes TTF usadas nos ícones. A exportação contém os arquivos sob `assets/node_modules`, caminho excluído pelo ignore padrão do Firebase Hosting. Foi adicionada uma configuração Hosting isolada para `dist` sem esse ignore e uma verificação dos assets antes do deploy; nenhuma publicação foi feita. Ver [[Gerenciamento de Tags]] e [[Processo de Release]].

- 2026-12-14, indisponibilidade de lançamentos em dinheiro: a inspeção do Firebase oficial confirmou as Rules do recibo que exigem conta bancária nos novos lançamentos. O aviso em Web e Mobile identifica a restrição e preserva o formulário. A liberação depende da publicação das Rules compatíveis e de um novo cliente com recibo verificado. Ver [[Transações de Despesas]] e [[Processo de Release]].

- 2026-12-14, candidata local: o registro de uma parcela individual de despesa ou ganho obrigatório aceita o valor efetivo ajustado também em modelos mensais sem limite de parcelas. O previsto continua no modelo e a diferença fica no lançamento do ciclo; Rules oficiais e recibo de extensões não foram atualizados. Ver [[Despesas Fixas]], [[Receitas Fixas]] e [[Processo de Release]].

- 2026-12-14, permissões de vínculos: Meu perfil permite conceder ações financeiras por pessoa no Web e no Mobile. As Rules locais e a candidata canônica exigem autorização do titular para criar obrigatórios, confirmar ou estornar ciclos e operar outros registros vinculados. Publicação pendente. Ver [[Gerenciamento de Usuários]].

- 2026-12-14, homologação local: `homologation:prepare` agora informa quando o Firebase CLI não tem sessão e `homologation:web` indica quando a configuração local ainda não foi criada. A homologação 1.8.1 usa o Firebase oficial com gravações financeiras habilitadas; não é somente leitura. Ver [[Processo de Release]] e [[COMO-RODAR]].

- 2026-12-01, candidata 1.8.1 de estabilização Mobile. O SoLoader 0.13 corrige a falha nativa reproduzida ao carregar o pacote ARM64 em Android 15. A inicialização oferece recuperação, o bundle exclui as rotas Web e os calendários de obrigatórios consultam todas as páginas. O APK manteve o pacote e o certificado da 1.8.0 e foi instalado no AVD. A assinatura de debug limita a distribuição. Ver [[Processo de Release]] e [homologação Mobile](docs/homologacao-mobile-1.8.1.md).

- 2026-12-01, removidos o botão de atualização da análise por categoria, a orientação de cadastro na transferência e os controles de carregar mais das listas de obrigatórios. A rota de investimentos fica bloqueada e seu atalho não aparece na navegação. Ver [[Análise por Categoria]], [[Transferências]], [[Despesas Fixas]], [[Receitas Fixas]], [[Investimentos]] e [[Visibilidade de Rotas]].

- 2026-12-01, release 1.8.0: a Web oficial foi publicada no Hosting e comparada com a exportação local. O APK ARM64 usa `versionCode` 13, mantém o certificado anterior e passou as verificações de assinatura e alinhamento de 16 KiB. Nenhuma Rule ou dado financeiro foi alterado; a instalação física segue pendente por falta de aparelho conectado. Ver [[Processo de Release]].

- 2026-11-29, vínculos aceitos aparecem automaticamente na Home e nos formulários dos dois titulares. O banco escolhido determina onde a movimentação é gravada. A seleção manual de contexto e o segundo pedido de autorização saíram do fluxo. Àquela data, a revisão ainda era candidata local; sua distribuição foi concluída no release 1.8.0. Ver [[Gerenciamento de Usuários]], [[Perfil do Usuário]] e [[Transferências]].

- 2026-11-29, Configurações: situações de categorias em tabs, busca automática com debounce de 300 ms e tabela ajustada à largura do acordeão para manter as ações acessíveis, com labels alinhados ao padrão dos formulários de despesa. Ver [[Configurações]] e [[Gerenciamento de Tags]].

- 2026-11-29, Rules de vínculos publicadas no Firebase oficial e verificadas pelo hash. O projeto continua no Spark. A revisão usa horário do servidor na cota de convites e inclui exibição voluntária do nome por ID exato. A entrega oficial do cliente Web e Mobile segue em etapa própria. Ver [[Processo de Release]].

- 2026-11-29, Perfil e vínculos: copiar o ID agora mostra confirmação de sucesso, e a tela de gerenciamento agrupa solicitações/vínculos com contagens e estados vazios. Removido o botão visível de retorno ao Perfil; a navegação de sistema permanece. Ver [[Perfil do Usuário]], [[Gerenciamento de Usuários]] e [[Auditoria de Design]].

- 2026-11-27, candidata de vínculos testada localmente. O Perfil recupera convites por ID, aceite, recusa, cancelamento e desvinculação. A consulta individual e consolidada usa os contextos canônicos de titulares diretos. A análise por categoria usa o extrato autorizado, e a carteira usa projeções sanitizadas de saldos de investimentos. A inspeção oficial confirmou Spark e encontrou uma referência recíproca sem prova protegida de consentimento. Ver [[Gerenciamento de Usuários]], [[Análise por Categoria]], [[Investimentos]] e [[Processo de Release]].

- 2026-11-25, revisão funcional local Web e Mobile. Categorias usam destinos compartilhados, filtros antes da paginação e retorno ao formulário com a categoria selecionada. A Home recupera gastos por data civil e atividade anual por contexto. O emulador e a candidata canônica cobrem dinheiro, classificação de despesas e valor efetivo por parcela. O vínculo pessoal legado citado depende de uma concessão protegida verificável. Ver [[Gerenciamento de Tags]], [[Dashboard Home]], [[Despesas Fixas]], [[Transações de Despesas]] e [[Gerenciamento de Usuários]].

- 2026-11-24, entrega da 1.7.1. O Hosting oficial serve a Web atualizada. O APK ARM64 assinado usa o mesmo certificado da 1.7.0 e inclui o recibo das Rules ativas. A execução em aparelho Android continua pendente. Ver [[Processo de Release]].

- 2026-11-23, 1.7.1. Os formulários financeiros pedem a data civil de São Paulo. As contas com saldo de referência conciliam pelo dia escolhido, com confirmação por conta no próprio dia e histórico retroativo sem efeito bancário. Home e extrato usam a mesma ordem por dia, criação e ID. Ver [[Gerenciamento de Bancos]], [[Dashboard Home]] e [[Processo de Release]].

- 2026-11-23, versão 1.7.0. O perfil abre grupos verificados por claim e grant. O aplicativo retorna ao contexto pessoal ao perder o grupo e descarta as telas com dados do escopo anterior. Um listener de movimentação por contexto invalida saldo, Home e extrato após gravações confirmadas. As duas sessões oficiais do canário confirmaram os UIDs originais e o isolamento. A Web 1.7 substituiu o cliente legado no Hosting e as Rules finais do manifesto foram publicadas. Os três bancos são pessoais e cada titular confirma o saldo de referência da sua conta. Ver [[Gerenciamento de Usuários]], [[Dashboard Home]] e [relatório 1.7](docs/mvp170-resultado.md).

- 2026-11-22, migração 1.6.0 aplicada e conferida em produção. O manifesto `cac026c02613b47ff75bb926eca9c73713f15626379ca69555a554aaa610084e` resultou em 829 criações, 987 origens preservadas e 22 exceções intactas. Os dois índices estão em `READY`. A transição mantém operações financeiras bloqueadas até a validação das sessões oficiais. Ver [[Migração Financeira Definitiva]] e [manifesto de corte](docs/mvp160-corte.md).

- 2026-11-22, preparação da 1.6.0. A nova captura reproduziu as 987 origens e o Auth. A restauração isolada conferiu os 829 destinos do manifesto atualizado, com 22 exceções preservadas. O formulário original aceita horário de São Paulo com precisão de minuto para lançar após a referência no mesmo dia. As sessões oficiais, a ativação por titular e a primeira movimentação real dependem do corte autorizado. Ver [[Migração Financeira Definitiva]] e [manifesto de corte](docs/mvp160-corte.md).

- 2026-11-20, MVP 1.6.0-rc.2. A captura atual e o ensaio isolado conferiram 987 origens preservadas, 830 transformações de origem e 829 destinos. O manifesto propõe preservar 22 exceções identificadas pelo hash. O canário mantém leituras dos clientes atuais e abre a consulta canônica antes da liberação. Estornos bancários, totais do mês, próximos compromissos e extrato em dinheiro foram ligados à interface existente. As duas fases de Rules, os dois índices e as referências das contas aguardam o corte autorizado. Ver [[Migração Financeira Definitiva]] e [manifesto de corte](docs/mvp160-corte.md).

- 2026-11-20, conciliação da 1.6.0. Os 987 documentos oficiais foram capturados e restaurados com prova de integridade. Os dois logins foram verificados e os contextos pessoais foram preservados. A revisão associou os lançamentos confirmados à conta utilizada, com a autoria original. A simulação passou de 852 para 22 pendências, sem ajuste de saldo. O corte depende de conciliar as referências restantes e aprovar o manifesto. Ver [[Migração Financeira Definitiva]] e [Conciliação de 20/11](docs/mvp160-conciliacao.md).

- 2026-11-18, MVP 1.6.0-rc.1. Captura oficial criptografada e restauração de 987 documentos conferidas. A simulação mantém 852 documentos em revisão, com 38 associações de bancos e categorias sem evidência independente. O projeto Spark isolado usa a candidata canônica para validação com dados sintéticos. Produção permanece em consulta até a resolução das associações e a autorização do corte. Ver [[Migração Financeira Definitiva]].


- 2026-11-18, MVP 1.5.2. O build Android de homologação usa o Firebase oficial e o mesmo identificador dos APKs oficiais de teste anteriores. O build de desenvolvimento usa o identificador do emulador. A Web oficial e o Android oficial autenticam contas existentes e mantêm as ações financeiras bloqueadas; o emulador conserva os fluxos financeiros. A validação de ativação continua descrita em [[Processo de Release]] e `docs/mvp15-ativacao.md`.

- 2026-11-17, MVP 1.5.1 local. Os formulários originais gerenciam modelos obrigatórios e confirmam pagamentos e recebimentos por ciclo em uma transação com o saldo. As Configurações abrem registros legados por ID informado e as páginas de categorias revalidam cada registro antes da entrega. A descoberta legada automática continua condicionada a uma fonte de autorização consultável e revisada. Produção permanece bloqueada. Ver [[Despesas Fixas]], [[Receitas Fixas]] e `docs/mvp15-ativacao.md`.

- 2026-11-17, MVP 1.5 de teste: os formulários de transferência e saque usam o razão da etapa 06 no emulador. As duas pontas da transferência e os dois saldos são gravados juntos. Ganhos e gastos obrigatórios avulsos podem ser registrados pelo seletor de categorias original. Modelos e confirmações por ciclo seguem pendentes. O bloqueio de descoberta legada impede a publicação integral. Ver [[Transferências]], [[Resgate de Caixa]] e `docs/mvp15-ativacao.md`.

- 2026-11-16, MVP 1.4: descoberta experimental por ponteiros de bancos e movimentos foi retirada do cliente e negada nas Rules locais; a consulta direta de categorias pessoais com campos de grupo explicitamente nulos continua bloqueada pelas Rules ao verificar vínculos contraditórios. Sem esses campos, a consulta pontual por ID continua possível, mas a descoberta automática segura permanece limitada. Produção e gravações seguem bloqueadas; ver [[Gerenciamento de Bancos]] e `docs/mvp-ativacao-controlada.md`.

- 2026-11-16, índice legado no emulador: o titular autorizou preparar ponteiros protegidos, sem modificar documentos históricos nem criar vínculos de ativação. O índice pessoal local descobre IDs de bancos, categorias e movimentos com campos de grupo ausentes; movimentos guardam também data e conta para paginação. Cada documento original é novamente lido sob Rules. Produção continua sem escrita ou publicação; ver [[Gerenciamento de Bancos]] e `docs/mvp-ativacao-controlada.md`.

- 2026-11-16, MVP 1.2.1: consultas pontuais do próprio titular a documentos legados sem campos de grupo foram habilitadas nas Rules locais; registros com grupo explícito dependem de autorização atual, e acessos à nova arquitetura continuam protegidos. A listagem por `personId` de documentos com campos ausentes continua bloqueada: alternativas testadas no emulador incluíram indevidamente documento de grupo ou omitiram documentos sem os campos. Não publicar a candidata; ver [[Gerenciamento de Bancos]] e `docs/mvp-ativacao-controlada.md`.

- 2026-11-16, MVP 1.2: prévia pessoal somente leitura com data e hora explícitas em São Paulo; a confirmação financeira continua restrita ao emulador. A comparação das Rules revelou incompatibilidade da candidata com consultas legadas hoje usadas em produção, que bloqueia sua publicação. Cópia anterior não comprova estado atual; não houve escrita ou publicação. Ver [[Gerenciamento de Bancos]] e `docs/mvp-ativacao-controlada.md`.

- 2026-11-14, MVP 1.1: protótipo apenas no emulador para referência manual de conta pessoal legada, com abertura atômica, confirmação, vínculo e corte de data nas Rules locais. O formulário original oferece simulação e confirmação apenas no emulador. A sessão oficial mostrou duas contas do UID sem os três campos de contexto explícitos; para esses casos, o candidato suporta vínculo protegido específico, sem escrita pelo cliente. O titular identificou a primeira conta como pessoal; nenhum vínculo ou conta foi criado em produção. A referência não comprova extrato bancário nem libera produção. Ver [[Gerenciamento de Bancos]] e `docs/mvp-ativacao-controlada.md`.

- 2026-11-14, MVP pessoal: homologação oficial continua somente leitura; as contas antigas sem conciliação permanecem bloqueadas. Corrigida a referência ausente da imagem de splash para permitir prebuild Android. Fluxos financeiros continuam restritos ao emulador e o procedimento de ativação futura está em `docs/mvp-ativacao-controlada.md`. Ver [[Processo de Release]].

- 2026-11-14, etapa 08: inventário paginado e comparação local condicionada a evidência externa; nenhuma análise libera contas antigas ou escreve em produção. A primeira página consultada na sessão oficial encontrou snapshots em duas contas, ambas pendentes; faltam prova de abrangência e incorporação segura. Ver [[Gerenciamento de Bancos]].

- 2026-11-14: por autorização específica, somente o índice `cashRescues` `CICAgJiHgokK` foi criado em produção e está `READY`. Os 26 índices anteriores, as Rules e o faturamento desativado foram verificados sem mudanças. A consulta descendente com a sessão oficial respondeu sem fallback; a página estava sem saques. O usuário relatou saque em conta vinculada, mas a sessão não apresentou autorização protegida verificável para outro titular ou grupo. Paginação com 45 saques permanece comprovada no emulador. Ver [[Dashboard Home]] e `docs/stage-07-indice-saques.md`.

- 2026-11-14: paginação de 45 saques e Rules exercitadas no emulador; o índice descendente ainda não existe no projeto oficial. Procedimento de criação isolada preparado em `docs/stage-07-indice-saques.md`, sem publicação ou escrita em produção. O emulador não valida existência de índices compostos.

- 2026-11-14: Home e extrato compartilham o leitor e o componente de movimentações; na conta oficial o usuário confirmou bancos, histórico e apresentação equivalente. Transferências com direção válida, saques verificáveis e referências explícitas aos últimos movimentos obrigatórios são identificados sem escrita. Uma página completa de saques exige período menor; saldos antigos seguem não conciliados. Ver [[Dashboard Home]].

- 2026-11-13: por autorização expressa do usuário, a homologação pessoal somente leitura mostra registros legados do UID autenticado mesmo quando os campos de grupo estão ausentes. Essa ausência não comprova que o registro seja pessoal; associações de grupo explícitas continuam excluídas. Não há alteração de saldo nem escrita em produção. Ver [[Fundação Firebase Spark]].

- 2026-11-13: a Home sinaliza, sem expor IDs ou consultar contas de terceiros, se uma autorização protegida verificada contém acesso compartilhado ou vínculos de grupo enquanto o perfil está no contexto pessoal. Uma autorização não verificável não concede acesso nem bloqueia a consulta pessoal. A leitura dos bancos compartilhados continua pendente; nenhuma alteração em produção foi realizada. Ver [[Fundação Firebase Spark]].

- 2026-11-13, SDK 58: dependências Expo alinhadas, referências nativas adaptadas à API TypeScript estrita e APIs removidas da barra de status substituídas pelo comportamento disponível na plataforma. O Expo Doctor e as verificações locais passaram; login sintético e Home no emulador foram exercitados em desktop e largura de celular. A sessão oficial do usuário não foi inspecionada nesta execução. A Home sinaliza origens bancárias incompletas e categorias sinalizam registros não verificados; documentos legados sem associação comprovável continuam protegidos. Nenhuma alteração de produção foi feita. Ver [[Versão Web]] e [[Fundação Firebase Spark]].

- 2026-11-13: homologação pessoal local com o projeto Firebase existente em modo de consulta. Escritas de perfil, cadastro Auth e operações financeiras são recusadas na camada de dados fora do projeto demo; login e logout continuam disponíveis. As Rules publicadas ainda não permitem as coleções financeiras novas; apenas origens legadas com associação comprovável podem aparecer. Saldos antigos não são presumidos. Sem deploy, migração ou escrita real. Ver [[Fundação Firebase Spark]].

- 2026-11-12, continuação da etapa 06: o extrato combina páginas de movimentos novos e legados autorizados, sem gravar ou recalcular saldos históricos. As Rules locais exigem contexto pessoal explícito ou participação atual no caminho protegido do grupo. Ações de bancos foram reconectadas ao acordeão original de Configurações e o painel adicional saiu do extrato. Sem prova de completude, contas antigas seguem sem saldo calculado e bloqueadas para novas operações. Não houve deploy nem migração. Ver [[Transações de Receitas]], [[Transações de Despesas]] e [[Gerenciamento de Bancos]].

- 2026-11-12, etapa 06 em andamento: lançamentos bancários `posted`/cancelados no emulador, centavos e saldo da conta atualizados em transação e verificados pelas Rules. Formulários e extrato existentes conectados, sem deploy. Dados antigos não são migrados nem aplicados automaticamente ao saldo; a leitura pontual pessoal legada existe, mas o extrato legado e a conciliação ainda não estão integrados. Datas futuras, dinheiro físico e módulos posteriores permanecem indisponíveis. Ver [[Transações de Receitas]], [[Transações de Despesas]] e [[Gerenciamento de Bancos]].

- 2026-11-11, etapa 05: simplificação das categorias no emulador, sem reservas de nomes nem preparação administrativa para novos cadastros; permissões de contexto e dados históricos permanecem protegidos. Sem deploy ou alteração de dados reais. Ver [[Gerenciamento de Tags]].

- 2026-11-10, etapa 05 em andamento: categorias integradas aos componentes originais no emulador, com preservação de IDs e arquivamento. A candidata permanece sem publicação e não está homologada para produção: há limitações de autoridade e concorrência em tags legadas de grupo. Ver [[Gerenciamento de Tags]].

- 2026-11-10: início da etapa 05. O painel adicional de contas foi removido da Home, preservando o carrossel existente. Rotas de módulos ainda não reconstruídos permanecem bloqueadas, independentemente da preferência local; categorias ainda não foram reconstruídas. Ver [[Visibilidade de Rotas]] e [[Gerenciamento de Tags]].

- 2026-11-08: remoção local integral da arquitetura anterior e desacoplamento do frontend. Recuperação em `recovery/backend-removal-20261108` (`594f2d2`) e bundle independente. Todas as telas/rotas preservadas. Sem novo backend, deploy ou alteração remota. Resultados e limites: [[Remoção do Backend]].
- 2026-11-08, etapa 02: fundação Firebase Spark local implementada. Recuperação anterior em `recovery/firebase-foundation-20261108` (`ea9e261`). Produção inspecionada somente leitura: faturamento desativado, Standard gratuito, Rules permissivas críticas ainda publicadas. Cliente restrito ao emulador; sem migração/deploy. Escopo, evidências e limites em [[Fundação Firebase Spark]].

- 2026-11-08, etapa 03: Rules restritivas, claims/autorização protegida, sessão/erros de contexto e exportação AES-GCM/restauração isolada implementados. Recuperação de código em `recovery/security-stage03-20261108` (`e86a55f`). Matriz com Web publicada, testes de ataques e reinício do navegador; nenhuma mudança em produção. Compatibilidade mobile instalada e backup real permanecem pendentes. Ver [[Segurança e Preparação para Produção]].

- 2026-11-09: publicação autorizada somente de `firestore.rules`, SHA-256 `8673e2d0d47641cf787484013a418b642442595994bdcbcbb0e9091c5f6179c8`, verificada no ruleset `16a9d21b-64c9-4815-87c0-5e66b6b8b930`. Cópia real Firestore autorizada separadamente: 987 documentos restaurados com igualdade integral; dois perfis interpretados e dois acessos cruzados negados no emulador. Zero alterações de documentos/contas/Hosting/faturamento. Suspensão dos fluxos financeiros antigos aceita; monitoramento adicional somente leitura agendado. Contas Auth, aparelhos e login produtivo continuam fora das provas concluídas.

- 2026-11-09, finalização da etapa 03: observação de 61 amostras/3.608 segundos monotônicos, métricas históricas analisadas, oito cenários Web reais homologados; 987 documentos restaurados novamente a partir do destino aprovado e três contas Auth exportadas cifradas com parâmetros disponíveis. Recuperação integrada sintética Auth+Firestore+UI passou. Chave co-localizada por decisão expressa do proprietário; sem independência física. Android real identificado, Expo Go 58 incompatível com SDK57 e instalação regressiva recusada; homologação física depende de ambiente compatível. Ver [[Homologação e Recuperação da Etapa 03]].

- 2026-11-09, Android físico: Expo Go58 substituído por57.0.9 com autorização específica. Oito cenários de homologação assistida verificados em SM_S926B: perfil/UID, sessão após reinício, offline/reconexão, logout e link privado após reinício. Login/menu/logout manuais; demais estados e persistência conferidos por ADB. Uma linha em InputField corrige encaminhamento dos rótulos, sem mudança visual. Navegação original mantida, sem publicação ou escrita financeira. Limites e recibos em [[Homologação e Recuperação da Etapa 03]].

- 2026-11-09, etapa04: Bancos e Saldo Inicial implementados no projeto demo, com par conta/abertura atômico e imutável, centavos inteiros, idempotência persistida, edição com revisão e arquivamento de saldo zero. Legados preservados, saldo histórico em conciliação. Regras locais novas; produção permanece naEtapa03. Recuperação de código: `recovery/banks-opening-stage04-20261109` (`6cdf312`). Ver [[Gerenciamento de Bancos]] e `docs/stage-04-report.md` para evidências e limites.
