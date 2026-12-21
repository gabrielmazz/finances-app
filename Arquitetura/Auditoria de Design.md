---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Auditoria de Design

## Permissões de valor efetivo em ciclos obrigatórios — 2026-12-21

- **Moderado — alteração de um valor previsto precisava de autorização própria:** o titular agora habilita ajuste de pagamentos e recebimentos obrigatórios na seção Conta principal; titulares vinculados controlam as mesmas concessões para cada pessoa.
- **Comportamento:** ajustar exige também permissão de confirmar o ciclo. A diferença vale para uma única parcela, mantém o previsto do modelo e aplica ao saldo o valor efetivo. Web, Mobile, listas e Home só expõem o campo quando há concessão.
- **Disponibilidade técnica:** `paymentExtensionsEnabled` continua desativado no recibo oficial e as Rules oficiais ainda não aceitam as novas concessões. O mapa completo fica em [[Processo de Release]].
- **Risco residual:** esta execução não publicou Rules, não alterou o recibo e não fez inspeção visual em navegador ou aparelho.

## Permissão e registro de ajuste de saldo — 2026-12-21

- **Moderado — correção de saldo altera o valor mostrado no Lumus:** o formulário agora avisa que o valor informado muda o saldo registrado. Em Meu perfil, o titular pode conceder ou retirar uma permissão independente para ajustes nas contas pessoais ativas com saldo confirmado.
- **Conta principal:** o titular agora tem um botão próprio de Permissões. A permissão de ajuste começa desligada, é salva separada dos grants de vínculo e precisa estar ativa para registrar ou reverter um ajuste próprio.
- **Apresentação da ajuda:** a explicação extensa saiu debaixo da caixa e foi para o `FormInfoPopover` ao lado do rótulo nas telas Web e Mobile, incluindo a opção da conta principal.
- **Correção:** Web e Mobile mostram a mesma explicação da permissão. BankMovements e Últimas movimentações identificam o ajuste em marrom/vermelho e detalham titular/autor, saldo anterior e saldo informado; o registro não entra nos totais de receitas/despesas.
- **Rules:** as candidatas locais permitem ao titular manter `financialUserSelfPermissions/{uid}` e verificam essa escolha no registro e na reversão. `security/financial-links-published.rules` não foi alterada; a nova autorização depende do próximo [[Processo de Release]].
- **Validação:** `npm run lint:styles`, `git diff --check`, exportação Web e a integração de relacionamentos (Rules locais, canônicas e canary) passaram. `npm run typecheck` esgotou a pilha do TypeScript 6; com pilha maior, o processo chegou ao limite de heap de 4 GB.
- **Risco residual:** sem inspeção visual em navegador/aparelho. A suíte geral também reportou um teste de recuperação que não iniciou por falta do Chromium. A concessão nova depende de publicar as Rules candidatas.

## Camadas do banco vinculado — 2026-12-21

- **Baixo — contorno do seletor encoberto pelo painel de saldo:** o painel conectado podia se sobrepor ao gatilho do banco.
- **Correção:** o gatilho usa a camada `relative z-10`, acima do painel `z-0`, seguindo o padrão de Transferência e Resgate.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram.
- **Risco residual:** sem captura visual após o ajuste.

## Histórico da carteira de investimentos — 2026-12-21

- **Baixo — histórico difícil de percorrer:** os eventos apareciam como linhas de texto contínuas, sem agrupamento visual ou detalhes de saldo.
- **Correção:** Web e Mobile organizam os eventos em uma timeline inspirada nos próximos compromissos da Home: badge de data, descrição, valor e saldo após. Cada evento expande para mostrar saldo anterior, saldo após e descontos, preservando a preferência de ocultação de valores e a paginação existente.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram. Inspeção visual Web com dados sintéticos em 1440×1000 e 390×844.
- **Risco residual:** sem inspeção em aparelho nativo ou no tema escuro.

