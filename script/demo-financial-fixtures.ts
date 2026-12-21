import { doc, getDocFromServer } from 'firebase/firestore';
import { parseLinkedPermissions } from '../domain/linkedPermissions';
import type { BankScope } from '../domain/banks';
import type { CategoryInput } from '../domain/categories';
import type { InvestmentDetails } from '../domain/investments';
import type { MandatoryInput } from '../domain/mandatory';
import type { MovementInput } from '../domain/movements';
import { createBank, readBank } from '../firebase/banks';
import { createCategory } from '../firebase/categories';
import {
	confirmMandatoryCycle,
	createBankBalanceAdjustment,
	createBankTransfer,
	createCashWithdrawal,
	createMovement,
	recordInvestment,
} from '../firebase/movements';
import { saveMandatoryTemplate } from '../firebase/mandatory';
import type { AccountClient } from '../firebase/profiles';
import { financialDateKey } from '../utils/financialCivilDate';

const bankIds = {
	main: 'DemoBankAccount00001',
	reserve: 'DemoBankAccount00002',
	test: 'DemoBankTest00000001',
};

const categoryIds = {
	food: 'DemoCategoryFood0001',
	home: 'DemoCategoryHome0001',
	transport: 'DemoCategoryBus00001',
	salary: 'DemoCategoryPay00001',
	extraIncome: 'DemoCategorySide0001',
	mandatoryExpense: 'DemoCategoryBill0001',
	mandatoryGain: 'DemoCategoryWage0001',
};

function financialDateDaysAgo(days: number) {
	const date = new Date(financialDateKey(new Date()));
	date.setUTCDate(date.getUTCDate() - days);
	return date.toISOString().slice(0, 10);
}

function demoCategory(name: string, usageType: 'expense' | 'gain', mandatory = false): CategoryInput {
	return {
		name,
		usageType,
		isMandatoryExpense: usageType === 'expense' && mandatory,
		isMandatoryGain: usageType === 'gain' && mandatory,
		showInBothLists: false,
		iconFamily: null,
		iconName: null,
		iconStyle: null,
	};
}

async function createDocumentIfMissing(client: AccountClient, path: string, create: () => Promise<unknown>) {
	if ((await getDocFromServer(doc(client.db, path))).exists()) return false;
	await create();
	return true;
}

async function confirmDemoCycleIfMissing(client: AccountClient, scope: BankScope, root: string, templateId: string, input: MovementInput) {
	const movementId = `${templateId}-${input.date.slice(0, 7)}`;
	await createDocumentIfMissing(client, `${root}/movements/${movementId}`, () => confirmMandatoryCycle(client, scope, templateId, input));
}

async function createBankIfMissing(
	client: AccountClient,
	scope: BankScope,
	id: string,
	input: Parameters<typeof createBank>[3],
) {
	const root = `financialContexts/personal:${scope.id}`;
	const [account, opening] = await Promise.all([
		getDocFromServer(doc(client.db, `${root}/bankAccounts/${id}`)),
		getDocFromServer(doc(client.db, `${root}/accountOpenings/${id}`)),
	]);
	if (account.exists() !== opening.exists()) throw Error('fixtures/incomplete-demo-bank');
	if (!account.exists()) await createBank(client, scope, id, input);
}

async function createTransferIfMissing(client: AccountClient, scope: BankScope, root: string, id: string, input: Parameters<typeof createBankTransfer>[3]) {
	const [outgoing, incoming] = await Promise.all([
		getDocFromServer(doc(client.db, `${root}/movements/${id}`)),
		getDocFromServer(doc(client.db, `${root}/movements/${id}-credit`)),
	]);
	if (outgoing.exists() !== incoming.exists()) throw Error('fixtures/incomplete-demo-transfer');
	if (!outgoing.exists()) await createBankTransfer(client, scope, id, input);
}

async function recordInvestmentIfMissing(
	client: AccountClient,
	scope: BankScope,
	root: string,
	operationId: string,
	investmentId: string,
	command: Parameters<typeof recordInvestment>[4],
	expectedRevision: number | null,
) {
	if ((await getDocFromServer(doc(client.db, `${root}/investmentEvents/${operationId}`))).exists()) return;
	await recordInvestment(client, scope, operationId, investmentId, command, expectedRevision);
}

