export function errorMessage(error: unknown): string {
	const code =
		error && typeof error === 'object' && 'code' in error
			? String(error.code)
			: error instanceof Error
				? error.message
				: '';
	if (code === 'context/record-owner-mismatch') return 'Selecione um banco e uma categoria do mesmo titular.';
	if (code === 'read-only/operation') return 'Esta versão permite apenas consultas. Nenhuma alteração foi realizada.';
	const relationshipErrors: Record<string, string> = {
		'relationships/operation-denied': 'O titular precisa liberar esta ação em Meu perfil.',
		'relationships/permissions-changed': 'As permissões mudaram em outra sessão. Feche o painel e abra novamente.',
		'relationships/invalid-target': 'Informe o ID de outra pessoa, disponível em Meu perfil.',
		'relationships/not-found': 'Conta não encontrada. Confira o ID informado.',
		'relationships/changed': 'O vínculo mudou. Volte à lista e confira a solicitação atual.',
		'relationships/incompatible': 'Este vínculo antigo precisa de revisão.',
		'relationships/quota': 'Limite de convites e aceites atingido. Tente novamente em um minuto.',
	};
	if (relationshipErrors[code]) return relationshipErrors[code];
	const permissionErrors: Record<string, string> = {
		'permissions/changed': 'As permissões mudaram em outra sessão. Feche o painel e abra novamente.',
		'permissions/incompatible': 'As permissões da conta precisam de revisão antes de serem alteradas.',
	};
	if (permissionErrors[code]) return permissionErrors[code];
	const bankErrors: Record<string, string> = {
		'banks/not-released': 'Bancos e saldo inicial ainda estão em homologação. Use o ambiente de testes.',
		'banks/invalid-context': 'Não foi possível identificar um contexto financeiro autorizado.',
		'banks/not-found': 'Esta conta não foi encontrada. Atualize a lista e tente novamente.',
		'banks/invalid-name': 'Informe um nome de conta com até 100 caracteres.',
		'banks/invalid-institution': 'Informe a instituição financeira, com até 100 caracteres.',
		'banks/invalid-type': 'Selecione o tipo da conta.',
		'banks/invalid-color': 'Selecione uma cor válida para a conta.',
		'banks/invalid-money': 'Informe um saldo válido em reais. Exemplo: 1.500,00.',
		'banks/money-limit': 'O valor excede o limite monetário permitido.',
		'banks/invalid-date': 'Informe uma data válida, até hoje, no formato dia/mês/ano.',
		'banks/reference-date-required': 'Selecione a data do saldo informado pelo banco.',
		'banks/reference-time-required': 'Selecione o horário do saldo informado pelo banco.',
		'banks/reference-time-ambiguous': 'Esse horário não identifica um instante único em São Paulo. Confira a data e o horário.',
		'banks/reference-time-future': 'A data e o horário do saldo não podem estar no futuro.',
		'banks/invalid-reason': 'Para saldo negativo, informe um motivo de 3 a 500 caracteres.',
		'banks/invalid-operation': 'O identificador do cadastro não pôde ser recuperado. Não refaça a operação em outra tela.',
		'banks/operation-conflict': 'Este cadastro já foi enviado com outros dados. Consulte a conta salva antes de iniciar outro.',
		'banks/conflict': 'Esta conta mudou em outro acesso. Atualize os dados antes de salvar.',
		'banks/incompatible': 'Os dados desta conta precisam de revisão. O saldo não foi estimado e nenhum registro foi alterado.',
		'banks/reconciliation-required': 'Esta conta antiga precisa de conciliação antes de uma operação financeira.',
		'banks/reference-confirmation-required': 'Confirme o saldo de referência e revise as operações pendentes antes de continuar.',
		'banks/reference-context-unverified': 'Não foi possível confirmar o contexto desta conta antiga.',
		'banks/reference-incompatible': 'Não foi possível preparar esta conta. Confira seu cadastro e situação.',
		'banks/reference-before-migration': 'Informe um saldo do banco com data e horário a partir da captura do histórico.',
		'banks/reference-archive-unavailable': 'Esta conta de referência ainda não pode ser arquivada.',
		'banks/nonzero-archive': 'Só é possível arquivar uma conta com saldo zero. O saldo não foi alterado.',
		'banks/open-credit-invoice': 'Quite as compras no crédito antes de arquivar esta conta.',
		'banks/archived': 'Esta conta está arquivada e não permite alterações.',
		'banks/intent-storage-unavailable': 'Não foi possível guardar o identificador do cadastro neste navegador. Use um navegador atualizado e permita o armazenamento local.',
	};
	if(bankErrors[code])return bankErrors[code];
	const categoryErrors: Record<string, string> = {
		'categories/not-released': 'Categorias ainda estão em validação. Use o ambiente de testes.',
		'categories/invalid-name': 'Informe um nome de categoria com até 100 caracteres.',
		'categories/invalid-type': 'Selecione onde a categoria será utilizada.',
		'categories/conflict': 'Esta categoria mudou em outro acesso. Atualize os dados e tente novamente.',
		'categories/operation-conflict': 'Este cadastro já foi enviado com outros dados. Consulte a lista antes de tentar novamente.',
		'categories/ambiguous': 'Algumas categorias precisam de revisão antes desta alteração.',
		'categories/legacy-usage': 'O uso desta categoria antiga não pode ser alterado com segurança.',
		'categories/not-found': 'Categoria não encontrada. Atualize a lista e tente novamente.',
		'categories/archived': 'Esta categoria foi removida e não pode ser alterada.',
	};
	if (categoryErrors[code]) return categoryErrors[code];
	const movementErrors: Record<string, string> = {
		'investments/invalid-details': 'Confira o nome, a descrição e o percentual de CDI informado.',
		'investments/invalid-amount': 'Informe valores válidos em reais.',
		'investments/conflict': 'A posição mudou em outro acesso. Feche o formulário e atualize a carteira.',
		'investments/reversal-unavailable': 'Só é possível estornar a última operação financeira ou avaliação não estornada de uma posição ativa. Atualize a carteira e confira o histórico.',
		'investments/nonzero': 'Só é possível arquivar uma posição com saldo zero.',
		'investments/out-of-order': 'Escolha uma data igual ou posterior à última movimentação ou avaliação da posição.',
		'investments/insufficient-value': 'O resgate líquido somado a impostos e taxas excede o saldo confirmado. Atualize o saldo pelo extrato e confira os valores.',
		'investments/amount-limit': 'O valor excede o limite monetário permitido.',
		'movements/invalid-name': 'Informe o nome do lançamento com até 100 caracteres.',
		'movements/invalid-amount': 'Informe um valor maior que zero.',
		'movements/amount-limit': 'O valor excede o limite permitido para a conta.',
		'movements/invalid-date': 'Informe uma data válida até hoje.',
		'movements/before-reference': 'A movimentação precisa ser posterior ao saldo de referência desta conta.',
		'movements/reference-confirmation-required': 'Confirme se a movimentação já estava incluída no saldo de referência.',
		'movements/invalid-reference-treatment': 'A confirmação vale apenas para a conta e a data selecionadas. Confira os dados e tente novamente.',
		'movements/invalid-time': 'Informe um horário válido de São Paulo no formato HH:MM.',
		'movements/future-time': 'Informe um horário que já passou em São Paulo.',
		'movements/before-opening': 'A data deve ser igual ou posterior à abertura da conta.',
		'movements/invalid-account': 'Selecione uma conta ativa com saldo disponível.',
		'movements/cash-history-unavailable': 'O histórico em dinheiro está indisponível nesta versão.',
		'movements/cash-not-released': 'Lançamentos em dinheiro ainda estão indisponíveis neste ambiente. Os dados continuam no formulário.',
		'movements/mandatory-cash-unavailable': 'A confirmação deste lançamento obrigatório exige uma conta bancária.',
		'movements/same-account': 'Selecione contas diferentes para a transferência.',
		'movements/insufficient-balance': 'O saldo da conta é insuficiente. Atualize o saldo e confira o valor.',
		'movements/unsupported-edit': 'Esta movimentação não permite edição.',
		'movements/already-registered': 'Esta operação já foi registrada. Preencha o formulário para uma nova operação.',
		'movements/invalid-category': 'Selecione uma categoria ativa compatível com o lançamento.',
		'movements/conflict': 'O lançamento foi alterado em outro acesso. Atualize e tente novamente.',
		'movements/operation-conflict': 'O envio anterior tem outros dados. Confira o extrato e abra um novo formulário para outra movimentação.',
		'movements/incomplete-operation': 'Não foi possível confirmar todas as partes da operação. Confira os extratos antes de continuar.',
		'movements/invalid-credit-purchase': 'Esta compra não está disponível para quitação ou pertence a outra conta.',
		'movements/credit-payment-first': 'Cancele a quitação no Bank Movement antes de editar ou cancelar esta compra.',
		'movements/invalid-explanation': 'Informe uma observação com até 500 caracteres.',
		'movements/invalid-adjustment': 'Informe um saldo válido diferente do saldo calculado.',
		'movements/invalid-adjustment-reason': 'Para saldo negativo, informe uma justificativa de pelo menos 3 caracteres.',
		'movements/stale-balance': 'O saldo mudou enquanto a prévia era calculada. Confira a diferença atualizada antes de salvar.',
		'mandatory/not-found': 'Modelo obrigatório indisponível. Atualize a lista e tente novamente.',
		'mandatory/invalid-id': 'Modelo obrigatório inválido. Abra o registro pela lista.',
		'mandatory/invalid-date': 'Informe uma data válida para o início das parcelas.',
		'mandatory/invalid-content': 'Confira o nome e a descrição do modelo.',
		'mandatory/invalid-payment-method': 'Crédito só pode ser definido em um gasto obrigatório vinculado a uma conta bancária.',
		'mandatory/payment-method-conflict': 'A modalidade deste gasto mudou. Atualize o modelo e tente novamente.',
		'mandatory/invalid-amount': 'Informe um valor válido para o modelo.',
		'mandatory/invalid-due-day': 'Confira o dia de vencimento informado.',
		'mandatory/invalid-installments': 'Confira a quantidade e o valor das parcelas.',
		'mandatory/installments-started': 'Os dados do parcelamento foram preservados porque já houve confirmação de parcelas.',
		'mandatory/conflict': 'Os dados do modelo mudaram. Atualize a lista antes de confirmar.',
		'mandatory/cycle-already-confirmed': 'Este modelo já tem uma confirmação para o mês informado.',
		'mandatory/reversal-limit': 'Este lançamento atingiu o limite de estornos registrados para o ciclo.',
		'mandatory/cycle-unavailable': 'Este ciclo não está disponível para esta ação. Confira o mês e a última confirmação.',
		'mandatory/manage-in-template': 'Use a lista de obrigatórios para cancelar a confirmação deste ciclo.',
	};
	if (movementErrors[code]) return movementErrors[code];
	if (code.startsWith('config/'))
		return 'Não foi possível iniciar o serviço. Entre em contato com o responsável pelo aplicativo.';
	if (
		[
			'auth/invalid-credential',
			'auth/wrong-password',
			'auth/user-not-found',
			'auth/invalid-login-credentials',
		].includes(code)
	)
		return 'Não foi possível entrar. Confira seu email e sua senha.';
	if (code === 'auth/email-already-in-use')
		return 'Não foi possível criar a conta. Tente entrar ou recuperar sua senha.';
	if (code === 'auth/invalid-email') return 'Informe um email válido.';
	if (code === 'auth/weak-password' || code === 'auth/password-does-not-meet-requirements')
		return 'Escolha uma senha que atenda aos requisitos da conta.';
	if (code === 'resource-exhausted') return 'A cota de operações do serviço foi atingida. Aguarde a liberação antes de tentar novamente.';
	if (code === 'aborted') return 'A operação encontrou acessos simultâneos. Atualize os dados e tente novamente com o mesmo cadastro.';
	if (code === 'failed-precondition') return 'O serviço recusou a operação nas condições atuais. Atualize os dados; se persistir, informe o responsável pelo aplicativo.';
	if (code === 'auth/too-many-requests')
		return 'Limite de tentativas atingido. Aguarde e tente novamente.';
	if (code === 'auth/user-disabled')
		return 'Esta conta está desativada. Entre em contato com o responsável pelo aplicativo.';
	if (code === 'auth/network-request-failed' || code === 'unavailable' || code === 'deadline-exceeded')
		return 'Sem conexão com o serviço. Confira a conexão e tente novamente.';
	if (code === 'permission-denied') return 'Você não tem permissão para acessar este recurso.';
	if (code === 'session/changed') return 'Sua sessão mudou. Entre novamente para continuar.';
	if (code === 'auth/already-signed-in') return 'Você já está conectado. Saia da conta antes de criar outra.';
	if (code === 'account/profile-incomplete')
		return 'A conta foi criada, mas o perfil não foi concluído. Continue no workspace e complete seu nome em Meu perfil.';
	if (code === 'context/access-denied' || code === 'context/invalid-group')
		return 'O contexto financeiro precisa ser verificado. Nenhum acesso compartilhado foi concedido.';
	if (code === 'profile/conflict')
		return 'Seu nome foi alterado em outro acesso. Atualize o perfil antes de salvar.';
	return 'Não foi possível concluir a operação. Tente novamente.';
}