## Cadastro Web de investimentos — 2026-12-20

- **Baixo — retorno visual e saldo desconectados:** os dias do calendário não tinham estado de hover e o saldo aparecia como um campo separado do banco vinculado.
- **Correção:** os dias selecionáveis aplicam o contrato Web de hover do Lumus. O saldo confirmado, carregamento ou falha aparecem no painel anexado ao banco selecionado; o campo separado foi removido.
- **Validação:** `npm run lint:styles` e `npm run typecheck` passaram.
- **Risco residual:** sem captura visual após a alteração.

## Input de saldo real — 2026-12-20

- **Baixo — campo desalinhado ao sistema:** a variante Web usava Mantine `NumberInput` com estrutura e dimensões próprias, diferentes dos campos comuns.
- **Correção:** Web e Mobile usam agora a mesma estrutura Gluestack `Input`, `InputField` e `InputSlot`. A máscara de moeda, o botão de sinal e as validações permanecem.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram.
- **Risco residual:** sem inspeção visual pós-alteração em navegador ou aparelho.

## Espaçamento dos grupos de Configurações — 2026-12-20

- **Baixo — títulos com distâncias diferentes:** o primeiro item de “Configurações avançadas” ficava mais próximo do título que os itens de “Relações dentro do Aplicativo”.
- **Correção:** Web e Mobile aplicam 16 px abaixo do título de configurações avançadas, igual ao intervalo que já existia no grupo de relações.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram.
- **Risco residual:** sem inspeção visual no navegador ou aparelho.

## Contornos de foco em botões e Home — 2026-12-20

- **Moderado — contornos escuros em ações:** anéis de foco sem escopo de plataforma e o outline padrão do navegador apareciam como bordas escuras em botões, ícones e linhas da Home.
- **Correção:** ações preenchidas, botões de ícone e linhas de compromissos zeram a borda e suprimem o outline padrão no Web. O anel `lumus-focus` fica restrito ao foco de teclado Web; os controles nativos não recebem anel CSS. A variante `outline` e os contornos coloridos dos badges de data permanecem.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram.
- **Risco residual:** sem inspeção visual em aparelho Android ou iOS.

## Campos de data e tooltips nos formulários obrigatórios — 2026-12-20

- **Moderado — controles de recorrência dispersos:** dia útil, parcelamento e lembrete ficavam em seções inferiores; a ajuda do crédito ocupava espaço permanente e o ícone de informação não tinha tamanho e alinhamento uniformes.
- **Correção:** ganhos e despesas mostram o dia útil em card separado abaixo do campo de recebimento/vencimento, antes dos cards de parcelamento e lembrete. O switch de dia útil libera depois de preencher nome e valor previsto positivo. A explicação do crédito virou tooltip; o accordion inferior foi removido. Web e Mobile usam rótulos compactos em caixa alta. O gatilho de 20×20 px alinha o centro do ícone ao texto e mantém área de toque de 44×44 px.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram. No Web local, o DOM confirmou os centros verticais iguais entre ícone e rótulo; o card de dia útil aparece depois do campo de data nos formulários de despesas e ganhos.
- **Risco residual:** sem captura visual no navegador ou aparelho.

## Espaçamento inicial dos formulários e Configurações Web — 2026-12-20

- **Baixo — início do conteúdo desalinhado:** Transferência, Resgate e Configurações começavam com margem externa de 16 px, enquanto os formulários Web de despesas e ganhos usam 28 px de espaçamento interno antes do conteúdo.
- **Correção:** os contêineres principais Web agora usam o mesmo `pt-7`; as variantes Mobile mantêm o `mt-4`, alinhado aos formulários Mobile.
- **Validação:** `npm run lint:styles` e `git diff --check` passaram.
- **Risco residual:** sem inspeção visual no navegador.

## Dropdowns Web de filtros e formulários — 2026-12-20

