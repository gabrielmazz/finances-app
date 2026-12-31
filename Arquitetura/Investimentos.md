---
tags: [frontend, arquitetura]
relacionado: [[MOC - Lumus Finanças]], [[Migração Financeira Definitiva]], [[Monitoramento de Investimentos]]
status: ativo
tipo: arquitetura
versao: 4.0.0
---

# Investimentos

A carteira e o cadastro originais voltam ao menu de Controle na Web e no Mobile. Ambos respeitam a preferência de visibilidade e a sessão. O titular opera a própria carteira e pode consultar posições dos vínculos diretos aceitos. Gravações estão habilitadas no Firebase Emulator. O cliente oficial consulta a carteira canônica e libera gravações quando o recibo da release canônica verificada identifica a extensão de investimentos.

## Cadastro e movimentações

- Cadastre renda fixa, Tesouro Direto, ações, fundos, poupança, FIIs, ETFs, BDRs, criptoativos, previdência, investimentos no exterior e Outros. Para ativos em moeda estrangeira, informe os equivalentes em reais do extrato.
- **Novo aporte bancário** cadastra a posição e debita o banco. **Posição já existente** abre com capital inicial e saldo bruto informado, preservando os débitos já registrados no extrato.
- **Aportar** debita a conta e adiciona o valor à posição. **Resgatar** credita o líquido recebido e reduz o saldo investido pelo líquido mais os descontos informados. **Proventos** creditam o líquido e entram no resultado, mantendo a posição. Para informar uma marcação a mercado ou rendimentos incorporados à posição, use **Atualizar saldo** com a data e o saldo bruto do extrato da instituição.
- É possível editar nome, tipo, anotação de CDI, liquidez, descrição e banco vinculado. Uma posição de saldo zero pode ser arquivada e restaurada; as duas ações preservam os lançamentos. O prazo registrado é informativo. O Lumus registra as operações já realizadas na instituição.
- No cadastro Web, o saldo disponível aparece conectado ao seletor do banco vinculado após a escolha da conta, com estados de carregamento e falha. O gatilho do banco fica sobreposto ao topo do painel para manter a hierarquia visual do controle.
- Datas são civis em São Paulo. Registros devem seguir a ordem por posição, com várias operações no mesmo dia em ordem de gravação. Nas contas com referência, aplica-se o mesmo tratamento do extrato para lançamentos históricos e a mesma confirmação para operações da data da referência.

## Dados e consistência

`financialContexts/personal:{uid}/investments/{id}` mantém a projeção legada v1 e o modelo v2. `investmentEvents` mantém a revisão e o saldo antes e depois de cada alteração. Novas operações são atômicas com a posição, evento e, quando houver caixa, a movimentação e saldo do banco. Identificadores de operação permitem repetir o envio; revisões rejeitam alterações concorrentes sobre a mesma posição. A origem da projeção antiga permanece vinculada após a primeira alteração. Posições com origem legada sinalizam histórico parcial e os indicadores de resultado e capital derivado ficam indisponíveis quando dependem de fluxos anteriores desconhecidos.

Na revisão 2.0.3-rev9, operações de caixa aguardam a atualização de saldo pelo servidor antes de confirmar a conclusão, mesmo com observador de movimentações ativo. Na carteira, o recibo da transação indica o débito/crédito efetivo e os saldos bancários imediatamente antes e depois, respeitando a privacidade. A repetição idempotente não inventa um saldo histórico nem repete o débito. Lançamentos rápidos também confirmam o saldo após operações de investimento. Nenhuma taxa é deduzida de aportes.

Aportes, resgates e proventos aparecem no extrato, fora dos totais normais de despesa e receita. As Rules de `firestore.rules` e `security/financial-canonical.rules` exigem titularidade, vínculo entre as gravações e consistência dos valores. As versões publicadas continuam regidas pelo recibo verificado da release. Ver [[Gerenciamento de Usuários]], [[Gerenciamento de Bancos]] e [[Processo de Release]].


### Revisão 2.0.3-rev10 (candidata)

- Estorno da última operação de uma posição ativa: aporte inicial/adicional, resgate, proventos, avaliação e posição inicial. O estorno restaura os totais e saldo confirmado anteriores, preserva o evento original e grava um registro vinculado; aporte inicial incorreto pode ser zerado e a posição arquivada ou reutilizada.
- Operações de caixa cancelam o lançamento original e aplicam o inverso de seu efeito efetivo no banco, na mesma transação, sem lançar receita ou despesa artificial. Tratamentos históricos/incluídos na referência permanecem neutros. Resgates restauram o saldo bruto investido, incluindo descontos, e retiram apenas o líquido originalmente creditado.
- A última operação é conferida pelo ID e revisão no servidor; estorno repetido, evento anterior, conta arquivada, saldo bancário insuficiente e contexto sem autorização são bloqueados. Edição de dados cadastrais, arquivamento e restauração continuam pelos comandos existentes. Por segurança, não há exclusão de histórico ou estorno de operação intermediária.
- O evento de estorno usa `kind: valuation` mais `reversalOf`, permitindo leitura por versões anteriores; nas versões novas aparece como Estorno, a operação original fica marcada e o cálculo de CDI ignora os dois registros para preservar a base anterior.
- Resgate integral pode ser preenchido automaticamente pelo saldo confirmado menos taxas informadas. Modal de confirmação e recibo de saldo usam o padrão da carteira Web/Android.
- Requer atualização pontual das regras Firestore, mantendo as permissões atuais; nenhuma operação no banco real, cobrança ou modificação automática de registros do usuário.
