import { doc, getDocFromServer } from 'firebase/firestore';
import type { BankScope } from '../domain/banks';
import type { CategoryInput } from '../domain/categories';
import type { MandatoryInput } from '../domain/mandatory';
import type { MovementInput } from '../domain/movements';
import { createBank } from '../firebase/banks';
import { createCategory } from '../firebase/categories';
import { confirmMandatoryCycle, createMovement } from '../firebase/movements';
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

export async function seedDemoFinancialFixtures(client: AccountClient, uid: string) {
	const scope: BankScope = { kind: 'personal', id: uid, uid };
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
}