- **Moderado — apresentação inconsistente:** alguns `Select` Web abriam o menu nativo do navegador, com aparência cinza fora do design system, em filtros de categoria, tipo da conta e campos de investimento.
- **Correção:** os dropdowns Web reutilizam `WebSelectField`, com gatilho de 48 px, texto de 16 px e espaçamento tipográfico normal; superfície, opções, foco, disabled e posicionamento vêm dos contratos Lumus. O Mobile conserva os `Select` Gluestack com Actionsheet; valores e regras dos campos não mudaram.
- **Validação:** `npm run typecheck`, `EXPO_PUBLIC_FIREBASE_MODE=emulator npm run web:export` e `git diff --check` nos arquivos do ajuste passaram. `npm run lint:styles` segue bloqueado por um `style` inline sem registro em `components/uiverse/shared/form-info-popover.tsx`.
- **Risco residual:** a sessão do navegador local chegou somente à tela de login; filtros autenticados não foram inspecionados visualmente. Conferir tema claro/escuro, teclado e estados desabilitados.

## Hover em datas, bancos e categorias — 2026-12-20

- **Moderado — ponteiro fora do campo visual:** os seletores de banco/categoria não recebiam o contrato compartilhado de hover; o calendário desenha o campo dentro de um `Pressable`, que era o elemento sob o ponteiro.
- **Correção:** os gatilhos de banco e categoria agora usam `inputInteraction`. Os campos de data encaminham a entrada/saída do ponteiro ao contorno visual, incluindo o intervalo de datas na Home. Inputs, datas e seletores preservam foco e estado aberto; classes web mantêm o hover restrito ao Web.
- **Validação:** `npm run lint:styles`, `npm run typecheck`, `EXPO_PUBLIC_FIREBASE_MODE=emulator npm run web:export` e `git diff --check` passaram.
- **Risco residual:** sem inspeção visual no navegador; validar tema claro/escuro e comportamento com os controles desabilitados.

## Crédito e fatura — 2026-12-19

- Saldo e fatura aberta ocupam cards pareados no Bank Movement; os cards de banco da Home também mostram a fatura da própria conta.
- Compras e quitações usam a paleta rosa escuro do design system; os gastos obrigatórios marcados no crédito identificam essa modalidade nos cards e no formulário de registro.
- A fatura respeita o estado de leitura e a preferência de ocultação de valores. Falhas não aparecem como fatura zerada.
- Typecheck, lint de estilos e exportações Web/Android passaram. A inspeção visual em navegador e Android continua pendente.

## Interação e contraste do filtro de categorias — 2026-12-19

- **Moderado — dropdown preso no Mobile:** o `TagsInput` fica em Expo DOM e não recebe os toques nativos feitos fora do WebView.
- **Correção:** BankMovements Mobile identifica toques fora dos limites do campo e chama o fechamento/blur exposto pelo Expo DOM. As tags e opções passaram a compartilhar fundo azul-marinho escuro e labels/ícones brancos no Web e no Mobile.
- **Validação:** `git diff --check` passou. `npm run lint:styles` falha porque `design-system/tokens.ts` contém 124 hexadecimais para uma dívida registrada de 118; `npm run typecheck` encontra 5 erros em `firebase/movements.ts`, fora dos arquivos deste ajuste.
- **Risco residual:** validar o toque de seleção e o fechamento fora do campo em aparelho Android; não houve inspeção visual nesta sessão.

## Interação dos campos — 2026-12-19

- **Moderado — feedback inconsistente:** hover e foco variavam entre campos Gluestack, Mantine, data, valor e seletores próprios. O inventário cobriu formulários Web/Mobile de movimentações, recorrências, bancos e transferências; Assistente; filtros; perfil Web; e campos de quantidade nos modais de compromissos.
- **Correção:** um contrato em `design-system/tokens.ts` aplica no Web a transição de borda/anel amarelo ao hover; o foco existente permanece marcado. Inputs, textareas, selects, datas, valores e tags Mantine usam o contrato compartilhado. O hover não é emitido para nativo; os estados nativos de foco, validação, desabilitado e toque preservam seus contratos.
- **Validação:** `npm run lint:styles`, `npm run typecheck`, `npm run web:export` e `git diff --check` passaram. Sem captura visual no navegador ou inspeção em aparelho.
- **Risco residual:** revisar hover/foco em navegador com tema claro/escuro e estados inválido/desabilitado; animações nativas não foram alteradas.

