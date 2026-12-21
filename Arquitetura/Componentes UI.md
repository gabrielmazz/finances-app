---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Componentes UI

Primitivas Gluestack e componentes visuais Web/mobile foram preservados, incluindo formulários, gráficos Expo DOM, tabelas, diálogos, calendário, editor e navegação.

A combinação permanece NativeWind 4.2.1, Tailwind 3.4.18 e Gluestack 3.0.12. Não houve migração visual nem introdução de Expo UI; os controles nativos existentes continuam usando as primitivas do projeto.

Classes e tokens pertencem a `design-system/`; exceções de APIs externas ficam em `style-exceptions.json`. Manter foco, labels, alvos de toque, estados de erro e responsividade. Avisos exclusivos de recuperação/ativação do backend removido foram eliminados. Componentes de formulário dependentes de dados mostram indisponibilidade. Ver [[Auditoria de Design]].

O contrato `inputInteraction` compartilha no Web o hover de borda e anel amarelo com transição curta entre Inputs, Textareas, Selects, datas, valores e campos Mantine. Campos de data retransmitem o hover do `Pressable` que recebe o ponteiro ao contorno visual; os dias selecionáveis do calendário também usam esse contrato. Seletores de banco e categoria aplicam o contrato no próprio gatilho. O foco conserva o destaque até perder o foco; o hover é exclusivo de ponteiro Web. As primitivas nativas preservam o comportamento de toque e foco existente.

Os dropdowns Web usam `components/web/shared/web-select-field.tsx`, com gatilho, opções, estados e foco definidos em `design-system/web-forms.ts`. Isso inclui filtros de categoria, tipo da conta e seletores de investimento. O Mobile mantém o `Select` Gluestack com Actionsheet.

Ações primárias preenchidas usam rótulos e ícones brancos no Web e no Mobile por meio da primitiva Button e dos contratos `primaryButton`/`primaryButtonText`; não desenham borda. A primitiva zera a borda padrão e suprime o outline padrão do navegador. O foco de teclado Web mantém o anel `lumus-focus`; controles nativos não recebem esse anel CSS. Variantes `outline`, `link` e secundárias preservam foreground adequado ao próprio fundo e a borda prevista pela variante.

`Heading` mantém `adjustsFontSizeToFit` no adapter nativo e consome essa prop no adapter Web, sem encaminhá-la a elementos HTML.

No Web, `Heading` consome `numberOfLines={1}` e aplica a variante de truncagem existente, mantendo o conteúdo em uma linha sem passar essa prop ao elemento de título.

O adapter `Text` Web usa React Native Web para mapear props compartilhadas como `numberOfLines`, `accessibilityRole` e `accessibilityLiveRegion` a estilos e atributos HTML válidos.

Na homologação Android SDK57 foi observado que o core Gluestack aplica `aria-label="Input Field"` mesmo quando o consumidor fornece `accessibilityLabel`. `InputField` agora encaminha `aria-label` explícito, com fallback para `accessibilityLabel`; preserva rótulos específicos e prioridade explícita, sem alterar classes, estilos ou layout. A exceção de edição da primitiva é motivada por esse defeito reproduzido no aparelho. Tipos/estilos/testes e rótulos dos campos reais foram verificados; ver [[Homologação e Recuperação da Etapa 03]].
