---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Sistema de Temas

`ThemeContext` persiste somente a escolha de tema no AsyncStorage. `ValueVisibilityContext` persiste somente a máscara visual. Esses estados continuam independentes de usuário e serviços remotos.

`design-system/tokens.ts`, `web-dashboard.ts`, `web-forms.ts`, `mantine.ts` e `native-styles.ts` mantêm a identidade visual. `global.css`, Tailwind, fontes, imagens, ícones e animações foram preservados. Não alterar cores/layout para compensar a ausência de dados. As novas mensagens usam tokens existentes e passam pelo lint de estilos.

`inputInteraction` define a animação Web de hover dos campos, com a mesma borda e anel do filtro de categorias; os contratos de foco e erro continuam nas primitivas e nos campos Mantine.

Nas ações primárias preenchidas, `primaryButton` e `primaryButtonText` mantêm label e ícones brancos nas duas plataformas. Botões neutros, `outline` e `link` mantêm as cores de foreground previstas para seus fundos.

Botões preenchidos, botões de ícone e cabeçalhos interativos da Home não exibem borda padrão em light ou dark mode. A Web suprime o outline padrão do navegador e mantém o anel `lumus-focus` somente no foco de teclado. A variante `outline` mantém seu contorno intencional.