## Timelines de despesas e ganhos obrigatórios Web — 2026-12-19

- **Baixo — contorno inconsistente:** os pontos das listas Web de gastos e ganhos obrigatórios ainda usavam a borda branca presente na variante geral da timeline.
- **Correção:** as duas listas Web usam agora a mesma variante preenchida e sem contorno da Home; cores de situação e apresentações Mobile permanecem iguais.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Sem captura visual no navegador.
- **Risco residual:** conferir visualmente no navegador.

## Filtro de categorias do extrato Mobile — 2026-12-19

- **Moderado — filtros divergentes:** Web aceitava várias categorias no `TagsInput`; Mobile aceitava apenas uma categoria em chips, e o campo Web não destacava no hover.
- **Correção:** Mobile agora usa o mesmo `TagsInput` Mantine dentro de Expo DOM. Selecionar várias categorias inclui movimentações de qualquer uma delas; limpar a seleção volta a mostrar todas. No Web, o campo destaca borda e anel no hover, seguindo o foco já existente. Chips e opções usam foreground com contraste adequado sobre o amarelo.
- **Validação:** `npm run lint:styles`, typecheck isolado das telas e do componente e `npx expo export --platform android` passaram. `npm run typecheck` e `npm run web:export` estão bloqueados por JSX malformado em `screens/web/AddRegisterGainScreen.web.tsx:1100`, fora desta alteração. Sem inspeção visual em navegador ou aparelho.
- **Risco residual:** conferir o tamanho do menu aberto do Expo DOM e o hover no navegador.

## Foreground dos botões preenchidos — 2026-12-19

- **Moderado — conteúdo destoante:** várias ações primárias mostravam label escuro enquanto o ícone correspondente já estava branco, como no download do resumo PDF em BankMovements Web/Mobile.
- **Correção:** `ButtonText` e `ButtonIcon` da variante primária preenchida agora usam branco; os contratos de submit e os overrides equivalentes em Auth, Perfil, Assistente, relacionamentos, inicialização e controles selecionados foram alinhados nas duas plataformas. Botões neutros, `outline` e `link` preservam as cores próprias.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` nos arquivos deste ajuste passaram. A checagem do worktree todo aponta whitespace no diff de `screens/web/CategoryAnalysisScreen.web.tsx:515`, fora deste ajuste. Sem captura visual ou inspeção em aparelho.
- **Risco residual:** branco sobre `#FACC15` tem contraste aproximado de 1,53:1 no tema claro e sobre `#FDE047`, 1,32:1 no escuro. Conferir a leitura em tela com brilho baixo.

## Campos de escolha de pagamento nas despesas — 2026-12-19

- **Moderado — controles com dimensões diferentes:** Banco/Dinheiro e Débito/Crédito usavam agrupamentos e tamanhos distintos nas variantes Web e Mobile.
- **Correção:** `PaymentChoiceCard` aplica a mesma borda, largura e alvo mínimo aos dois grupos; selecionar Dinheiro não repete a mensagem sobre vínculo bancário. O aviso de indisponibilidade ao salvar permanece.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Sem captura visual no navegador ou inspeção em aparelho.
- **Risco residual:** confirmar a composição em navegador e aparelho, especialmente em largura compacta.

## Campos de escolha nos ganhos — 2026-12-19

