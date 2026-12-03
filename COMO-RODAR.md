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

## Consultar os dados do Firebase oficial

Esse modo conecta ao projeto oficial. A preparação verifica a configuração local e as regras publicadas antes de iniciar.

```bash
npm run homologation:prepare
npm run homologation:web
```

Abra o endereço mostrado no terminal, normalmente `http://localhost:8088`, e entre com sua conta habitual. Use para consulta. Evite cadastrar, editar ou excluir dados reais durante os testes. Se `homologation:prepare` falhar, não tente contornar a verificação; envie a mensagem de erro para revisão.

## Encerrar

Pressione `Ctrl+C` em cada terminal que estiver executando o app ou os emuladores. Os dados do modo local permanecem nos emuladores enquanto eles estiverem em execução; não são os dados do Firebase oficial.
