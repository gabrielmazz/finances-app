---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Processo de Release

## Mapa atual de gates técnicos e permissões

`EXPO_PUBLIC_FIREBASE_MODE` seleciona o ambiente (emulador, homologação ou oficial); essa escolha não concede permissões ao usuário. `firebase/config.ts` reúne os gates técnicos de disponibilidade:

| Gate | O que controla | Estado atual |
| --- | --- | --- |
| `financialProjectAllowsWrites` | Liberação técnica direta para gravações no Emulator e no projeto de homologação. | `true` nos dois projetos; a Rules efetivamente servida ainda precisa aceitar a operação. |
| `usesCanonicalFinance` | Reconhecimento do razão oficial: projeto, recibo verificado, schema 2, manifesto e hashes das Rules precisam coincidir. | Ativo para o projeto oficial com o recibo atual. |
| `financialLedgerAllowsWrites` (`financialWritesEnabled` + `releaseView: canonical`) | Escritas gerais do razão oficial e confirmação de referência inicial de bancos depois da verificação canônica. | `financialWritesEnabled: true`; as Rules ainda decidem quais operações são aceitas. |
| `financialMovementExtensionsEnabled` (`paymentExtensionsEnabled`) | Campos e operações financeiras da extensão de pagamentos, incluindo modalidade/crédito e o registro distinto de valor previsto e efetivo em ciclos obrigatórios. | `false` no recibo oficial. Emulador e homologação são liberados pelo cliente, mas as Rules remotas também precisam aceitar o schema. |
| `investmentWritesEnabled` (`investmentExtensionsEnabled`) | Escritas de investimentos no projeto oficial, além da liberação geral do razão. | `true` no recibo oficial com Rules canônicas verificadas; o helper mantém escrita de investimentos indisponível em homologação. |
| `creditInvoiceReadsEnabled` | Leitura de faturas/valores em aberto quando o ambiente é local ou quando o razão oficial está verificado. | Derivado do ambiente e da verificação canônica; não é um toggle de escrita. |
| `useLegacyRecordLookup` | Busca por ID exato de banco/categoria legado para abrir o registro no formulário. | Disponível somente com `EXPO_PUBLIC_FIREBASE_MODE=emulator`, além das restrições de contexto da conta. |

As permissões de usuário controlam **quem** pode executar uma ação já suportada. Concessões de vínculo e permissões próprias não substituem publicação de Rules, versão do app, hash verificado ou flags do recibo. Para valores efetivos de ciclos, `expense-cycle-adjust` e `gain-cycle-adjust` são separados da autorização para confirmar o ciclo; tanto o titular quanto o responsável pelo vínculo podem concedê-los nos respectivos escopos. Hoje o recibo oficial não habilita `paymentExtensionsEnabled`, e as Rules oficiais ainda não aceitam essas novas concessões.

Há também fluxos que chamam `showFeatureUnavailable` porque a operação ainda é um stub no cliente. O inventário restante inclui exportação PDF, lembretes, edição e algumas exclusões no extrato, configuração de bancos/categorias, confiança de dispositivo, revisão/restauração de recorrências e restauração/desfazimento de avaliações de investimentos. Esses pontos não são gates do `production-readiness.json` nem permissões habilitáveis pelo usuário; precisam de implementação própria antes de entrarem no catálogo de permissões. A previsão financeira está ativa como consulta derivada; os limites estão em [[Previsão de Fluxo de Caixa]].

## MVP pessoal 1.0

Na homologação do MVP 1.0, `npm run homologation:web` iniciava a Web na porta 8088; `homologation:export/serve` serviam uma versão estática local na porta 4174 em modo somente leitura. Esse estado mudou: no checkout 1.8.1, `firebase/production-readiness.json` define `financialWritesEnabled: true`; a Web conectada ao projeto oficial pode gravar operações financeiras. `homologation:prepare` apenas inspeciona Rules/Spark e grava configuração local; não torna o app somente leitura nem publica recursos. O procedimento anterior a qualquer ativação está em `docs/mvp-ativacao-controlada.md`.

A configuração do splash aponta para `assets/lumusIcon.png`, ícone existente do aplicativo; a referência anterior a `assets/splash-icon.png` impedia gerar o projeto nativo por apontar para arquivo inexistente. A validação Android exige APK instalado e aparelho, além da exportação JavaScript.

Em 14/11/2026 foi gerado localmente `artifacts/mvp-1.0/Lumus-Financas-Teste-arm64.apk`, destinado apenas a teste pessoal, com o identificador separado `com.gabrielmazz.lumusfinances.homologacao` e assinatura por chave privada local específica de teste. A chave e sua configuração permanecem fora do repositório; preservá-las é necessário para atualizar essa instalação. O APK usa Android 7+ em ARM64 e contém a configuração oficial de leitura. Assinatura e alinhamento foram verificados; isso não constitui teste em aparelho nem autorização de operações reais.

Posteriormente, o titular confirmou em aparelho físico a instalação do MVP 1.0, login oficial, Home, bancos, categorias, extrato, paginação, sessão, logout e novo login. Essa homologação relatada não cobre o código do MVP 1.1 nem autoriza gravações financeiras.

A publicação restrita de Rules foi autorizada e executada em 09/11/2026, com hash verificado no projeto existente. Nenhum Hosting/app foi distribuído. Registro em `docs/security-publication-20261109.md` e `artifacts/security-publication-20261109/`. Procedimento completo, matriz, hashes, monitoramento, interrupção e reversão em [[Segurança e Preparação para Produção]]. `firebase.production.json` aponta para a fonte publicada da Etapa 03. `firebase.containment.json` aponta para contenção de emergência.

Verificações: `npm ci`, `npm run check`, `npm run test:integration`, export Web, navegador e bundles Android/iOS. Não distribuir builds locais/demo como produção. Perfis EAS preservam identidade; distribuição exige autorização e homologação separadas.

Com token curto autorizado, `npm run production:audit` inspeciona metadados/contagens e prepara manifesto; `npm run production:verify` compara a fonte realmente publicada ao candidato testado e só então libera configuração local do cliente existente. Nenhum desses comandos publica Rules ou modifica contas/dados remotos. O gate foi aberto localmente após verificar o hash publicado; uso produtivo ainda exige modo/opções explícitos.

A publicação suspendeu operações financeiras, cadastros Spark antigos, consultas ilimitadas e vínculos não verificados, conforme impacto explicitamente aceito. A Web publicada foi analisada e esses impactos estão comprovados; binários mobile instalados ainda são desconhecidos. A autorização cobre essa suspensão, não certifica compatibilidade universal ou distribuição do novo cliente. Nunca usar as antigas Rules abertas como reversão. Nenhuma migração ou escrita real pertence a esta etapa.

## Finalização da homologação

Acompanhamento contínuo das Rules e Web real autorizada foram executados; exportação Auth real e restauração do destino também foram validadas dentro dos limites do emulador. [[Homologação e Recuperação da Etapa 03]] registra os resultados. `homologation:prepare/export/serve/native` prepara execução local e não distribui o app; a execução oficial 1.8.1 pode gravar operações financeiras. SDK57 exige Expo Go compatível: uma instalação 58 não certifica execução 57. A cópia/chave co-localizada foi aceita pelo proprietário, sem redundância física. `backup:verify:local` faz apenas inspeção/recuperação isoladas, sem nuvem.