- **Moderado — grupos de escolha inconsistentes:** Renda variável/Pagamento externo usavam checkboxes, enquanto Recebimento em Banco/Dinheiro usava controles com dimensões diferentes nas telas Web e Mobile.
- **Correção:** os dois grupos agora usam o `PaymentChoiceCard` compartilhado. O banco aparece abaixo do cartão quando Banco está selecionado; o texto auxiliar de vínculo bancário não aparece em Dinheiro. Estado, `paymentFormats` e `accountId` mantêm as regras existentes.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` passaram. Sem captura visual no navegador ou inspeção em aparelho.
- **Risco residual:** conferir a quebra dos rótulos em largura compacta.

## Pontos da timeline do extrato Web — 2026-12-19

- **Baixo — contorno destoante:** os pontos do extrato Web tinham uma borda branca que também aparecia na timeline da Home antes do ajuste anterior.
- **Correção:** o extrato Web reutiliza agora a variante preenchida e sem contorno da Home. A timeline Mobile e as demais timelines não mudaram.
- **Validação:** `npm run typecheck` e `git diff --check` aprovados. Naquele ajuste, `npm run lint:styles` apontava um valor Tailwind arbitrário em `design-system/transactions.ts`; a atualização dos campos de pagamento removeu esse valor e o lint atual passou. Sem captura visual no navegador.
- **Risco residual:** conferir visualmente no navegador.

## Ícone de saque na navegação — 2026-12-19

- **Baixo — itens com o mesmo símbolo:** “Registrar saque” e “Gastos obrigatórios” usavam `BanknoteArrowDown`, dificultando distinguir as ações no menu.
- **Correção:** “Registrar saque” usa `Wallet` na Web e no Mobile; gastos obrigatórios preservam `BanknoteArrowDown`.
- **Validação:** `npm run lint:styles` e `npm run typecheck` aprovados; exportação Web concluída. O bundle principal Android compilou, mas a exportação terminou com código 137 durante a geração dos bundles Expo DOM. `git diff --check` aprovado.
- **Risco residual:** sem inspeção visual em navegador ou aparelho; exportação Android completa não concluída.

## Accordions de histórico na Home Mobile — 2026-12-19

- **Moderado — apresentação divergente:** os dois gráficos não tinham tooltip no Mobile; “Últimas movimentações” usava outro cabeçalho, e o gatilho de informação ocupava somente a largura visual do ícone. As três seções também não tinham o mesmo intervalo quando recolhidas ou expandidas. Os títulos da Home ainda recebiam padding à esquerda.
- **Correção:** os três históricos agora compartilham um cabeçalho Mobile, tooltips com alvo 44×44 e espaçamentos uniformes entre cabeçalhos, conteúdo e seções. Removido o recuo inicial dos títulos na Home Web/Mobile.
- **Validação:** `npm run lint:styles`, `npm run typecheck`, `npx expo export --platform android`, `npm run web:export` e `git diff --check` aprovados. Sem captura visual ou inspeção em aparelho.
- **Risco residual:** conferir o resultado em aparelho.

## Espaço entre chevron e informação — 2026-12-19

- **Moderado — espaçamento horizontal e inferior divergentes:** o gatilho de informação da timeline não aplicava a classe `infoButton`, então a área do ícone tinha apenas sua largura visual; `hitSlop` não participa do layout. O contêiner também não compartilhava o padding inferior dos históricos.
- **Correção:** aplicada a mesma classe `infoButton` (alvo 44×44) e o contrato `expenseChartSection` ao contêiner. A composição do cabeçalho e o extrato independente permanecem preservados.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Sem captura visual no navegador.
- **Risco residual:** conferir visualmente no navegador.

## Label do período na Home Web — 2026-12-19

- **Baixo — hierarquia inconsistente:** o label “Período deste mês” usava texto maior e em caixa de frase, diferente dos labels do formulário de despesas.
- **Correção:** o seletor de intervalo passou a aceitar o contrato visual de label já usado pelo seletor de data e a Home aplica `LUMUS_FORM_CLASS_NAMES.label`.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Sem captura visual no navegador.
- **Risco residual:** conferir o resultado no navegador.

## Ordem da Home e cabeçalho de últimas movimentações — 2026-12-19

- **Moderado — ritmo e alinhamento:** “Próximos compromissos” aparecia depois dos gráficos; “Últimas movimentações” somava uma margem superior própria ao espaçamento da Home, e a seta e o ícone de informação tinham alinhamentos verticais diferentes e pouco espaço entre eles.
- **Correção:** a seção de compromissos agora vem antes de “Gastos por dia” na Web e no Mobile. Os dois gráficos Web compartilham o espaçamento inferior; a timeline compacta usa somente o espaçamento do contêiner da Home, tanto recolhida quanto expandida. O extrato independente mantém suas margens. No cabeçalho Web, os ícones ficam centralizados e com maior espaçamento.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` executados. Sem captura visual ou inspeção em aparelho.
- **Risco residual:** conferir visualmente a nova ordem e o cabeçalho no navegador e no aparelho.

