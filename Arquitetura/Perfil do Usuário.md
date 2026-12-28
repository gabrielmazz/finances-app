---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Remoção do Backend]]
status: ativo
tipo: arquitetura
versao: 3.0.0
---

# Perfil do Usuário

Hero, campos de identificação, edição do nome e acesso a vínculos permanecem. Nome, UID, email de Auth e data legada são lidos do perfil próprio; copiar usa o UID real e confirma o sucesso com uma notificação. Data ausente/inválida fica sem valor. Nome é validado e salvo por transação com comparação do nome esperado, sem sobrescrever campos antigos ou repetir escrita idêntica.

O usuário completa explicitamente o nome de um perfil ausente. **Contas vinculadas** mostra os nomes dos vínculos ativos e os convites pendentes. **Gerenciar vínculos** permite enviar, aceitar, recusar ou cancelar convites e desvincular. O aceite libera a consulta nos dois sentidos. Em **Permissões**, ao lado de cada vínculo ativo, o titular escolhe as ações financeiras que a outra pessoa pode executar em suas contas, inclusive ajuste de saldo e ajuste do valor efetivo de pagamentos e recebimentos obrigatórios. A seção **Conta principal** tem seu próprio botão **Permissões**, onde o titular pode habilitar ou revogar esses recursos para uso na própria conta. Cada opção fica desligada por padrão; o ajuste de ciclo também exige a permissão de confirmar esse ciclo. As contas vinculadas aparecem na Home e nos formulários. Os grupos financeiros continuam com seleção própria. O Perfil continua restrito ao próprio titular, incluindo o e-mail. Os grupos administrativos usam claim Auth e grant em `_authorizations`. Ver [[Gerenciamento de Usuários]] e [[Segurança e Preparação para Produção]].

Os drawers de permissões da conta principal e dos vínculos seguem o painel da Central de Lançamentos Rápidos: superfície inset, título e botão acessível de fechar no cabeçalho, opções em área rolável e salvamento no rodapé. No Web, o painel abre à direita; no Mobile, abre como painel inferior.

## Arquivos de apresentação

PerfilPersonScreen em `screens/mobile/` e, quando existente, `screens/web/`. Os adaptadores em `app/` e os componentes usados por essas telas permanecem no projeto.

Ver [[Remoção do Backend]] para recuperação, validação e limites atuais.

## Homologação e preservação

Perfil próprio existente e UID foram conferidos na Web com login manual autorizado. A restauração real de 987 documentos interpretou os dois perfis e negou acesso cruzado. O inventário Auth cifrado contém três contas; uma não possui perfil Firestore e foi preservada sem criação automática. Ausência/incompletude são tratadas explicitamente e não concedem permissões. Estado e evidências: [[Homologação e Recuperação da Etapa 03]].

No Android físico, nome/email/data legada e UID foram conferidos, inclusive após reiniciar e reconectar. `InputField` preserva agora os rótulos nativos fornecidos pelo consumidor; ver [[Componentes UI]] e o registro assistido de [[Homologação e Recuperação da Etapa 03]].

Na revisão de 25/11, a sessão compartilhada atualiza o perfil após autenticação e salvamento. A tela oferece nova tentativa quando há falha de carregamento. A seleção de vínculos usa as concessões descritas em [[Gerenciamento de Usuários]].