Homologação física assistida executada em Samsung SM_S926B/Expo Go57.0.9, com oito cenários, sem distribuição do aplicativo. O proprietário autorizou explicitamente substituir o Expo Go58 e seus dados locais; o estado do pacote Lumus permaneceu igual. Scripts e evidências em [[Homologação e Recuperação da Etapa 03]]. A automação de toque do menu foi limitada; a saída manual foi seguida de verificação automática de sessão encerrada após reinício/link privado.

## MVP 1.4 — APK de teste

O APK local `artifacts/mvp-1.4/Lumus-Financas-MVP-1.4-arm64.apk` foi compilado para ARM64, identificado como 1.4.0 (versionCode 2), alinhado e assinado com o mesmo certificado da versão de teste anterior. Usa o projeto oficial em modo somente leitura; não foi instalado nem homologado fisicamente nesta execução. As Rules candidatas e as listagens legadas ainda têm falhas e não foram publicadas; não representa liberação de uso financeiro real.

## MVP 1.5 — APK para o emulador

O APK 1.5.0 (versionCode 3) e a exportação Web local estão em `artifacts/mvp-1.5/`. O Android usa pacote separado, ARM64 e redirecionamento USB para o Firebase Emulator. A assinatura e o alinhamento foram verificados. O teste em aparelho e a publicação de novas Rules seguem pendentes. Consulte `docs/mvp15-ativacao.md` para resultados, comando Web e roteiro de instalação.

A revisão 1.5.1 (versionCode 4) usa o mesmo pacote e certificado de desenvolvimento. O APK ARM64 e a exportação Web em `artifacts/mvp-1.5.1/` incluem modelos e confirmações manuais por ciclo e a consulta explícita de registros legados por ID no emulador. A publicação segue condicionada à regressão de compatibilidade legada. O [relatório da ativação](../docs/mvp15-ativacao.md) registra os testes e a versão das Rules ativas.

## MVP 1.5.2 com o Firebase oficial

`npm run homologation:prepare` verifica o Firebase oficial e prepara a configuração local. `npm run homologation:export` exporta a Web oficial e `npm run homologation:serve` a serve em `http://127.0.0.1:4174/web`. O servidor escuta somente na máquina local. Para desenvolvimento integrado Web/Expo Go, use `npm run dev:local`, que inicia os emuladores, aplica o seed sintético e serve as duas plataformas no Expo.