## Acordeão de últimas movimentações na Home — 2026-12-19

- **Moderado — estado inicial divergente:** “Últimas movimentações” abria expandido na Home, enquanto “Gastos por dia” e “Atividade no ano” começavam recolhidos.
- **Correção:** Web e Mobile iniciam a timeline recolhida somente quando o componente é usado na Home; o extrato independente continua expandido.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` executados. Sem captura visual ou inspeção em aparelho.
- **Risco residual:** confirmar visualmente a seta recolhida no navegador e no aparelho.

## Ícones de navegação Web/Mobile — 2026-12-18

- **Moderado — glifos divergentes:** os mesmos itens de navegação usavam Lucide na Web e Ionicons no Mobile, com desenhos diferentes; a Web também importava uma versão diferente do pacote Lucide em algumas telas.
- **Correção:** a navegação nativa agora usa os mesmos componentes Lucide da Web. As telas Web que importavam `lucide-react` passaram a usar `lucide-react-native`, já compartilhado pelas telas nativas. A navegação mantém tamanhos e disposição adaptados às plataformas.
- **Validação:** `npm run lint:styles`, `npm run typecheck`, exportações Expo Web/Android e `git diff --check` aprovados. Sem inspeção física em aparelho.
- **Risco residual:** não houve comparação visual em aparelho Android/iOS.

## Seletor de período da Home Web — 2026-12-18

- **Moderado — apresentação divergente:** o picker Mantine ocupava a tela inteira e quebrava a grade em uma única coluna, além de não abrir no modal usado pelo restante do Lumus.
- **Correção:** substituído pelo `DateRangePickerField`, construído sobre a composição visual do `DatePickerField` Web: largura de 360 px, cabeçalho, navegação mensal, grade de sete colunas, círculos, cores e rodapé compartilhados. A diferença funcional é a seleção de início e fim; a primeira data fica em rascunho até o intervalo completar, e Cancelar descarta a escolha parcial. Os limites do mês atual permanecem.
- **Validação:** `npm run typecheck` e `git diff --check` aprovados. `npm run lint:styles` aponta uma alteração pré-existente em `components/mobile/shared/date-picker.native.tsx` (5 estilos inline contra 4 registrados); o calendário Web segue dentro do limite. Captura no navegador não feita.
- **Risco residual:** conferir o posicionamento do popup em navegador em largura compacta e ampla.

## Compromissos da Home e cores obrigatórias — 2026-12-18

Na Home Web, pagamentos e recebimentos confirmados do ciclo atual aparecem junto ao próximo compromisso pendente de cada modelo. Filtros de período e situação ocupam uma linha com crescimento horizontal em telas amplas e podem quebrar linha em telas compactas; a data fica restrita ao mês atual. As confirmações são derivadas dos modelos já consultados, sem leitura Firebase adicional e sem ação de gravação. Nas listas e calendários Web/Mobile, pendências mantêm laranja para despesas e azul para ganhos; confirmações usam rosa-avermelhado e verde-limão, respectivamente. A Home colore as linhas pela situação e o extrato colore movimentos obrigatórios efetivados pelo tipo, mantendo as cores normais das movimentações comuns. `npm run lint:styles` e `npm run typecheck` aprovados. Captura Web e validação em aparelho não foram feitas nesta alteração.

## Filtros e ações de compromissos no Mobile — 2026-12-18

A Home Mobile agora usa os mesmos filtros de período e situação da Web. O período começa no mês atual, os seletores nativos não permitem datas fora do mês e as três situações aparecem selecionadas inicialmente. Pagar/Receber é exibido apenas para ciclos pendentes com permissão e abre o formulário de despesa ou ganho com os dados do modelo preenchidos; a gravação continua dependendo da confirmação no formulário. Os filtros e a abertura do formulário não consultam novamente os modelos obrigatórios. `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Não houve captura Web ou validação em aparelho.

