---
tags: [frontend, arquitetura]
relacionado: [[Perfil do Usuário]], [[Segurança e Preparação para Produção]], [[Migração Financeira Definitiva]]
status: ativo
tipo: arquitetura
versao: 3.2.0
---

# Gerenciamento de Usuários

Em **Meu perfil**, a seção **Contas vinculadas** mostra as solicitações recebidas e enviadas e os nomes das pessoas vinculadas. **Gerenciar vínculos** abre a tela existente. A tela agrupa solicitações recebidas, solicitações enviadas e vínculos ativos, mostra a quantidade em cada grupo e apresenta uma mensagem quando estiver vazio. O retorno ao Perfil permanece disponível pela navegação do dispositivo ou do navegador, sem um botão adicional no conteúdo. A busca confirma a existência do ID exato que a outra pessoa compartilhou pelo Perfil. O Firestore confirma a existência da conta sem retornar o perfil. Em **Gerenciar vínculos**, cada titular pode exibir ou ocultar seu nome para quem já conhece o ID exato. O resultado mostra o nome autorizado junto do ID e a consulta não permite listar usuários. Quem recebe o convite decide se quer aceitá-lo ou recusá-lo. O remetente pode cancelar a solicitação pendente e qualquer participante pode desvincular após confirmação.

## Consentimento e gestão compartilhada

O fluxo recupera o protocolo Spark do histórico Git `594f2d2`. Cada par ordenado de UIDs tem um documento em `financialUserLinks/{primeiro}:{segundo}`. A transação verifica a revisão e grava o recibo junto do estado. Envio e aceite gravam uma cota por janela de um minuto, com início marcado pelo servidor. O cliente tenta a outra transição apenas se o servidor rejeitar a primeira e já existir uma janela válida para reavaliar. O destinatário aceita dentro de sete dias. A recusa, o cancelamento e a desvinculação gravam o estado revogado. Um novo convite exige novo aceite.

Cada vínculo aceito dá aos dois titulares acesso de consulta aos registros financeiros um do outro. A Home reúne automaticamente os registros próprios e os vínculos diretos após o login. Os formulários mostram os bancos autorizados com seus titulares. A escolha do banco define onde o lançamento é salvo e quais categorias podem ser usadas. Em lançamentos em dinheiro, a categoria identifica o titular.

A chave de apresentação combina titular e ID original. As gravações mantêm o UID do titular no caminho e registram o usuário autenticado como autor. Transferências entre titulares gravam as duas pontas e atualizam os dois saldos na mesma transação. A atividade consolidada conta o par uma vez. A desvinculação revoga imediatamente a leitura e a escrita nos dois sentidos e retira os dados da Home nas duas sessões. Perfis, credenciais e vínculos indiretos ficam fora do compartilhamento.

## Permissões financeiras por vínculo

Em **Meu perfil → Contas vinculadas → Permissões**, cada titular decide o que a pessoa vinculada pode fazer nos registros dele. As caixas incluem lançamentos avulsos de gastos e ganhos, inclusive os classificados como obrigatórios. Cadastrar modelos, editar e arquivar modelos, confirmar ciclos, ajustar o valor efetivo de um ciclo e estornar ciclos têm controles próprios para gastos e ganhos. Ajustar o valor exige também a permissão de confirmar o ciclo. Contas bancárias, categorias, transferências e saques também têm controles próprios.

Cada direção do vínculo tem sua própria lista de permissões no documento de consentimento. Vínculos existentes e novos partem da consulta. As Rules só aceitam alterações na lista do próprio titular enquanto o vínculo está ativo. O salvamento usa a versão do convite e a lista exibida na abertura do painel. A desvinculação remove as concessões. Um novo aceite começa com as caixas desmarcadas.

“Registrar e reverter ajustes de saldo” é uma concessão independente das permissões de ganhos, gastos e bancos. O Perfil também oferece **Permissões** para a **Conta principal**. O próprio titular pode habilitar ou revogar o ajuste de saldo e o ajuste de valor efetivo de ciclos obrigatórios; as opções começam desmarcadas. As concessões próprias ficam em `financialUserSelfPermissions/{uid}` e não alteram o consentimento dado a outras pessoas. Para ciclos, o titular escolhe separadamente ajuste de pagamento e ajuste de recebimento; cada ajuste também exige autorização para confirmar o respectivo ciclo. A pessoa vinculada só ajusta ciclos e contas pessoais do titular quando tem a concessão correspondente. O ajuste de saldo continua limitado às contas pessoais ativas com saldo e abertura confirmados, sem cobrir grupos nem contas legadas. Revogar a concessão bloqueia novas operações daquele tipo sem apagar o histórico; reativá-la permite operar de novo, inclusive reverter um ajuste existente.

O pagamento ou recebimento de um compromisso do titular usa um banco desse titular. O movimento preserva o autor autenticado e atualiza o banco e o ciclo na mesma transação. Uma transferência entre titulares verifica o acesso em cada ponta. Ver [[Despesas Fixas]], [[Receitas Fixas]] e [[Transações de Despesas]].

As permissões de ajuste de ciclos foram implementadas nas Rules locais e na candidata canônica. A publicação e o recibo seguem o mapa de gates técnicos em [[Processo de Release]]; uma concessão de usuário não habilita suporte que ainda não existe nas Rules ou no cliente publicado.

## Prova legada

Em 27/11/2026, a inspeção oficial somente leitura encontrou dois perfis e uma referência recíproca entre eles. Encontrou zero documentos de grant bilateral e zero pares Spark legados nos caminhos dos titulares. Os novos caminhos de consentimento estavam vazios. As Rules antigas registradas em `artifacts/security-publication-20261109/before.rules` permitiam gravações autenticadas amplas. Assim, o formato de um registro antigo, o carimbo no conteúdo e o campo `relatedIdUsers` não provam consentimento.

A recuperação usa evidência independente para cada parte e hash da fonte revisada. `script/relationship-recovery.ts` valida a aprovação e prepara um documento sanitizado para o mesmo caminho das novas solicitações. A execução administrativa deve usar precondição de criação e verificar os UIDs no Auth. O cliente permanece incapaz de criar um estado aceito diretamente. O teste no emulador preserva os documentos de origem, rejeita grants antigos sem prova e restaura um vínculo autorizado sintético. A inspeção oficial não encontrou prova suficiente para recuperar automaticamente o vínculo citado.

Ver [[Perfil do Usuário]], [[Dashboard Home]], [[Processo de Release]] e [[Auditoria de Design]].
