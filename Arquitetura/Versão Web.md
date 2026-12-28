---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Versão Web

A Web continua usando React Native Web, Mantine, Expo DOM, shell responsivo e exportação SPA (`web.output: single`).

Em 13/11/2026, o cliente foi atualizado para Expo SDK 58 e React Native 0.88. A Home e o acordeão de categorias usam os avisos existentes para sinalizar dados históricos não verificados, sem tratar uma consulta incompleta como lista vazia confirmada. Login sintético e Home foram verificados no emulador em desktop e largura de celular; não se presume o resultado de uma sessão oficial. `npm run homologation:web` usa o Firebase oficial em modo somente leitura; `npm run homologation:native` inicia o Expo Go na rede local. Ver [[Fundação Firebase Spark]].

`npm run dev:local` inicia Auth/Firestore, executa o seed local e serve Expo Go e Web no mesmo Metro; pressione `w` para abrir a Web. `npm run dev:local:web` continua disponível para Web isolada quando os emuladores já estão rodando. `npm run web:export:local` gera `dist` para esse ambiente. `npm run web:serve` serve em `http://127.0.0.1:4173`, com fallback das rotas. `web`/`web:export` sem modo explícito nem `.env.local` mostram indisponibilidade do serviço, sem fallback remoto. Ver [[Fundação Firebase Spark]].

Na homologação oficial, `npm run homologation:export` prepara os arquivos locais, `npm run homologation:serve` limita o acesso ao computador e `npm run homologation:serve:lan` expõe a mesma versão na porta 4174 para teste em dispositivos da rede. Este último é uma escolha explícita: a aplicação fica acessível a dispositivos capazes de alcançar essa porta. A indisponibilidade de gravações financeiras continua sendo aplicada pelo cliente e pelas Rules publicadas; não houve publicação de Hosting.

O teste de navegador da etapa 03 cobre 50 verificações de rotas, cinco fluxos e reinício real do Chromium; capturas em `artifacts/security-stage03/`. Em 09/11, a configuração de produção publicou somente Rules, sem atualizar o Hosting. As releases atuais exportam para `dist/mvp-2.0.3/web`, conforme `firebase.web.production.json`; `npm run web:serve` lê esse destino e mantém o fallback SPA. A Web 2.0.3-rev2 foi publicada no Hosting oficial e seus 132 arquivos foram comparados byte a byte com o export local. Ver [[Segurança e Preparação para Produção]] e [[Processo de Release]].
