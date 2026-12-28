---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Navegação

As rotas físicas Web/mobile ativas têm correspondência em `APP_ROUTE_PATHS` em `utils/navigation.ts`; o teste de navegação confere os arquivos de cada plataforma. A entrada `/` recupera a sessão e abre Home ou login. Workspace requer usuário do Auth; links diretos sem sessão voltam ao login. Ao abrir o login com sessão autenticada, o aplicativo abre a Home automaticamente. Antes da autenticação ficam disponíveis os formulários de acesso e recuperação. “Sair” aguarda o logout real antes de navegar; falha fica explícita. Autorização de documentos é responsabilidade das Rules, não dos guards. Ver [[Fundação Firebase Spark]].

`components/app/app-root.tsx` monta fontes, tema, primitivas, alertas e o Stack. Não inicializa serviços. `utils/appRouteGuards.ts` limita o grupo à plataforma ativa e respeita a visibilidade local; esses guards são de interface e não implementam autorização.

Em Android e iOS, o contexto de rotas do Metro inclui `app/mobile` e as entradas compartilhadas da raiz. Isso mantém os links nativos e evita empacotar telas Web. O carregamento de fontes, tema, preferências e sessão ocorre em paralelo. Depois de 15 segundos sem progresso, a tela inicial oferece nova tentativa. O limite muda a mensagem visual e permite reiniciar a inicialização com segurança. O navegador apresenta uma tela de recuperação quando uma rota lança um erro.

O Stack fica montado durante a transição do login para a Home. As telas privadas redefinem seu estado local quando mudam a sessão ou o grupo. O provedor de contas revalida os dados pelo escopo autorizado.

Permanecem a barra nativa, a rail Web, histórico, retorno físico e transições. Preferências de visibilidade começam abertas e podem ocultar as rotas disponíveis neste aparelho; a configuração anterior continua preservada. A previsão financeira usa a mesma navegação e visibilidade das demais rotas liberadas. Ver [[Visibilidade de Rotas]] e [[Previsão de Fluxo de Caixa]].

Os itens de navegação Web e Mobile usam os mesmos glifos Lucide. Tamanho, disposição, superfície e cores de estado podem se adaptar aos controles de cada plataforma. “Registrar saque” usa `Wallet`, enquanto `BanknoteArrowDown` identifica “Gastos obrigatórios”.

O menu **Controle** abre a [[Central de Lançamentos Rápidos]] em `/web/quick-entries` ou `/mobile/quick-entries` na plataforma correspondente.
