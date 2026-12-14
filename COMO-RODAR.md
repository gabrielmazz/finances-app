# Como rodar o Lumus Finanças

Abra três terminais na pasta do projeto. Requisitos: Node.js 22.13 ou superior, Java 21 ou superior e npm. Na primeira execução, instale as dependências com `npm ci`.

## Testar com Firebase local (recomendado)

Este modo usa emuladores e dados locais, separados do Firebase oficial.

**Terminal 1 — iniciar Auth e Firestore Emulator:**

```bash
npm run emulators:start
```

**Terminal 2 — carregar a conta e os dados de demonstração:**

```bash
npm run emulators:seed
```

Conta local de demonstração:

- E-mail: `legacy@lumus.test`
- Senha: `Lumus-local-2026!`

**Terminal 3 — iniciar o app Web:**

```bash
npm run dev:local:web
```

Abra o endereço mostrado pelo Expo no terminal, normalmente `http://localhost:8081`.

Para iniciar no Expo Go em vez do navegador, rode `npm run dev:local` no terceiro terminal e leia o QR code. O telefone precisa alcançar os emuladores locais pela rede.

## Rodar localmente com os dados do Firebase oficial

Esse modo inicia o app no computador, conectado ao Auth e Firestore oficiais. Requer internet e uma conta autorizada no Firebase CLI. Se ainda não estiver conectado, faça login:

```bash
npx -y firebase-tools@15.35.0 login
```

Prepare a configuração local:

```bash
npm run homologation:prepare
```

Esse comando confere o hash das Rules publicadas e o estado Spark; não publica nem altera recursos remotos. Só depois que ele terminar com sucesso, inicie a Web:

```bash
npm run homologation:web
```

Abra `http://localhost:8088` e entre com sua conta habitual. Para Expo Go, use `npm run homologation:native` e abra o QR code na mesma rede do computador. Não inicie os emuladores nem execute o seed neste modo.

**Atenção:** nesta versão, as operações financeiras estão habilitadas para o projeto oficial. Pagamentos, recebimentos, transferências, saques, edições e exclusões podem alterar dados reais. Para experimentar operações, use os emuladores locais. Se `homologation:prepare` falhar, siga a mensagem exibida e não contorne a verificação; `homologation:web` depende da configuração criada por `prepare`.

## Encerrar

Pressione `Ctrl+C` em cada terminal que estiver executando o app ou os emuladores. Os dados do modo local permanecem nos emuladores enquanto eles estiverem em execução; não são os dados do Firebase oficial.
