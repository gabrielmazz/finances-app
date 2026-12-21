# Como rodar o Lumus Finanças

Use um terminal na pasta do projeto. Requisitos: Node.js 22.13 ou superior, Java 21 ou superior e npm. Na primeira execução, instale as dependências com `npm ci`.

No Ubuntu/WSL, confira `java -version`. Se Java não estiver instalado ou for anterior à versão 21, instale o runtime:

```bash
sudo apt-get update
sudo apt-get install -y openjdk-21-jre-headless
java -version
```

## Iniciar Web e Expo Go com um comando

`npm run dev:local` inicia Auth e Firestore Emulator, carrega as fixtures sintéticas e abre um único servidor Expo. Escaneie o QR code com Expo Go para usar no celular; pressione `w` no terminal para abrir a Web. Os dados ficam no emulador local e não se conectam ao Firebase oficial.

O navegador aberto em `localhost` usa os emuladores por loopback; o Expo Go usa o IPv4 local do WSL. O Metro deste comando usa a porta `8082`.

## Emular Android pelo VS Code no WSL2

Este ambiente tem um AVD `medium_phone` com Android 36 x86_64 e Google Play, o Android SDK em `~/Android/Sdk` e Expo Go compatível com o SDK 58 do projeto. A janela do aparelho abre no desktop do WSLg; o VS Code controla o emulador e o servidor Expo pelos terminais.

No VS Code, abra **Terminal → Executar Tarefa...** e inicie `Android: iniciar emulador (medium_phone)`. Depois, inicie `Expo: iniciar Firebase local`. Quando o Metro mostrar o menu de atalhos, pressione `a` nesse terminal para abrir o app no Android. O comando local inicia Auth/Firestore Emulator e as fixtures sintéticas; ele não usa o Firebase oficial.

Se `npm run dev:local` já estiver ativo na porta `8082`, use o terminal Expo existente e pressione `a` nele. Não inicie uma segunda cópia do servidor na mesma porta. Para confirmar o aparelho conectado, execute `adb devices` no terminal do VS Code; deve aparecer `emulator-5554`.

### Contas sintéticas do emulador

As cinco primeiras contas são criadas por `npm run dev:local` ou `npm run emulators:seed`. Todas usam a senha `Lumus-local-2026!`.

| E-mail | Uso |
| --- | --- |
| `demo@lumus.test` | Conta para explorar finanças: dois bancos, saldos, gastos, ganhos, categorias e modelos mensais obrigatórios distribuídos pelo mês, com alguns ciclos atuais já pagos/recebidos. |
| `legacy@lumus.test` | Cenários de compatibilidade e dados legados. |
| `incomplete@lumus.test` | Cenários de perfil incompleto e vínculo a grupo. |
| `outsider@lumus.test` | Cenários de acesso entre usuários e negação de acesso. |
| `missing@lumus.test` | Conta Auth sem perfil Firestore, para testar a conclusão do perfil. |
| `banks-mobile@lumus.test` | Conta adicional para o fluxo Android de bancos; criada separadamente por `npm run emulators:seed:banks`. |

O seed cria somente registros ausentes. Alterações feitas na conta `demo` são preservadas quando ele roda novamente. Testes automatizados também podem gerar contas temporárias com endereços variáveis; elas não são logins fixos.

### Primeira execução no Windows/WSL com celular físico

Para o telefone alcançar WSL2, ative a rede espelhada no Windows em `%USERPROFILE%\.wslconfig`:

```ini
[wsl2]
networkingMode=mirrored
```

Depois reinicie o WSL com `wsl --shutdown`. Isso encerra os processos e terminais WSL ativos. Em PowerShell como administrador, libere o Metro e os emuladores apenas para a sub-rede `192.168.100.0/24` desta máquina:

```powershell
New-NetFirewallHyperVRule -Name LumusLocalDeviceWsl -DisplayName "Lumus local device development (WSL)" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalAddresses 192.168.100.115 -LocalPorts 8082,9098,8089 -RemoteAddresses 192.168.100.0/24 -Action Allow
New-NetFirewallRule -Name LumusLocalDeviceHost -DisplayName "Lumus local device development (Windows)" -Direction Inbound -Action Allow -Protocol TCP -LocalAddress 192.168.100.115 -LocalPort 8082,9098,8089 -RemoteAddress 192.168.100.0/24 -Profile Public
```

Depois disso, `npm run dev:local` detecta o IPv4 da rede, inicia emuladores acessíveis pelo celular e serve Web e Expo Go juntos. O telefone precisa estar na mesma sub-rede `192.168.100.x`. O Windows classifica essa rede como Pública; só crie a regra de firewall se ela for confiável. Se os emuladores ou o Expo já estiverem rodando em outros terminais, encerre-os com `Ctrl+C` antes de iniciar o comando unificado.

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
