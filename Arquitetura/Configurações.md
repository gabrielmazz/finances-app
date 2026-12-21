---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Configurações

Tema, máscara de valores, visibilidade e preferências de navegação continuam locais. Tabelas, formulários e accordions permanecem. O controle de confiança para cache financeiro não ativa persistência; cadastros e dados remotos ficam indisponíveis.

## Arquivos de apresentação

ConfigurationsScreen / ScreenSettingsScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

Na revisão de 29/11, bancos e categorias usam a largura disponível do acordeão, sem forçar rolagem horizontal na tabela de categorias. A coluna de ações permanece compacta, com os alvos de toque preservados. A busca por nome atualiza 300 ms após a última digitação, sem botão de pesquisa; a situação usa tabs para Ativas, Arquivadas e Todas. Labels de filtros e cabeçalhos das tabelas seguem o padrão de formulário de despesas, exibindo Nome do banco/Nome da categoria e Ações. Desde 14/12, o acordeão agrega internamente os cursores e apresenta todas as categorias encontradas, sem paginação. A busca por nome é local e sem distinção de acentos; destino/tipo e situação continuam filtrando a consulta. O arquivamento mantém a categoria consultável na situação Arquivadas e no histórico financeiro. A tela de configurações das telas mantém a camada decorativa dentro do hero, com a navegação lateral acima da área de conteúdo.

O filtro de tipo das categorias usa o dropdown Web do design system. No Mobile, o campo mantém o `Select` Gluestack com Actionsheet.

O contêiner principal da tela Web usa o mesmo espaçamento superior interno dos formulários Web de despesas e ganhos.

Os títulos dos grupos “Relações dentro do Aplicativo” e “Configurações avançadas” mantêm 16 px até o primeiro item do acordeão nas telas Web e Mobile.

“Ajuste de saldo” aparece em “Relações dentro do Aplicativo” quando o ambiente permite gravações financeiras, somente em contexto pessoal. O seletor só mostra contas ativas com saldo confirmado e autorização vigente. A conta principal precisa habilitar a permissão para uso próprio; contas vinculadas aparecem para quem recebeu a concessão do titular. Sem concessões, a tela orienta a abrir Permissões no Perfil. Ver [[Ajuste de Saldo]] e [[Visibilidade de Rotas]].