export async function seedDemoFinancialFixtures(client: AccountClient, uid: string) {
	const selfPermissions = await getDocFromServer(doc(client.db, 'financialUserSelfPermissions', uid));
	const scope: BankScope = {
		kind: 'personal',
		id: uid,
		uid,
		linkedPermissions: parseLinkedPermissions(selfPermissions.data()?.permissions),
	};
	const root = `financialContexts/personal:${uid}`;
	const today = financialDateDaysAgo(0);
	const categories: { id: string; input: CategoryInput }[] = [
		{ id: categoryIds.food, input: demoCategory('Alimentação', 'expense') },
		{ id: categoryIds.home, input: demoCategory('Moradia', 'expense') },
		{ id: categoryIds.transport, input: demoCategory('Transporte', 'expense') },
		{ id: categoryIds.salary, input: demoCategory('Salário', 'gain') },
		{ id: categoryIds.extraIncome, input: demoCategory('Renda extra', 'gain') },
		{ id: categoryIds.mandatoryExpense, input: demoCategory('Contas da casa', 'expense', true) },
		{ id: categoryIds.mandatoryGain, input: demoCategory('Renda recorrente', 'gain', true) },
	];

	for (const category of categories) {
		await createDocumentIfMissing(client, `${root}/categories/${category.id}`, () => createCategory(client, scope, category.id, category.input));
	}

	const openingDate = financialDateDaysAgo(30);
	await createBankIfMissing(client, scope, bankIds.main, {
		name: 'Conta principal',
		institutionKey: 'nubank',
		institutionName: 'Nubank',
		accountType: 'checking',
		colorHex: null, initialBalanceCents: 250000, openingDate, reason: '',
	});
	await createBankIfMissing(client, scope, bankIds.reserve, {
		name: 'Reserva',
		institutionKey: 'inter',
		institutionName: 'Banco Inter',
		accountType: 'savings',
		colorHex: null, initialBalanceCents: 100000, openingDate, reason: '',
	});
	await createBankIfMissing(client, scope, bankIds.test, {
		name: 'Conta de testes',
		institutionKey: 'outro-banco',
		institutionName: 'Banco de demonstração',
		accountType: 'checking',
		colorHex: null, initialBalanceCents: 1000000, openingDate, reason: '',
	});

	const transactions: { id: string; input: MovementInput }[] = [
		{
			id: 'DemoIncomeMove000001',
			input: {
				name: 'Salário', type: 'gain', amountCents: 350000, accountId: bankIds.main,
				categoryId: categoryIds.salary, categorySource: 'new', date: financialDateDaysAgo(10),
				explanation: 'Fixture local de demonstração', paymentFormats: [],
			},
		},
		{
			id: 'DemoExpenseMove00001',
			input: {
				name: 'Supermercado', type: 'expense', amountCents: 28750, accountId: bankIds.main,
				categoryId: categoryIds.food, categorySource: 'new', date: financialDateDaysAgo(6),
				explanation: 'Fixture local de demonstração', paymentFormats: [],
			},
		},
		{
			id: 'DemoExpenseMove00002',
			input: {
				name: 'Internet residencial', type: 'expense', amountCents: 12990, accountId: bankIds.main,
				categoryId: categoryIds.home, categorySource: 'new', date: financialDateDaysAgo(3),
				explanation: 'Fixture local de demonstração', paymentFormats: [],
			},
		},
		{
			id: 'DemoIncomeMove000002',
			input: {
				name: 'Renda extra', type: 'gain', amountCents: 75000, accountId: bankIds.reserve,
				categoryId: categoryIds.extraIncome, categorySource: 'new', date: financialDateDaysAgo(8),
				explanation: 'Fixture local de demonstração', paymentFormats: [],
			},
		},
		{
			id: 'DemoExpenseMove00003',
			input: {
				name: 'Transporte', type: 'expense', amountCents: 6600, accountId: bankIds.reserve,
				categoryId: categoryIds.transport, categorySource: 'new', date: financialDateDaysAgo(2),
				explanation: 'Fixture local de demonstração', paymentFormats: [],
			},
		},
	];

	for (const transaction of transactions) {
		await createDocumentIfMissing(client, `${root}/movements/${transaction.id}`, () =>
			createMovement(client, scope, transaction.id, transaction.input),
		);
	}

	await createDocumentIfMissing(client, `${root}/movements/DemoCredit0000000001`, () => createMovement(client, scope, 'DemoCredit0000000001', {
		name: 'Compra no crédito', type: 'expense', amountCents: 22400, accountId: bankIds.main,
		paymentMethod: 'credit', categoryId: categoryIds.food, categorySource: 'new', date: financialDateDaysAgo(6),
		explanation: 'Compra de demonstração aguardando quitação', paymentFormats: [],
	}));

	const mandatoryTemplates: { id: string; registerOnDay?: number; input: MandatoryInput }[] = [
		{
			id: 'DemoExpensePlan00001',
			input: {
				type: 'expense' as const, name: 'Conta de energia', valueInCents: 18500,
				categoryId: categoryIds.mandatoryExpense, categorySource: 'new' as const,
				description: 'Despesa mensal de demonstração', dueDay: 12, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoIncomePlan000001',
			input: {
				type: 'gain' as const, name: 'Recebimento mensal', valueInCents: 420000,
				categoryId: categoryIds.mandatoryGain, categorySource: 'new' as const,
				description: 'Ganho recorrente de demonstração', dueDay: 5, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoExpenseRent00001',
			registerOnDay: 5,
			input: {
				type: 'expense' as const, name: 'Aluguel', valueInCents: 140000,
				categoryId: categoryIds.mandatoryExpense, categorySource: 'new' as const,
				description: 'Despesa mensal de demonstração', dueDay: 5, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoExpenseCondo0001',
			input: {
				type: 'expense' as const, name: 'Condomínio', valueInCents: 38000,
				categoryId: categoryIds.mandatoryExpense, categorySource: 'new' as const,
				description: 'Despesa mensal de demonstração', dueDay: 15, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoExpenseHealth001',
			input: {
				type: 'expense' as const, name: 'Plano de saúde', valueInCents: 22990,
				categoryId: categoryIds.mandatoryExpense, categorySource: 'new' as const,
				description: 'Despesa mensal de demonstração', dueDay: 25, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoGainTutor0000001',
			registerOnDay: 8,
			input: {
				type: 'gain' as const, name: 'Aulas particulares', valueInCents: 85000,
				categoryId: categoryIds.mandatoryGain, categorySource: 'new' as const,
				description: 'Ganho mensal de demonstração', dueDay: 8, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoGainBenefit00001',
			input: {
				type: 'gain' as const, name: 'Benefício mensal', valueInCents: 50000,
				categoryId: categoryIds.mandatoryGain, categorySource: 'new' as const,
				description: 'Ganho mensal de demonstração', dueDay: 18, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
		{
			id: 'DemoGainFreelance001',
			input: {
				type: 'gain' as const, name: 'Serviço freelance', valueInCents: 120000,
				categoryId: categoryIds.mandatoryGain, categorySource: 'new' as const,
				description: 'Ganho mensal de demonstração', dueDay: 27, usesBusinessDays: false,
				installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
			},
		},
	];

	for (const template of mandatoryTemplates) {
		const created = await createDocumentIfMissing(client, `${root}/mandatoryTemplates/${template.id}`, () =>
			saveMandatoryTemplate(client, scope, template.id, template.input, null),
		);
		if (created && template.registerOnDay !== undefined) {
			const date = `${today.slice(0, 7)}-${String(template.registerOnDay).padStart(2, '0')}`;
			if (date <= today) {
				await confirmDemoCycleIfMissing(client, scope, root, template.id, {
					type: template.input.type,
					name: template.input.name,
					amountCents: template.input.valueInCents,
					accountId: bankIds.main,
					categoryId: template.input.categoryId,
					categorySource: 'new',
					date,
					explanation: 'Ciclo atual pago/recebido na fixture local de demonstração',
					paymentFormats: [],
				});
			}
		}
	}

	await createTransferIfMissing(client, scope, root, 'DemoTransfer00000001', {
		amountCents: 30000, accountId: bankIds.main, destinationAccountId: bankIds.reserve,
		date: financialDateDaysAgo(2), explanation: 'Transferência de demonstração',
	});
	await createDocumentIfMissing(client, `${root}/movements/DemoCash000000000001`, () => createCashWithdrawal(client, scope, 'DemoCash000000000001', {
		amountCents: 6000, accountId: bankIds.reserve, date: financialDateDaysAgo(1), explanation: 'Saque de demonstração',
	}));

	const investmentId = 'DemoInvest0000000001';
	const investmentDetails = {
		name: 'Tesouro de demonstração', assetType: 'treasury' as const, redemptionTerm: '1y' as const,
		description: 'Posição sintética para explorar aportes, resgates e proventos', cdiPercentageInBasisPoints: 10000,
	};
	await recordInvestmentIfMissing(client, scope, root, investmentId, investmentId, {
		kind: 'opening', details: investmentDetails, bankId: bankIds.reserve,
		amount: 60000, currentValue: 62000, date: financialDateDaysAgo(25),
	}, null);
	await recordInvestmentIfMissing(client, scope, root, 'DemoDeposit000000001', investmentId, {
		kind: 'deposit', amount: 15000, date: financialDateDaysAgo(20),
	}, 0);
	await recordInvestmentIfMissing(client, scope, root, 'DemoValue00000000001', investmentId, {
		kind: 'valuation', amount: 78000, date: financialDateDaysAgo(14),
	}, 1);
	await recordInvestmentIfMissing(client, scope, root, 'DemoRedeem0000000001', investmentId, {
		kind: 'redemption', amount: 5000, fees: 250, date: financialDateDaysAgo(9),
	}, 2);
	await recordInvestmentIfMissing(client, scope, root, 'DemoYield00000000001', investmentId, {
		kind: 'distribution', amount: 2500, fees: 0, date: financialDateDaysAgo(4),
	}, 3);

	const additionalInvestments: InvestmentDetails[] = [
		{ name: 'CDB de demonstração', assetType: 'fixed_income', redemptionTerm: 'anytime', description: 'Renda fixa com liquidez diária', cdiPercentageInBasisPoints: 10500 },
		{ name: 'Ações de demonstração', assetType: 'stock', redemptionTerm: 'anytime', description: 'Carteira sintética de ações', cdiPercentageInBasisPoints: 0 },
		{ name: 'Fundo de demonstração', assetType: 'fund', redemptionTerm: '3m', description: 'Fundo de investimento sintético', cdiPercentageInBasisPoints: 0 },
		{ name: 'Poupança de demonstração', assetType: 'savings', redemptionTerm: 'anytime', description: 'Reserva em poupança', cdiPercentageInBasisPoints: 7000 },
		{ name: 'FII de demonstração', assetType: 'real_estate_fund', redemptionTerm: 'anytime', description: 'Fundo imobiliário sintético', cdiPercentageInBasisPoints: 0 },
		{ name: 'ETF de demonstração', assetType: 'etf', redemptionTerm: 'anytime', description: 'ETF sintético', cdiPercentageInBasisPoints: 0 },
		{ name: 'BDR de demonstração', assetType: 'bdr', redemptionTerm: 'anytime', description: 'BDR sintético', cdiPercentageInBasisPoints: 0 },
		{ name: 'Cripto de demonstração', assetType: 'crypto', redemptionTerm: 'anytime', description: 'Criptoativo sintético', cdiPercentageInBasisPoints: 0 },
		{ name: 'Previdência de demonstração', assetType: 'pension', redemptionTerm: '1y', description: 'Plano de previdência sintético', cdiPercentageInBasisPoints: 0 },
		{ name: 'Investimento internacional', assetType: 'international', redemptionTerm: 'anytime', description: 'Posição internacional sintética em reais', cdiPercentageInBasisPoints: 0 },
		{ name: 'Outro investimento', assetType: 'other', redemptionTerm: '6m', description: 'Ativo de demonstração em outra categoria', cdiPercentageInBasisPoints: 0 },
	];
	for (const [index, details] of additionalInvestments.entries()) {
		const id = `DemoType${String(index + 1).padStart(2, '0')}Investment`;
		await recordInvestmentIfMissing(client, scope, root, id, id, {
			kind: 'opening', details, bankId: bankIds.test, amount: 10000,
			currentValue: 9800 + index * 150, date: financialDateDaysAgo(18),
		}, null);
	}

	if (scope.linkedPermissions?.includes('balance-adjustment')) {
		await createDocumentIfMissing(client, `${root}/movements/DemoAdjust0000000001`, async () => {
			const account = await readBank(client, scope, { id: bankIds.test, source: 'new' });
			if (account.balanceInCents === null) throw Error('fixtures/demo-adjustment-bank-unavailable');
			return createBankBalanceAdjustment(client, scope, 'DemoAdjust0000000001', {
				accountId: bankIds.test, date: today, previousBalanceCents: account.balanceInCents,
				targetBalanceCents: account.balanceInCents + 100, expectedBalanceRevision: account.revision,
				explanation: 'Ajuste sintético para teste de saldo',
			});
		});
	}
}