## Ação compacta de compromissos na Web — 2026-12-18

Os botões Pagar/Receber deixavam uma ação visível em cada linha e aumentavam a altura dos cards. A Home Web agora reutiliza o `MovementDetailCard` compartilhado com BankMovements, incluindo o mesmo fundo Grainient, animação e dimensões fluidas do acordeão. Todas as linhas expandem, inclusive pagamentos e recebimentos efetivados; apenas ciclos pendentes autorizados mostram Pagar/Receber dentro do card. A gravação continua no formulário existente. `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Sem captura no navegador.

## Detalhes de compromissos na Home Mobile — 2026-12-18

- **Moderado — interação divergente:** a Web mostrava informações completas em cards expansíveis, enquanto o Mobile mantinha linhas simples e deixava Pagar/Receber exposto em cada item.
- **Correção:** os itens Mobile agora expandem no mesmo padrão de acordeão, usando o gradiente nativo já usado em BankMovements. Pagos e recebidos mostram os mesmos detalhes; Pagar/Receber fica dentro do card e só aparece em pendências autorizadas. O formulário preexistente mantém a confirmação, sem consulta adicional ao Firebase.
- **Validação:** `npm run lint:styles`, `npm run typecheck`, `npx expo export --platform android` e `git diff --check` aprovados. Sem captura visual ou inspeção em aparelho.
- **Risco residual:** captura e inspeção em aparelho não realizadas nesta etapa.

## Rótulo de atraso nos compromissos — 2026-12-18

- **Moderado — badge congestionado:** o badge de data também carregava o texto “Atrasado”, deixando o cabeçalho menos contínuo.
- **Correção:** Web e Mobile agora mantêm somente a data no badge e exibem “Atrasado · Ciclo mensal” no subtítulo, junto da apresentação de pagamentos e recebimentos. O campo Situação dentro do detalhe continua mostrando “Atrasado”. No Mobile, título e valor seguem 15 px, subtítulo 12 px e data 11 px, como em BankMovements.
- **Validação:** `npm run lint:styles`, `npm run typecheck` e `git diff --check` aprovados. Sem captura visual ou inspeção em aparelho.
- **Risco residual:** inspeção visual em navegador e aparelho não realizada nesta etapa.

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


## Carteira de investimentos · 2026-12-20

A carteira e o cadastro voltam a usar o menu, cabeçalho, cards, timeline, seletor de período, Gluestack no Mobile e campos de formulário já usados no Web. Os modais apresentam entrada em centavos, validação de saldo, carregamento, confirmação e erro. O cadastro distingue novo aporte e posição existente; no resgate, o valor líquido e os descontos determinam separadamente o crédito bancário e a baixa da posição. O carregamento segue os skeletons existentes, a consulta vazia oferece o cadastro quando permitido e dados legados sinalizam histórico parcial. O gráfico se adapta ao tamanho da tela e os valores mantêm a preferência de privacidade. Ver [[Investimentos]] e [[Monitoramento de Investimentos]].