Em uma cópia de compilação, `npm run homologation:prebuild:android` gera o projeto nativo e `npm run homologation:build:android` compila o binário ARM64. O comando Gradle exige o pacote `com.gabrielmazz.lumusfinances.homologacao` e carrega o modo `production` e a chave pública do SDK antes de compilar com Metro. A assinatura usada para entregar o APK deve ser a chave local já usada no APK oficial anterior. Compare o certificado, o pacote e a versão após assinar. O build de desenvolvimento usa o pacote `com.gabrielmazz.lumusfinances.emulador`. A configuração dos dois modos é incorporada ao código pelo Expo SDK 58. [Variáveis de ambiente no Expo](https://docs.expo.dev/guides/environment-variables/)

O APK oficial 1.5.2 permite login por e-mail e senha e consultas autorizadas. A homologação instalada depende de abrir a Home, conferir bancos, categorias e extrato, reiniciar o aplicativo e confirmar sessão, logout e novo login no aparelho. As ações financeiras permanecem disponíveis para teste no emulador. O [relatório da ativação](../docs/mvp15-ativacao.md) registra a validação das Rules e o estado do índice.

## MVP 1.6.0-rc.1

`npm run staging:prepare` confere SDK, Rules publicadas e Spark em `lumus-financas-hml`. `npm run staging:web` usa esse projeto isolado e `npm run staging:export` seguido de `npm run staging:serve` usa a Web exportada na porta 4175. `npm run staging:prebuild:android` e `npm run staging:build:android` geram o APK ARM64 de pacote `com.gabrielmazz.lumusfinances.hml`. As identidades e dados usados nesses fluxos são sintéticos. O modo oficial mantém a assinatura e o identificador do canal existente e continua em consulta até o corte. Consulte [[Migração Financeira Definitiva]] para a sequência e para os pré-requisitos de ativação.

O registro de release em `firebase/production-readiness.json` só habilita o cliente canônico após verificação das Rules publicadas e do manifesto aplicado. A distribuição oficial depende das provas da janela e da validação de referências por conta. O [manifesto de revisão de 20/11](../docs/mvp160-conciliacao.md#manifesto-para-autorização) registra as condições pendentes.

## MVP 1.6.0

A exportação Web oficial e o APK ARM64 conservam o modo de consulta até a autorização e a verificação do corte. A versão estável usa o pacote `com.gabrielmazz.lumusfinances.homologacao`, o certificado do APK 1.5.2 e o versionCode 8. O canário aprovado abre leituras canônicas mantendo as antigas. O recibo verificado distingue o canário e o cliente com escrita financeira. As duas fontes e os índices previstos estão no [manifesto de corte](../docs/mvp160-corte.md). Ver [[Migração Financeira Definitiva]].

## MVP 1.7.0

Os dois titulares passaram em sessões independentes do canário. A release oficial de 23/11/2026 passou a usar a Web 1.7 no Hosting e as Rules finais do manifesto. O recibo canônico verificado habilita o formulário original para confirmar a referência de cada conta. As gravações bancárias dependem da autorização e da ativação da conta usada.

O APK ARM64 usa Expo SDK 58.0.26 e versionCode 11, com o pacote e certificado da instalação oficial anterior. A geração do bundle precisa rodar de novo quando apenas o JSON do recibo muda. Confira o hash das Rules no bundle dentro do APK antes de distribuí-lo. O [relatório 1.7](../docs/mvp170-resultado.md) registra os binários, testes e confirmações que dependem dos titulares e do aparelho.

## MVP 1.7.1

As Rules canônicas foram publicadas em 23/11/2026, às 22h29 de São Paulo, e o hash ativo foi conferido. Em 24/11/2026, às 22h44, o Hosting publicou a Web 1.7.1. A verificação comparou o HTML e seis bundles com a exportação local e confirmou a versão no login em desktop e celular. O projeto continua no Spark com os dois índices canônicos em `READY`. [Web oficial](https://finances-app-e8685.web.app/web) · [Rules oficiais](../dist/mvp-1.7.1/official-rules.json) · [Verificação do Hosting](../dist/mvp-1.7.1/validation/hosting-verified.json)

O APK oficial ARM64 usa versionCode 12 e o pacote `com.gabrielmazz.lumusfinances.homologacao`. A verificação conferiu o certificado da versão anterior, os alinhamentos ZIP e ELF de 16 KiB e o hash das Rules ativas no bundle. A execução em Android instalado permanece pendente porque o ADB não encontrou aparelho conectado. [APK oficial](../dist/mvp-1.7.1/Lumus-Financas-1.7.1-oficial-arm64.apk) · [Assinatura e SHA-256](../dist/mvp-1.7.1/validation/apk-signature.json) · [Conteúdo do APK](../dist/mvp-1.7.1/validation/apk-content.json)

Passaram 183 testes unitários, 218 testes de integração e os fluxos Playwright nos emuladores com as Rules locais e canônicas. A suíte temporal passou em UTC e em São Paulo. [Resultado dos testes](../dist/mvp-1.7.1/validation/summary.json)

## Candidata de 25/11

As extensões de pagamentos foram verificadas no Firebase Emulator com as Rules de desenvolvimento e com o arquivo canônico. O projeto Spark isolado de homologação ainda serve outro ruleset e a preparação rejeita a divergência. A publicação da candidata e a atualização do recibo de produção com paymentExtensionsEnabled exigem autorização. O recibo oficial atual continua verificável e o faturamento oficial permanece desativado.

## Candidata de vínculos de 27/11

A lista de vínculos usa o índice automático de array de `financialUserLinks.participants`, sem índice composto adicional. A verificação de release mantém os dois índices compostos canônicos. [Índices Firestore](https://firebase.google.com/docs/firestore/query-data/indexing)

Antes da primeira publicação, confira novamente que os caminhos novos de consentimento, recibos, cotas e busca exata continuam vazios sob as Rules publicadas. A projeção de investimentos exige captura cifrada, ensaio no emulador e manifesto aprovado. O recibo oficial de produção acompanha o hash das Rules ativas. Ver [[Migração Financeira Definitiva]] e [[Gerenciamento de Usuários]].


O fluxo Web com três identidades sintéticas é reproduzido com a exportação local e o Firebase Emulator.

```bash
npm run web:export:local
node node_modules/firebase-tools/lib/bin/firebase.js emulators:exec --project demo-lumus-foundation --config firebase.local.json --only auth,firestore 'node --require ./script/integration-network.cjs tests/browser/relationships.cjs'
```

Na candidata local, passaram 184 testes unitários e 225 de integração. O Playwright confirmou o fluxo com três sessões em 1440 px e 390 px, total de receitas antes e depois da revogação e remoção da conta revogada em outra sessão. As exportações Web, Android e iOS terminaram. A execução instalada permanece pendente. O ADB estava sem aparelho e a máquina não tinha acesso ao KVM.


## Publicação das Rules de vínculos em 29/11

Às 07h37 de São Paulo, o Firebase oficial passou a aplicar as Rules de vínculos. A publicação partiu da fonte ativa e acrescentou apenas as regras do vínculo e das consultas associadas. As extensões de escrita de pagamentos continuam na candidata separada.

O emulador aprovou quatro testes, incluindo consentimento, isolamento e revogação com o arquivo exato publicado. A compilação de validação no Firebase passou. O hash verificado foi `a087ccdcb882e7b1fa1b14e402fff8d16a87f4a1ea39c3773c09333de43a6ff3`. O ruleset anterior é `edb76a7b-bdf9-4ecc-accf-eeeaeb1fdaff`. O projeto continua no Spark. A distribuição do cliente Web/Mobile com o fluxo de vínculos segue como etapa própria. [Rules verificadas](../security/financial-links-published.rules) · [Recibo](../firebase/production-readiness.json)


Às 07h51 de São Paulo, a revisão de vínculos passou a validar a janela de convites pelo horário do servidor e habilitou a exibição voluntária do nome para busca pelo UID exato. O hash ativo é `3bb135ab1588dc4baf4a0e4812b062ca906d3cdcc65d0432ce1dbba9948c1eb7`. O ruleset anterior à revisão é `9e01c2a1-9c8c-4a49-b3df-ad16d67cdbe6`. A publicação abrangeu as Rules. A Web de homologação usa o cliente atualizado, validado no Playwright em 1440 px e 390 px. Naquele momento, a distribuição do cliente com vínculos ainda era etapa própria; foi concluída no release 1.8.0 abaixo. [Rules verificadas](../security/financial-links-published.rules)

## Release 1.8.0 — 01/12/2026

Às 21h03 de São Paulo, a Web 1.8.0 foi publicada no site oficial `finances-app-e8685`. O Hosting version `a86d6564ba154474` serviu o mesmo HTML e bundle principal da exportação local, e a rota `/web/profile` resolveu para a SPA. O deploy foi limitado a Hosting; nenhuma Rule, índice, conta ou documento Firestore foi alterado. [Web oficial](https://finances-app-e8685.web.app/web) · [Verificação do Hosting](../dist/mvp-1.8.0/validation/hosting-verified.json)

O APK ARM64 foi compilado com Expo SDK 58.0.26, pacote `com.gabrielmazz.lumusfinances.homologacao`, versão 1.8.0 e `versionCode` 13. A assinatura v2 confere com a versão 1.7.1; o ZIP e as 26 bibliotecas nativas passaram a verificação de alinhamento de 16 KiB. O bundle contém o projeto oficial e o hash das Rules ativas (`3bb135ab1588dc4baf4a0e4812b062ca906d3cdcc65d0432ce1dbba9948c1eb7`). SHA-256 do APK: `38c6197ba5506ec5b1147bd04be3771caf7a40a3eeb33c5f5f00145b4be882d4`. A instalação em aparelho não foi feita porque nenhum dispositivo ADB estava conectado. [APK oficial](../dist/mvp-1.8.0/Lumus-Financas-1.8.0-oficial-arm64.apk) · [Assinatura](../dist/mvp-1.8.0/validation/apk-signature.json) · [Conteúdo](../dist/mvp-1.8.0/validation/apk-content.json)

A exportação Web e o build nativo terminaram com sucesso. A suíte unitária/integrada não foi executada nesta publicação.

## Candidata Android 1.8.1 — 02/12/2026

O APK release ARM64 usa o pacote `com.gabrielmazz.lumusfinances.homologacao` e o `versionCode` 14. A atualização sobre a 1.8.0 e a instalação limpa abriram no AVD Android 15 com o binário final. O Logcat da 1.8.0 identificou uma falha do SoLoader 0.12.1 na seleção da pasta nativa. O prebuild agora declara SoLoader 0.13.0 em `plugins/with-android-startup.cjs`. O patch do gerador do React Native 0.88.1 acompanha a nova assinatura do método Java. O plugin também remove scripts DOM obsoletos quando o Gradle regenera o bundle. Revise o override e o patch ao atualizar o React Native. [Relatório de homologação e SHA-256](../docs/homologacao-mobile-1.8.1.md)

O APK preserva o certificado de debug da 1.8.0 para ensaiar a atualização. O mesmo material vem no template Expo e é público. A distribuição oficial depende de um certificado privado sob controle do proprietário e de uma decisão sobre a atualização das instalações antigas. O Hosting oficial permanece na 1.8.0.

O ensaio de gravação usa o APK release separado `.emulador`. Em uma cópia de build, configure `EXPO_NO_DOTENV=1`, `EXPO_PUBLIC_FIREBASE_MODE=emulator` e `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=10.0.2.2`, execute o prebuild Android e rode `./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --no-daemon --max-workers=2`. O script oficial de Gradle exige `.homologacao`. Confira o identificador gerado antes de instalar. O plugin libera HTTP só na variante do emulador. Ver [[Autenticação]] e [[Navegação]].

## Release Android 1.8.2 — 15/12/2026

Por confirmação do proprietário, o APK enviado ao Firebase App Distribution usa o pacote Android cadastrado `com.gabrielmazz.lumusfinances` e o app `1:909478123750:android:abdf321566d172470a4327`. A versão é 1.8.2, `versionCode` 15, ARM64, Firebase oficial e canal OTA `production`. O arquivo `../dist/mvp-1.8.2/Lumus-Financas-1.8.2-arm64.apk` tem 48.077.012 bytes e SHA-256 `3e7b955b193add707722b5dece565d8655eb9845afdcaecb0cdad59dbede427c`.

O release `4l462dm6el5p0` foi enviado ao [Firebase App Distribution](https://console.firebase.google.com/project/finances-app-e8685/appdistribution/app/android:com.gabrielmazz.lumusfinances/releases/4l462dm6el5p0?utm_source=firebase-tools), sem grupos ou testadores convidados. A assinatura v2 e o alinhamento ZIP de 16 KiB passaram; as 26 bibliotecas ARM64 também têm segmentos ELF alinhados a 16 KiB. O APK usa a chave pública Android Debug padrão, adequada a esta prévia no App Distribution; a publicação em loja continua dependendo de um certificado privado sob controle do proprietário. O ADB não encontrou aparelho conectado, então não foi feita instalação física.

O bundle recebeu o projeto oficial e o hash das Rules publicado/verificado (`3bb135ab1588dc4baf4a0e4812b062ca906d3cdcc65d0432ce1dbba9948c1eb7`). As candidatas locais de Rules das alterações recentes não foram publicadas. Não houve alteração de Rules, Hosting, Remote Config, EAS Update ou dados financeiros. `npm run lint:styles` passou; a compilação `:app:assembleRelease` terminou com sucesso. A verificação unitária/integrada não foi executada nesta release.

O build foi local; a sessão do EAS CLI não estava autenticada e o contador remoto configurado por `appVersionSource: remote` não foi sincronizado. O `versionCode` local 16 foi definido depois, na preparação dos metadados 2.0.0 abaixo.

## Metadados locais do app 2.0.0 — 21/12/2026

`npm run version:set -- 2.0.0` alinhou `app.json`, `package.json`, `package-lock.json` e as versões exibidas nas telas de login. Os metadados Android locais usam `versionName` 2.0.0 e `versionCode` 16; `expo_runtime_version` também está em 2.0.0. Esta alteração prepara os metadados, sem gerar ou distribuir build, publicar update ou sincronizar o contador remoto do EAS. Antes do próximo build EAS de produção com `autoIncrement`, conferir/ajustar o contador remoto para que o `versionCode` seja maior que 16.

## Release Android 2.0.0 — 21/12/2026

As Rules `security/financial-links-published.rules` foram atualizadas e publicadas somente como Firestore Rules no projeto `finances-app-e8685`. O hash local e remoto conferido é `a1e7c95893a02ca0c56180a2e6078298089865b6a9e10bada63345a5346e46c9`. O suporte aceita ajuste de saldo em conta pessoal do titular, confere os saldos anterior/alvo e o valor delta, exige justificativa quando o alvo é negativo e restringe cancelamento/reversão ao titular. O teste dedicado cobriu ajuste positivo, reversão, alvo negativo, inconsistências forjadas e leitura por outro usuário. Pagamentos e extensões de investimento continuam desativados. Nenhum índice, dado financeiro, Hosting, Remote Config ou EAS Update foi alterado.

O APK ARM64 foi compilado para `com.gabrielmazz.lumusfinances`, versão 2.0.0, `versionCode` 16, Firebase `finances-app-e8685` e canal OTA `production`. O arquivo [Lumus-Financas-2.0.0-arm64.apk](../dist/mvp-2.0.0/Lumus-Financas-2.0.0-arm64.apk) tem 51.198.876 bytes e SHA-256 `0f1957e18dcc212801a33789cf7d56618b961eb3653b4c6724641ec77937a61e`. O bundle contém o projeto oficial e o hash das Rules publicado. A assinatura v2 confere com o certificado Android Debug público conhecido (SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`); o ZIP passou no alinhamento de 16 KiB e as 26 bibliotecas ARM64 têm 79 segmentos ELF com alinhamento mínimo de 16 KiB. O relatório está em [apk-content.json](../dist/mvp-2.0.0/validation/apk-content.json).

O release `6621rftlmu04o` foi enviado ao [Firebase App Distribution](https://console.firebase.google.com/project/finances-app-e8685/appdistribution/app/android:com.gabrielmazz.lumusfinances/releases/6621rftlmu04o?utm_source=firebase-tools), sem grupos ou testadores adicionados. `npm run test -- --runInBand` passou (40 suítes, 194 testes) e `npm run test:integration` passou (230 testes), incluindo o teste dedicado das Rules; `npm run lint:styles` passou. As operações válidas cobertas não excederam o limite de 1.000 expressões; algumas tentativas forjadas foram recusadas ao atingir esse limite, então preservar espaço de avaliação antes de ampliar as Rules. `tsc --noEmit` não concluiu: o TypeScript 6.0.3 lançou `RangeError: Maximum call stack size exceeded`; ampliar a pilha levou a esgotamento de memória. Não foi possível fazer instalação física porque não havia dispositivo ADB conectado. O contador remoto de `versionCode` do EAS não foi sincronizado; conferir antes de um build EAS de produção com incremento automático.

## Release Web 2.0.0 — 21/12/2026

A exportação Expo Web 2.0.0 foi publicada no Hosting oficial do projeto `finances-app-e8685`, em [finances-app-e8685.web.app/web](https://finances-app-e8685.web.app/web). `firebase.web.production.json` publica somente `dist/mvp-2.0.0/web`, mantendo o rewrite SPA para `index.html`; o APK e os demais artefatos de `dist` não entram no deploy. O bundle contém o projeto Firebase oficial, o hash das Rules `a1e7c95893a02ca0c56180a2e6078298089865b6a9e10bada63345a5346e46c9` e a tela de ajuste de saldo.

`npm run web:verify-icon-fonts` confirmou 19 fontes TTF. O Hosting publicou 135 arquivos; `/` e `/web` responderam HTTP 200 com o mesmo HTML local, e os 135 arquivos remotos foram comparados byte a byte com a exportação. Um smoke test Chromium abriu a tela de login, navegou para `/web` e não registrou erro de página. O relatório está em [hosting-verified.json](../dist/mvp-2.0.0/validation/hosting-verified.json). Esta publicação alterou somente Hosting; não houve atualização OTA nem alteração de Rules, índices ou dados financeiros.

## Release Android e Web 2.0.2 — 21/12/2026

`npm run version:set -- 2.0.2` alinhou `app.json`, `package.json`, `package-lock.json` e as versões das telas de login. O Android usa `versionCode` 18; o runtime acompanha `expo.version` por `app.config.ts`.

O APK de release para `arm64-v8a` foi gerado com `:app:assembleRelease` e salvo em [Lumus-Financas-2.0.2-arm64.apk](../dist/mvp-2.0.2/Lumus-Financas-2.0.2-arm64.apk). O pacote é `com.gabrielmazz.lumusfinances`, `versionName` 2.0.2, `versionCode` 18, tamanho 51.210.680 bytes e SHA-256 `e7131fc1c7952f1aecc6eb21a927c9fbea39782c570226bf626e90b1774a705f`. `zipalign -c -P 16 -v 4` e `apksigner verify` passaram. O APK usa o certificado Android Debug já registrado para as versões locais, SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.

A exportação de produção em `dist/mvp-2.0.2/web` foi publicada no Hosting oficial do projeto `finances-app-e8685`, em [finances-app-e8685.web.app/web](https://finances-app-e8685.web.app/web). O deploy usou `firebase.web.production.json` e publicou 135 arquivos. `/` e `/web` responderam HTTP 200 e entregam o `index.html` local; todos os 135 arquivos remotos correspondem byte a byte à exportação. `npm run web:verify-icon-fonts` confirmou 19 fontes, e `npm run lint:styles` passou. O registro de validação está em [release-verified.json](../dist/mvp-2.0.2/validation/release-verified.json).

Esta etapa publicou somente Hosting e gerou o APK local: não houve upload do APK em App Distribution, update OTA, alteração de Rules ou sincronização do contador remoto do EAS. Antes do próximo build EAS de produção com `autoIncrement`, conferir/ajustar o contador remoto para que o `versionCode` seja maior que 18.

## Release Web 1.8.2 — 15/12/2026

A exportação Web 1.8.2 foi publicada no Hosting oficial do projeto `finances-app-e8685`, em [finances-app-e8685.web.app/web](https://finances-app-e8685.web.app/web). O deploy usou `firebase.web.production.json` e publicou somente Hosting. As rotas `/` e `/web` respondem HTTP 200 e entregam o mesmo HTML da exportação local (SHA-256 `64cf7b8bdbc82c668c72ea76e8adb4df0c0ef5fcd3213af526ab4390c430455d`). Os 10 arquivos JS/CSS referenciados conferem com o build local e as 19 fontes TTF verificadas respondem HTTP 200. [Verificação do Hosting](../dist/mvp-1.8.2/validation/hosting-verified.json)

`npm run web:verify-icon-fonts` passou antes do deploy. A verificação remota foi por HTTP; não houve smoke test interativo em navegador. Nenhuma Rule, índice, conta, documento Firestore, Remote Config ou dado financeiro foi alterado. As Rules ativas permanecem no hash `3bb135ab1588dc4baf4a0e4812b062ca906d3cdcc65d0432ce1dbba9948c1eb7`; operações que dependem das candidatas locais, incluindo lançamentos em dinheiro e extensões de pagamentos, não foram habilitadas por esta publicação.

## Fontes dos ícones no Hosting Web — 14/12/2026; corrigido em 15/12

A consulta somente leitura ao Hosting oficial encontrou cinco fontes de ícones retornando HTTP 404. Os bundles publicados as referenciam em `/assets/node_modules/@expo/vector-icons/...`; a exportação local contém esses TTFs. O `useFonts` da inicialização apenas registra a falha e continua a renderizar as telas, por isso os ícones aparecem como quadrados. O caminho de assets coincide com o padrão `**/node_modules/**` ignorado pelo Firebase Hosting ([configuração oficial](https://firebase.google.com/docs/hosting/full-config)).

Na Web 1.8.2, `firebase.web.production.json` publicava a saída Expo `dist`, ignorando apenas arquivos ocultos para preservar os assets sob `assets/node_modules`. Desde a Web 2.0.0, `npm run web:export` grava em `dist/mvp-2.0.0/web`, o mesmo diretório `public` do Hosting; a pasta dedicada não inclui APKs nem relatórios. Execute a exportação com o Firebase oficial configurado e rode `npm run web:verify-icon-fonts`; após o deploy autorizado, confira as fontes e os assets no Hosting.

## Lançamentos em dinheiro — 14/12/2026

O hash lido no Firebase oficial coincide com `security/financial-links-published.rules`. Essa revisão permite lançamentos bancários e exige `accountId` textual. O recibo oficial habilita o razão, mas não inclui `paymentExtensionsEnabled`. O teste de integração com essa revisão aceita a despesa bancária e recusa a despesa em dinheiro. A candidata canônica aceita a despesa em dinheiro e seu cancelamento sem alterar o saldo bancário. O índice de `movements` por `status`, `accountId`, data descendente e ID ascendente está `READY` no projeto oficial.

Na revisão canônica exercitada no emulador, a suíte de vínculos atingiu o limite de 1.000 expressões das Rules durante uma gravação que inclui atualização bancária. A homologação dessa revisão segue pendente.

Para liberar, homologue a revisão exata das Rules em ambiente isolado, incluindo os fluxos de titulares e vínculos. Depois da publicação autorizada, confirme o hash no Firebase oficial, atualize os dois hashes do recibo para a revisão verificada e habilite `paymentExtensionsEnabled`. Gere os clientes Web e Android com esse recibo e homologue cadastro, extrato e cancelamento antes de distribuir. Mantenha o manifesto da migração existente.

## Atualizações Android por OTA — 14/12/2026

O projeto já inclui `expo-updates`. `app.config.ts` aponta o app ao EAS Update usando o ID EAS existente e define `runtimeVersion` pela versão do app. A checagem ocorre ao abrir; o pacote é baixado em segundo plano e entra em uso na próxima abertura do app. Alterações em JavaScript, TypeScript e assets podem ser publicadas sem Play Store. Mudanças em módulos/configuração nativa, permissões ou Expo SDK ainda exigem um novo APK.

Builds EAS usam os canais `preview`, `development` e `production` definidos em `eas.json`. Builds locais usam `preview` por padrão; para incorporar o canal de produção no próximo APK local, defina `EXPO_UPDATE_CHANNEL=production` também no comando de prebuild. Builds `.emulador` mantêm atualizações remotas desligadas. A publicação exige bundle e variáveis Firebase do mesmo ambiente da instalação-alvo; testar `preview` antes de publicar no canal `production`. O runtime por versão do app exige aumentar `expo.version` sempre que um novo binário nativo trouxer mudanças incompatíveis; `npm run version:set -- <versão>` mantém a versão Expo e o pacote sincronizados.

Clientes já instalados sem `updates.url`, runtime e canal incorporados não começam a receber OTA apenas pela publicação do servidor. É necessário instalar uma vez um APK preparado para atualizações, mantendo o mesmo `applicationId` e certificado da instalação. O candidato 1.8.1 ainda não resolve a distribuição: a assinatura de debug é pública e a chave privada de distribuição permanece pendente. Não foi feito build OTA, publicação no EAS, nem alteração de Rules ou dados.

Para publicar, a conta EAS deve estar autenticada e a configuração do ambiente Expo `production` precisa corresponder às variáveis usadas no bundle autorizado. O fluxo padrão é `npx eas-cli@latest update --channel preview --platform android --environment preview --message "..."`; após instalar e conferir um build no canal `preview`, publicar no canal `production` com `--environment production`. Na revisão deste procedimento em 14/12/2026, nenhuma atualização havia sido publicada. O EAS Free tem cotas mensais; a Expo não cobra excedentes no plano Free e bloqueia novos updates ao atingir o limite. Assinatura ponta a ponta de updates exige plano Production ou Enterprise; até lá, proteja a conta Expo e limite as credenciais de publicação.

## Revisões OTA no aplicativo

A versão do binário (`expo.version`, pacote e runtime EAS) é `2.0.3`; a revisão 2.0.3-rev5 é código compatível no mesmo runtime. A revisão fica em `public/lumus-release.json`, usada na tela de login, em Configurações e nos metadados do update EAS. Para outra correção compatível, execute `npm run version:set -- 2.0.3-rev6` antes de exportar Web e Android. O comando recusa revisões não crescentes ou de outro runtime. Um novo binário (por exemplo, `npm run version:set -- 2.0.4`) sincroniza os arquivos do pacote e reinicia a revisão em zero; mudanças nativas incompatíveis requerem novo build.

A central verifica atualizações no início, no retorno ao primeiro plano (intervalo mínimo de 15 minutos), periodicamente enquanto visível e manualmente. No Android/iOS, somente o SDK Expo Updates consulta e baixa pacotes do canal/runtime já instalado. Uma revisão baixada pode ser aplicada por escolha do usuário, após salvar alterações; nenhuma atualização reinicia a aplicação por conta própria durante o uso. A Web compara o manifesto estático da mesma origem e recarrega a página somente após a escolha do usuário. O Hosting entrega o manifesto e a navegação sem cache. Falhas de rede preservam a versão em execução. Nenhum dado, permissões Firebase ou configuração de billing é alterado.

O APK Android 2.0.3 instalado no canal `production` incorpora `expo-updates`, runtime 2.0.3 e política de consulta controlada pela central. A revisão OTA não altera configuração nativa e pode ser recebida pelos builds compatíveis desse runtime. A aplicação baixada aguarda a escolha da pessoa no fluxo de atualização.

## Revisão 2.0.2-rev4 — preparada para homologação

- "Lançamentos nas minhas contas" apresenta separadamente os quatro consentimentos de vínculo: registrar gastos e ganhos avulsos, confirmar pagamentos e recebimentos obrigatórios. São os identificadores de permissões já aceitos pelo contrato Firebase; nenhum consentimento existente é modificado automaticamente. Cadastro de compromissos, edição, ajustes e estornos permanecem separados.
- Um lançamento continua pertencendo ao contexto financeiro do titular da conta selecionada. Nos ciclos obrigatórios, compromisso, categoria e conta pertencem ao mesmo contexto; liquidar um compromisso próprio em conta de outro contexto exigiria uma operação multicontexto explícita, não uma flexibilização de Rules.
- A opção de lembrar o usuário guarda apenas o e-mail no dispositivo após autenticação bem-sucedida; desmarcar a opção remove o e-mail salvo. Nenhuma senha é persistida por esse recurso.
- O runtime EAS permanece 2.0.2. O número 4 em public/lumus-release.json identifica apenas a revisão de código.

## Revisão 2.0.2-rev5 — preparada para homologação

A central apresenta uma única janela modal nas telas de login e início, ou por ação explícita em Configurações. O download no Android apresenta a porcentagem fornecida pelo Expo Updates (0 a 100%); se já foi baixado pelo APK, apresenta 100%. Durante download/aplicação, os controles de fechar e repetir ficam indisponíveis. A Web mostra um indicador indeterminado durante a verificação e a recarga controlada pelo navegador, sem simular bytes transferidos. A atualização continua dependendo da escolha de aplicar e falhas preservam a versão em execução.

O login oferece também “Lembrar minha senha”, independente do e-mail. O aplicativo armazena apenas a preferência de preenchimento, não a senha: a credencial é gerenciada pelo sistema Android/iOS ou navegador e depende da confirmação/funcionamento do gerenciador local. Para excluir uma senha que o gerenciador já salvou, utilize o próprio gerenciador. Não há novo módulo nativo nem mudança do runtime 2.0.2.

## Revisão 2.0.2-rev6 — preparada para homologação

As preferências de e-mail e senha ficam lado a lado no login, sem texto auxiliar visível. O comportamento de autenticação e do gerenciador de credenciais permanece o mesmo da rev5. A seção “Atualizações do aplicativo” agora ocupa um accordion próprio, imediatamente depois de “Tema do aplicativo” em Configurações, com consulta da versão instalada, verificação manual e reabertura do modal quando há atualização.

## Release Web e Android 2.0.3-rev2 — 28/12/2026

`public/lumus-release.json` avançou de revisão 1 para 2 sem alterar o runtime EAS 2.0.3. O EAS Update foi publicado no canal `production`, ambiente Expo `production`, somente para Android. O grupo é `900870fc-eeb8-4329-bf18-6e7eb6807141`; a atualização Android é `01a2be58-94aa-72e5-942d-06374a56d500`. O build EAS Android existente usa o mesmo pacote, canal e runtime. Não há build iOS EAS para 2.0.3. A revisão baixada é aplicada pelo fluxo de atualização do app; não houve instalação em aparelho nesta execução porque não havia dispositivo ADB conectado. Ver [verificação do EAS Update](../dist/mvp-2.0.3/validation/eas-update-verified.json).

A Web foi exportada com as variáveis oficiais do ambiente EAS `production` para `dist/mvp-2.0.3/web`. `firebase.web.production.json` e `npm run web:export` apontam para essa mesma pasta. O Hosting oficial `finances-app-e8685` recebeu somente Hosting, com 132 arquivos. `/`, `/web` e `/web/profile` retornam o HTML local e os 132 arquivos foram comparados byte a byte. O manifesto remoto confirma `2.0.3-rev2`; `npm run web:verify-icon-fonts` confirmou 19 fontes. O smoke Chromium local passou no login e rota SPA em 1440 px e 390 px, sem erros de browser ou overflow horizontal. Ver [verificação do Hosting](../dist/mvp-2.0.3/validation/hosting-verified.json).

`npm run lint:styles` passou. Os testes focados de versão e servidor passaram: 3 suítes, 7 testes. Nenhuma Rule, índice, conta, documento Firestore ou dado financeiro foi alterado. A primeira tentativa de upload ao Hosting foi interrompida antes da publicação por erro transitório de upload; a segunda concluiu e a verificação remota integral passou.

## Release Web e Android 2.0.3-rev3 — 29/12/2026

A central de lançamentos rápidos no Android/iOS usa a geometria responsiva dos formulários mobile, considerando viewport e safe area, com painel sobreposto em 64 dp e conteúdo recuado em 24 dp. O banner permanece fixo enquanto o conteúdo rola. Os campos e ações são reorganizados em telas estreitas, sem mudar os fluxos de lançamento nem a persistência do rascunho. O layout estreito da Web também evita o encolhimento do cabeçalho de cada linha.

O runtime nativo permanece 2.0.3. As alterações não exigem novo APK nem alteração das Rules, índices ou dados do Firebase. A publicação foi autorizada pelo proprietário. O commit `cda4d81` foi publicado na branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alterar a main.

O EAS Update Android foi publicado no canal e ambiente `production`, grupo `4ec2b836-6e39-4478-92f1-1bb7f8db9510`, atualização `01a2c346-218e-723a-868b-a0bbf81c78c9`. A consulta ao canal e ao manifesto público confirmou a revisão 3, runtime 2.0.3 e pacote oficial. O Hosting recebeu apenas os 132 arquivos da exportação Web de produção; todos conferem byte a byte com o build local, incluindo as rotas `/`, `/web` e `/web/profile` (135 verificações HTTP). O manifesto Web confirma a revisão 3; as 19 fontes de ícones passaram na validação.

`npm run check` passou com 52 suítes e 196 testes, TypeScript e lint de estilos. Os testes de layout Web com emulador Firebase passaram em 320, 390 e 1440 px e o bundle Android/Hermes foi validado. A homologação física Android continua pendente. Nenhuma Rule, índice, documento financeiro ou configuração de faturamento foi alterada.

## Release Web e Android 2.0.3-rev4 — 29/12/2026

A lista de lançamentos registrados da Central mobile segue a timeline dos últimos movimentos e do extrato bancário. O gradiente nativo usa geometria explícita de 44 × 44 dp, raio de 16 dp nos ícones e raio de 20 dp no cartão expandido, com padding de 16 × 14 dp. O drawer mantém a área segura e reduz recuos redundantes; telas estreitas, fontes ampliadas ou valores longos reorganizam os detalhes. A Web preserva sua apresentação original. Duplicar, remover da lista e limpar registros não alteram os documentos financeiros já lançados. Valores e taxas do detalhe respeitam a opção de ocultar valores.

A revisão mantém o runtime 2.0.3. Publicação autorizada pelo proprietário; commit `6d5b0ad` na branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alterar a main.

O EAS Update Android no canal e ambiente `production` foi publicado no grupo `e691f2e5-0a4e-427c-9825-3158b4e9aacf`, atualização `01a2c35e-b3e9-7e22-88c7-9edaf1473210`. O manifesto público confirma runtime 2.0.3 e revisão 4. O Hosting recebeu 132 arquivos; 135/135 verificações HTTP conferiram byte a byte e o manifesto Web confirma revisão 4. As 19 fontes de ícones passaram na verificação.

`npm run check` passou com 53 suítes e 203 testes. Chromium com emulador Firebase validou os layouts em 320, 390 e 1440 px. O bundle Android/Hermes foi validado, com homologação física pendente. Nenhuma Rule, índice, documento financeiro ou configuração de faturamento foi alterada. Não é necessário novo APK para instalações 2.0.3 compatíveis com OTA.

## Release Web e Android 2.0.3-rev5 — 29/12/2026

No mobile, os lançamentos registrados utilizam o mesmo Actionsheet dos seletores de banco, categoria e compromisso, com altura de 72% e cantos superiores arredondados, indicador de arraste, lista rolável e ação de limpeza fora da área rolável. O padrão de altura dos seletores está centralizado em `LUMUS_SELECTOR_SNAP_POINTS`. O drawer lateral Web permanece inalterado. As ações Duplicar e Remover usam o tratamento visual nativo do extrato e dos últimos movimentos: ícone e texto alinhados em uma linha, espaçamento de 8 dp, retorno de toque e área mínima de 44 dp; restrições e efeitos permanecem os mesmos. A remoção da lista continua sem excluir a movimentação financeira.

O `ModalFooter` compartilhado não tem mais borda superior, nos temas claro e escuro, tanto na Web quanto no mobile, incluindo a confirmação de saída. O espaçamento e os botões são preservados. Não há mudanças em dados, permissões, Rules, dependências nativas ou runtime 2.0.3. A publicação foi autorizada pelo proprietário; commit `8d9af08` na branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alterar a main.

Validação local: `npm run check` passou com 53 suítes e 204 testes, incluindo escala de fonte, geometria dos botões, estado desabilitado e snap point. Exportações Web e Android/Hermes concluídas. Os testes Chromium em 320 (escuro), 390 e 1440 px passaram com dados sintéticos no emulador Firebase, incluindo abertura/cancelamento de saída e verificação de borda superior zero no rodapé. O processo Firebase CLI reportou erro somente ao encerrar os emuladores, após a suíte indicar código 0. A homologação em aparelho Android permanece pendente.

Publicação verificada: EAS Update no canal e ambiente `production`, somente Android, grupo `630bfbf9-8ba0-4685-a0d7-522fd8340863`, atualização `01a2c381-019b-7fdf-9f38-ee77e0b98f2f`. O manifesto público confirma runtime 2.0.3 e revisão 5. O Firebase Hosting recebeu somente a Web de produção; 132 arquivos e as três rotas SPA conferiram byte a byte (135/135 verificações HTTP), manifesto revisão 5 e 19 fontes de ícones verificadas. Não é necessário novo APK nas instalações 2.0.3 compatíveis com OTA.

## Revisão 2.0.3-rev6 — antecipação de parcelas com valor efetivo

Permite ajustar o total efetivamente pago ou recebido ao adiantar múltiplas parcelas nos formulários Web/Mobile e na Central de Lançamentos Rápidos. Todas as parcelas escolhidas são concluídas, o extrato e saldo refletem apenas o valor efetivo e `plannedInstallmentCents` conserva o previsto para auditoria. O valor original do modelo e as parcelas futuras mantêm-se inalterados. A operação ainda exige confirmação do ciclo e concessão de ajuste de valor, valida quantidade e previsão, protege revisão concorrente e reenvios e registra o estorno no valor efetivo.

A função `validInstallmentAmount` nas Rules passa a aceitar contagens positivas de parcelas, preservando o total previsto calculado a partir do modelo, a quantidade restante e as permissões existentes. A revisão não exige outro APK. O candidato de produção foi derivado das Rules publicadas, alterando exclusivamente essa condição: duas diferenças preexistentes relativas à vinculação de conta de pagamentos de cartão na candidata canônica são mantidas fora desta publicação pontual.

Validação local: lint, TypeScript e 205 testes Jest em 53 suítes; seis testes de integração passaram, incluindo os cenários de desconto com várias parcelas nas Rules locais, canônicas e no candidato baseado na produção, permissões no cliente e servidor, valores previstos incorretos, excesso de parcelas, reenvio, antecipação em ciclo já pago e estorno.

Exportações locais Web e Android/Hermes concluídas. O teste Chromium percorreu a lista de gastos obrigatórios, selecionou duas parcelas, alterou o valor no formulário e confirmou a operação no emulador; verificou saldo, quantidade quitada, previsto e valor efetivo do extrato. Nenhum dado financeiro real foi usado.

Rules publicadas e verificadas em 30/12/2026: ruleset `a49b5947-4470-42df-bef7-4816bae6dad8`, SHA-256 `b912057ceb5115b5d9164625407d18f9908ff4c72cb8891782b23309a6fd9153`. O recibo de produção reflete exatamente a fonte publicada e a verificação confirmou Spark/free tier e autenticação por e-mail. Nenhum documento financeiro, conta, permissão concedida ou configuração de faturamento foi alterado.

Publicação autorizada pelo proprietário: código no commit `93a47175790360fa3f65611c6292e4966fa3585a` da branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alteração da main. EAS Update Android, canal e ambiente `production`, grupo `acbe380a-b2ad-4c0d-a321-c8b219437da0`, atualização `01a2c945-cc8f-7308-9f4a-83e1a8a43745`. O canal e o manifesto público confirmam runtime 2.0.3 e revisão 6. O Hosting publicou 132 arquivos; 135/135 verificações HTTP de arquivos e rotas SPA conferiram byte a byte com a exportação local, incluindo o manifesto de revisão 6. As 19 fontes passaram na validação. Não é necessário novo APK em instalações 2.0.3 compatíveis com OTA. Homologação física Android continua pendente.

## Revisão 2.0.3-rev7 — estorno de adiantamentos

A restrição anterior da interface ocultava o estorno quando havia mais de um lançamento no ciclo. A transação já suporta estornar o último lançamento e restaurar o estado anterior. As listas de despesas e ganhos obrigatórios disponibilizam a ação Estornar, e Web/Mobile também oferecem Estornar nos detalhes do último lançamento em Movimentações do período e Últimas Movimentações. O cartão consulta o compromisso vinculado ao expandir; o ID e a revisão conferidos determinam a operação e a transação rejeita versões desatualizadas. Continua proibido estornar um lançamento anterior sem desfazer os posteriores, uma compra com pagamento no crédito ainda ativo, registros históricos ou operações sem permissão. O estorno preserva o histórico original, repõe o número de parcelas e compensa o valor efetivo, não a previsão. O usuário pode registrar novamente o adiantamento com o desconto correto. Nenhuma operação real ou Rule foi alterada; o runtime permanece 2.0.3.

Validação: 53 suítes e 206 testes Jest, TypeScript e lint; 11 testes de integração, incluindo as Rules efetivamente publicadas para a rev6, estorno em ordem, revisão obsoleta, reenvio corrigido com desconto, estorno do crédito e preservação de saldo; os dois testes de vínculos foram reexecutados com concessão e revogação de permissão no adiantamento separado. O Chromium confirmou o estorno pela Home, a confirmação e cancelamento pelo extrato e o estorno pela lista de gastos obrigatórios, utilizando apenas dados sintéticos. O encerramento do emulador registrou erro de CLI após as suítes concluírem com código zero.

Inclusão adicional na rev7: o seletor de cor bancária permanece visível para todas as instituições, inclusive bancos predefinidos, em Web e Mobile. Usa o mesmo Actionsheet das demais seleções, com as 18 cores existentes e opção Cor padrão; preserva a escolha explícita ao alterar a instituição, mostra a prévia no ícone e escolhe primeiro plano contrastante. O cadastro e a edição persistem `colorHex` sem alterar saldo, histórico ou permissões. A cor padrão permanece sem personalização.

Validação final: 54 suítes, 208 testes Jest; exportações Web e Android/Hermes aprovadas. O navegador validou em 390 e 1440 px cadastro de banco conhecido, mudança de instituição sem perder a cor, prévia, edição da cor, retorno à cor padrão e preservação do saldo inicial. O fluxo de estorno de adiantamento foi revalidado na mesma exportação. A homologação em aparelho físico permanece pendente.

Publicação autorizada em 30/12/2026: commit `cf39c8a1531740e8016f04eec4dbd83931836555` na branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alterar a main. EAS Update Android no canal e ambiente `production`, grupo `df3f9a7e-6dd7-48f3-ae16-7a46c4f9c90b`, atualização `01a2c95a-9a63-766c-9aa0-6ddebfad6d59`. O canal e o manifesto público confirmam runtime 2.0.3 e revisão 7. O Hosting publicou 132 arquivos; 135/135 verificações HTTP (arquivos e três rotas SPA) conferiram byte a byte, manifesto Web revisão 7 e 19 fontes de ícones verificadas. Nenhuma Rule, índice, documento financeiro ou configuração de faturamento foi alterada nesta publicação. Não é necessário novo APK em instalações 2.0.3 compatíveis com OTA. Homologação física Android pendente.

## Revisão 2.0.3-rev8 — abertura dos editores de permissões

Os dois botões Permissões do Meu Perfil na Web abriam o Drawer com o conteúdo renderizado pelo PortalProvider do Gluestack fora do MantineProvider local. O erro `MantineProvider was not found in component tree` foi reproduzido com a revisão 7 e acionava o fallback da tela. O provider de cada editor agora fica dentro do DrawerContent, envolvendo os checkboxes e mantendo o tema. Layout, seleção, tooltips, salvamento, validação e regras de autorização existentes permanecem intactos. O código nativo dos editores não utiliza Mantine e não exigiu alteração.

Validação: lint, TypeScript e 208 testes Jest (54 suítes); exportações Web e Android/Hermes concluídas. O teste Chromium, em 320, 390 e 1280 px (temas claro e escuro), confirmou abertura e fechamento dos dois editores, cards, tooltips, concessão e revogação, reabertura e persistência das permissões próprias e vinculadas. O mesmo fluxo passou com a fonte das Rules de produção da rev6/7 no emulador, incluindo conferência dos documentos sintéticos e preservação das permissões do outro participante. As suítes finalizaram com código zero antes do erro de encerramento do Firebase CLI. Nenhuma Rule, conta, permissão real ou movimentação financeira foi alterada. Homologação em aparelho Android permanece pendente.

Publicação autorizada em 30/12/2026: commit `36545050358a2adbfbe58a1d27d0de3a044a47ea` na branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alterar a main. EAS Update Android no canal e ambiente `production`, grupo `5636d970-1b65-45ef-bf78-361971a65916`, atualização `01a2c978-edea-705a-99ec-6809d7f6826c`. O canal e o manifesto público confirmam runtime 2.0.3 e revisão 8. O Hosting publicou 132 arquivos; 135/135 verificações HTTP (arquivos e três rotas SPA) conferiram byte a byte, manifesto Web revisão 8 e 19 fontes de ícones verificadas. Nenhuma Rule, índice, documento financeiro ou configuração de faturamento foi alterada. Não é necessário novo APK em instalações 2.0.3 compatíveis com OTA. Homologação física Android pendente.

## Revisão 2.0.3-rev9 — conferência do débito de investimentos

A investigação confirmou que a gravação atômica já debita exatamente o valor do aporte em centavos, sem taxas adicionais, e registra o mesmo valor no evento, posição e extrato. Identificou-se que a atualização da interface podia depender exclusivamente do observador de movimentações, deixando a leitura visual desatualizada até a entrega de um evento. A gravação de caixa da carteira e a Central de Lançamentos Rápidos agora aguardam uma leitura posterior ao commit, mesmo com observador ativo. O recibo da carteira apresenta o efeito bancário real, o saldo imediatamente anterior e o resultante, sem inventar recibo em reenvios idempotentes; respeita a preferência de ocultar valores e o contexto da sessão. Nenhum cálculo de débito, autorização ou formato persistido mudou.

Validação: lint, TypeScript e 209 testes Jest em 54 suítes. A integração passou utilizando a fonte das Rules de produção da rev6, inclusive aporte de valor com centavos, recibo exato, reenvio sem duplicação, evento sem taxas, saldo e histórico. Chromium em 390 e 1280 px confirmou cadastro, aporte pela carteira, recibo, saldo persistido e Home com dados sintéticos. Ambas as exportações locais Web e Android/Hermes passaram; a homologação em aparelho físico permanece pendente. Nenhum documento financeiro real foi alterado.

Publicação autorizada em 31/12/2026: commit `c4ce1b278c85d2e085d27c756b33c2129f8042aa` na branch `NS69-Padronizacao-central-lancamentos-mobile`, sem alteração da main. EAS Update Android no canal e ambiente `production`, grupo `83077941-df43-4c25-9ef5-65ec0bb98b82`, atualização `01a2ce4c-658f-734b-98d2-28ff8b6c7f76`; canal e manifesto públicos confirmam runtime 2.0.3 e revisão 9. O Hosting publicou 132 arquivos; 135/135 verificações HTTP conferiram byte a byte, manifesto Web revisão 9 e 19 fontes de ícones verificadas. Nenhuma Rule, índice, documento financeiro ou configuração de faturamento foi alterada. Não é necessário novo APK em instalações 2.0.3 compatíveis com OTA.

## Revisão 2.0.3-rev10 — estorno de investimentos (publicada)

- Permite estornar a última operação financeira/avaliação de uma posição ativa, com confirmação, histórico vinculado e restituição do efeito bancário original. Inclui resgate integral (líquido após taxas) e preservação da base CDI.
- Validação: 210 testes unitários, TypeScript e arquitetura de estilos; integração com regras locais, canônicas e candidata pontual; fluxos Web em 390 e 1280 px com aporte de R$ 415,01 sintético, cancelamento do modal, confirmação, saldo exato, histórico e resgate integral. Exportação Android concluída (homologação em dispositivo físico ainda pendente).
- A candidata Firestore resulta de alteração exclusivamente no fluxo de investimento sobre a versão publicada na rev6 (`b912057ceb5115b5d9164625407d18f9908ff4c72cb8891782b23309a6fd9153`), preservando as duas divergências preexistentes de pagamentos de crédito. SHA-256 candidata: `6ee693248608ee8afd5cefc09c525591ed3d64d05e1e7d8c97894d8ac897474f`. Antes de publicar, confirmar o hash das regras ativas; não substituir as regras de produção pela versão canônica integral.
- Publicação autorizada em 31/12/2026; commit de código `9a8af9048a86a3dc98b9b2f70815ec9e49a58e92` enviado à NS69. Main preservada.
- Regras de produção publicadas e verificadas em leitura: ruleset `535c71d6-cc62-4220-a1ee-fcf7441df583`, hash idêntico à candidata, cobrança desativada.
- OTA Android: grupo `836f1b2a-c4ce-4512-b65f-7dfa7f724297`, update `01a2ce7e-c1d3-7b78-9b7f-af1fa1daa758`; canal production e manifesto público verificados, runtime 2.0.3 e revisão 10.
- Web: Hosting atualizado e 135/135 verificações de conteúdo (132 arquivos e 3 rotas), incluindo manifesto 2.0.3-rev10; 19 fontes de ícones conferidas. Nenhum dado financeiro real foi alterado.
