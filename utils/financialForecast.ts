import type { RedemptionTerm } from './finance';
import { mandatoryAmount, type MandatoryTemplate } from '../domain/mandatory';
import { resolveMonthlyOccurrence } from './businessCalendar';
import { getCycleKeyFromDate } from './mandatoryExpenses';

export const FINANCIAL_FORECAST_PERIOD_OPTIONS = [3, 6, 12] as const;
export type FinancialForecastPeriod = (typeof FINANCIAL_FORECAST_PERIOD_OPTIONS)[number];
export type FinancialForecastMovementType = 'expense' | 'gain';
export type FinancialForecastCommitmentKind =
	| 'fixed-expense'
	| 'fixed-gain'
	| 'variable-expense'
	| 'variable-gain'
	| 'scheduled-expense'
	| 'scheduled-gain'
	| 'credit-expense'
	| 'investment-outflow'
	| 'investment-inflow'
	| 'investment-liquidity';

export type FinancialForecastMovement = {
	id: string;
	type: FinancialForecastMovementType | 'sync';
	name: string;
	valueInCents: number;
	date: Date;
	tagId?: string | null;
	tagName?: string | null;
	paymentMethod?: 'debit' | 'credit';
	isFromMandatory?: boolean;
	recurringTemplateId?: string;
	isBankTransfer?: boolean;
	isCashRescue?: boolean;
	isCreditCardPayment?: boolean;
	isInvestmentDeposit?: boolean;
	isInvestmentRedemption?: boolean;
	isFinanceInvestment?: boolean;
	isFinanceInvestmentSync?: boolean;
	isBalanceAdjustment?: boolean;
};

export type FinancialForecastMandatoryTemplate = Pick<
	MandatoryTemplate,
	| 'id'
	| 'type'
	| 'name'
	| 'paymentMethod'
	| 'valueInCents'
	| 'categoryId'
	| 'categorySource'
	| 'dueDay'
	| 'usesBusinessDays'
	| 'lastCycle'
	| 'installmentTotal'
	| 'installmentTotalValueInCents'
	| 'installmentsCompleted'
	| 'installmentStartDate'
> & { tagName?: string | null };

export type FinancialForecastInvestment = {
	id: string;
	name: string;
	currentValueInCents: number;
	date: Date | null;
	redemptionTerm: RedemptionTerm;
};

export type FinancialForecastCommitment = {
	id: string;
	kind: FinancialForecastCommitmentKind;
	name: string;
	date: Date;
	valueInCents: number;
	tagName: string | null;
	isOverdue: boolean;
	/** Quantos meses fechados registraram a categoria desta estimativa variável. */
	historicalOccurrenceMonths?: number;
};

export type FinancialForecastMonth = {
	key: string;
	label: string;
	startDate: Date;
	openingBalanceInCents: number;
	closingBalanceInCents: number;
	gainsInCents: number;
	expensesInCents: number;
	netChangeInCents: number;
	fixedExpensesInCents: number;
	fixedGainsInCents: number;
	variableExpensesInCents: number;
	variableGainsInCents: number;
	scheduledExpensesInCents: number;
	scheduledGainsInCents: number;
	investmentOutflowsInCents: number;
	investmentInflowsInCents: number;
	commitments: FinancialForecastCommitment[];
};

export type FinancialForecastData = {
	generatedAt: Date;
	periodInMonths: FinancialForecastPeriod;
	openingBalanceInCents: number;
	finalBalanceInCents: number;
	totalGainsInCents: number;
	totalExpensesInCents: number;
	historicalMonthsUsed: number;
	accountCount: number;
	accountListIncomplete: boolean;
	unverifiedAccountNames: string[];
	creditCardOutstandingInCents: number | null;
	creditCardOutstandingError: boolean;
	months: FinancialForecastMonth[];
};

export type BuildFinancialForecastInput = {
	asOfDate: Date;
	periodInMonths: FinancialForecastPeriod;
	openingBalanceInCents: number;
	accountCount: number;
	accountListIncomplete?: boolean;
	unverifiedAccountNames?: string[];
	creditCardOutstandingInCents?: number | null;
	creditCardOutstandingError?: boolean;
	movements: FinancialForecastMovement[];
	mandatoryTemplates: FinancialForecastMandatoryTemplate[];
	investments: FinancialForecastInvestment[];
};

type HistoricalAverage = {
	type: FinancialForecastMovementType;
	categoryKey: string;
	tagName: string | null;
	valueInCents: number;
	occurrenceMonths: number;
};

type MonthAccumulator = Omit<FinancialForecastMonth, 'openingBalanceInCents' | 'closingBalanceInCents' | 'netChangeInCents'>;

const HISTORICAL_MONTH_COUNT = 3;
const MINIMUM_HISTORICAL_OCCURRENCE_MONTHS = 2;
const UNCATEGORIZED_KEY = '__uncategorized__';

const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const addMonths = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth() + amount, 1);
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0);
const sameMonth = (left: Date, right: Date) => left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth();
const dayKey = (date: Date) => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
const categoryKey = (movement: Pick<FinancialForecastMovement, 'tagId'>) => movement.tagId?.trim() || UNCATEGORIZED_KEY;
const templateCategoryKey = (template: FinancialForecastMandatoryTemplate) => `${template.categorySource}:${template.categoryId}`;

const normalizedName = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
	.toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

const isFinancialMovement = (movement: FinancialForecastMovement): movement is FinancialForecastMovement & { type: FinancialForecastMovementType } =>
	(movement.type === 'expense' || movement.type === 'gain') &&
	!movement.isBankTransfer && !movement.isCashRescue && !movement.isCreditCardPayment &&
	!movement.isInvestmentDeposit && !movement.isInvestmentRedemption && !movement.isFinanceInvestment &&
	!movement.isFinanceInvestmentSync && !movement.isBalanceAdjustment;

const validPositiveCents = (value: number) => Number.isSafeInteger(value) && value > 0 ? value : 0;

const safeAdd = (left: number, right: number) => {
	const result = left + right;
	if (!Number.isSafeInteger(result)) throw new Error('O total da previsão excede o limite de centavos seguros.');
	return result;
};

const labelMonth = (date: Date) => new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' }).format(date);

const getTemplateCycleMovement = (template: FinancialForecastMandatoryTemplate, month: Date, movements: FinancialForecastMovement[]) => {
	const templateKey = templateCategoryKey(template);
	const name = normalizedName(template.name);
	return movements.some(movement => isFinancialMovement(movement) && movement.type === template.type && sameMonth(movement.date, month) &&
		(movement.recurringTemplateId === template.id || (movement.isFromMandatory === true && normalizedName(movement.name) === name &&
			(!movement.tagId || movement.tagId === templateKey || movement.tagId.endsWith(`:${template.categoryId}`)))));
};

const buildHistoricalAverages = (movements: FinancialForecastMovement[], asOfDate: Date) => {
	const currentMonth = startOfMonth(asOfDate);
	const historyStart = addMonths(currentMonth, -HISTORICAL_MONTH_COUNT);
	const totals = new Map<string, { type: FinancialForecastMovementType; value: number; months: Set<string>; tagName: string | null }>();

	for (const movement of movements) {
		if (!isFinancialMovement(movement) || movement.paymentMethod === 'credit' || movement.isFromMandatory ||
			movement.date < historyStart || movement.date >= currentMonth) continue;
		const key = `${movement.type}|${categoryKey(movement)}`;
		const current = totals.get(key) ?? { type: movement.type, value: 0, months: new Set<string>(), tagName: movement.tagName ?? null };
		current.value = safeAdd(current.value, validPositiveCents(movement.valueInCents));
		current.months.add(getCycleKeyFromDate(movement.date));
		if (!current.tagName && movement.tagName) current.tagName = movement.tagName;
		totals.set(key, current);
	}

	const averages: HistoricalAverage[] = [];
	for (const [key, total] of totals) {
		if (total.months.size < MINIMUM_HISTORICAL_OCCURRENCE_MONTHS) continue;
		const totalBig = BigInt(total.value);
		const average = Number((2n * totalBig + BigInt(HISTORICAL_MONTH_COUNT)) / BigInt(HISTORICAL_MONTH_COUNT * 2));
		if (!Number.isSafeInteger(average)) throw new Error('A média histórica excede o limite de centavos seguros.');
		if (average > 0) averages.push({ type: total.type, categoryKey: key.slice(total.type.length + 1), tagName: total.tagName,
			valueInCents: average, occurrenceMonths: total.months.size });
	}
	return averages;
};

const createMonth = (date: Date): MonthAccumulator => ({
	key: getCycleKeyFromDate(date), label: labelMonth(date), startDate: date,
	gainsInCents: 0, expensesInCents: 0,
	fixedExpensesInCents: 0, fixedGainsInCents: 0,
	variableExpensesInCents: 0, variableGainsInCents: 0,
	scheduledExpensesInCents: 0, scheduledGainsInCents: 0,
	investmentOutflowsInCents: 0, investmentInflowsInCents: 0, commitments: [],
});

const addCommitment = (month: MonthAccumulator, commitment: FinancialForecastCommitment) => {
	month.commitments.push(commitment);
	const incoming = commitment.kind === 'fixed-gain' || commitment.kind === 'variable-gain' ||
		commitment.kind === 'scheduled-gain' || commitment.kind === 'investment-inflow';
	if (commitment.kind === 'investment-liquidity' || commitment.kind === 'credit-expense') return;
	if (incoming) month.gainsInCents = safeAdd(month.gainsInCents, commitment.valueInCents);
	else month.expensesInCents = safeAdd(month.expensesInCents, commitment.valueInCents);

	switch (commitment.kind) {
		case 'fixed-expense': month.fixedExpensesInCents = safeAdd(month.fixedExpensesInCents, commitment.valueInCents); break;
		case 'fixed-gain': month.fixedGainsInCents = safeAdd(month.fixedGainsInCents, commitment.valueInCents); break;
		case 'variable-expense': month.variableExpensesInCents = safeAdd(month.variableExpensesInCents, commitment.valueInCents); break;
		case 'variable-gain': month.variableGainsInCents = safeAdd(month.variableGainsInCents, commitment.valueInCents); break;
		case 'scheduled-expense': month.scheduledExpensesInCents = safeAdd(month.scheduledExpensesInCents, commitment.valueInCents); break;
		case 'scheduled-gain': month.scheduledGainsInCents = safeAdd(month.scheduledGainsInCents, commitment.valueInCents); break;
		case 'investment-outflow': month.investmentOutflowsInCents = safeAdd(month.investmentOutflowsInCents, commitment.valueInCents); break;
		case 'investment-inflow': month.investmentInflowsInCents = safeAdd(month.investmentInflowsInCents, commitment.valueInCents); break;
	}
};

const getInvestmentMaturity = (investment: FinancialForecastInvestment) => {
	if (!investment.date) return null;
	const months: Partial<Record<RedemptionTerm, number>> = { '1m': 1, '3m': 3, '6m': 6, '1y': 12, '2y': 24, '3y': 36 };
	const offset = months[investment.redemptionTerm];
	if (!offset) return null;
	const monthIndex = investment.date.getMonth() + offset;
	const year = investment.date.getFullYear() + Math.floor(monthIndex / 12);
	const month = ((monthIndex % 12) + 12) % 12;
	const day = Math.min(investment.date.getDate(), new Date(year, month + 1, 0).getDate());
	return new Date(year, month, day, 12);
};

/** Calcula um cenário de caixa sem gravar movimentos nem antecipar resgates. */
export function buildFinancialForecast(input: BuildFinancialForecastInput): FinancialForecastData {
	if (!Number.isFinite(input.asOfDate.getTime()) || !Number.isSafeInteger(input.openingBalanceInCents))
		throw new Error('Não foi possível validar o saldo inicial da previsão.');
	const period = FINANCIAL_FORECAST_PERIOD_OPTIONS.includes(input.periodInMonths) ? input.periodInMonths : 3;
	const currentMonth = startOfMonth(input.asOfDate);
	const currentDayKey = dayKey(input.asOfDate);
	const months = Array.from({ length: period }, (_, index) => createMonth(addMonths(currentMonth, index)));
	const monthByKey = new Map(months.map(month => [month.key, month]));
	const averages = buildHistoricalAverages(input.movements, input.asOfDate);

	const observedCurrent = new Map<string, number>();
	const scheduledByMonth = new Map<string, Map<string, number>>();
	for (const movement of input.movements) {
		if (!isFinancialMovement(movement) || movement.paymentMethod === 'credit' || movement.isFromMandatory ||
			!sameMonth(movement.date, input.asOfDate) || movement.date > input.asOfDate) continue;
		const key = `${movement.type}|${categoryKey(movement)}`;
		observedCurrent.set(key, safeAdd(observedCurrent.get(key) ?? 0, validPositiveCents(movement.valueInCents)));
	}

	for (const movement of input.movements) {
		if (dayKey(movement.date) <= currentDayKey) continue;
		const month = monthByKey.get(getCycleKeyFromDate(movement.date));
		if (!month) continue;
		const valueInCents = validPositiveCents(movement.valueInCents);
		if (!valueInCents || movement.isBankTransfer || movement.isCashRescue || movement.isBalanceAdjustment || movement.isFinanceInvestmentSync) continue;
		if (movement.isInvestmentDeposit) {
			addCommitment(month, { id: `investment-deposit-${movement.id}`, kind: 'investment-outflow', name: movement.name,
				date: movement.date, valueInCents, tagName: movement.tagName ?? null, isOverdue: false });
			continue;
		}
		if (movement.isInvestmentRedemption) {
			addCommitment(month, { id: `investment-inflow-${movement.id}`, kind: 'investment-inflow', name: movement.name,
				date: movement.date, valueInCents, tagName: movement.tagName ?? null, isOverdue: false });
			continue;
		}
		if (movement.isCreditCardPayment) {
			addCommitment(month, { id: `scheduled-card-payment-${movement.id}`, kind: 'scheduled-expense', name: movement.name,
				date: movement.date, valueInCents, tagName: null, isOverdue: false });
			continue;
		}
		if (movement.type === 'expense' && movement.paymentMethod === 'credit' && !movement.isCreditCardPayment) {
			addCommitment(month, { id: `credit-expense-${movement.id}`, kind: 'credit-expense', name: movement.name,
				date: movement.date, valueInCents, tagName: movement.tagName ?? null, isOverdue: false });
			continue;
		}
		if (!isFinancialMovement(movement)) continue;
		const key = `${movement.type}|${categoryKey(movement)}`;
		const byCategory = scheduledByMonth.get(month.key) ?? new Map<string, number>();
		byCategory.set(key, safeAdd(byCategory.get(key) ?? 0, valueInCents));
		scheduledByMonth.set(month.key, byCategory);
		addCommitment(month, { id: `scheduled-${movement.id}`, kind: movement.type === 'expense' ? 'scheduled-expense' : 'scheduled-gain',
			name: movement.name, date: movement.date, valueInCents, tagName: movement.tagName ?? null, isOverdue: false });
	}

	const scheduledInstallmentsByTemplate = new Map<string, number>();
	for (const month of months) {
		for (const template of input.mandatoryTemplates) {
			if (template.installmentStartDate) {
				const start = new Date(`${template.installmentStartDate.slice(0, 7)}-01T12:00:00`);
				if (month.key < getCycleKeyFromDate(start)) continue;
			}
			if (template.lastCycle === month.key || getTemplateCycleMovement(template, month.startDate, input.movements)) continue;
			const scheduledInstallments = scheduledInstallmentsByTemplate.get(template.id) ?? 0;
			if (template.installmentTotal !== null && template.installmentsCompleted + scheduledInstallments >= template.installmentTotal) continue;

			const amountTemplate = template.installmentTotal === null ? template : {
				...template,
				installmentsCompleted: template.installmentsCompleted + scheduledInstallments,
			};
			let valueInCents: number;
			try { valueInCents = mandatoryAmount(amountTemplate as MandatoryTemplate, 1); }
			catch { continue; }
			valueInCents = validPositiveCents(valueInCents);
			if (!valueInCents) continue;

			const dueDate = resolveMonthlyOccurrence({ referenceDate: month.startDate, dueDay: template.dueDay,
				usesBusinessDays: template.usesBusinessDays }).date;
			addCommitment(month, { id: `mandatory-${template.id}-${month.key}`,
				kind: template.paymentMethod === 'credit' ? 'credit-expense' : template.type === 'expense' ? 'fixed-expense' : 'fixed-gain',
				name: template.name, date: dueDate,
				valueInCents, tagName: template.tagName ?? null,
				isOverdue: template.paymentMethod !== 'credit' && month.key === getCycleKeyFromDate(input.asOfDate) && dueDate < startOfDay(input.asOfDate) });
			if (template.installmentTotal !== null) scheduledInstallmentsByTemplate.set(template.id, scheduledInstallments + 1);
		}

		for (const average of averages) {
			const key = `${average.type}|${average.categoryKey}`;
			const observed = month.key === getCycleKeyFromDate(input.asOfDate) ? observedCurrent.get(key) ?? 0 : 0;
			const scheduled = scheduledByMonth.get(month.key)?.get(key) ?? 0;
			const remaining = Math.max(0, average.valueInCents - observed - scheduled);
			if (!remaining) continue;
			addCommitment(month, { id: `historical-${average.type}-${average.categoryKey}-${month.key}`,
				kind: average.type === 'expense' ? 'variable-expense' : 'variable-gain',
				name: average.tagName ?? 'Categoria sem nome', date: month.startDate, valueInCents: remaining,
				tagName: average.tagName, isOverdue: false, historicalOccurrenceMonths: average.occurrenceMonths });
		}
	}

	for (const investment of input.investments) {
		const maturity = getInvestmentMaturity(investment);
		if (!maturity || dayKey(maturity) <= currentDayKey) continue;
		const month = monthByKey.get(getCycleKeyFromDate(maturity));
		const valueInCents = validPositiveCents(investment.currentValueInCents);
		if (!month || !valueInCents) continue;
		addCommitment(month, { id: `investment-liquidity-${investment.id}`, kind: 'investment-liquidity',
			name: `${investment.name} disponível para resgate`, date: maturity, valueInCents, tagName: null, isOverdue: false });
	}

	let running = input.openingBalanceInCents;
	const resolvedMonths = months.map(month => {
		month.commitments.sort((left, right) => left.date.getTime() - right.date.getTime() || left.name.localeCompare(right.name, 'pt-BR'));
		const netChangeInCents = month.gainsInCents - month.expensesInCents;
		const result: FinancialForecastMonth = { ...month, openingBalanceInCents: running,
			closingBalanceInCents: safeAdd(running, netChangeInCents), netChangeInCents };
		running = result.closingBalanceInCents;
		return result;
	});

	return {
		generatedAt: new Date(input.asOfDate), periodInMonths: period,
		openingBalanceInCents: input.openingBalanceInCents, finalBalanceInCents: running,
		totalGainsInCents: resolvedMonths.reduce((total, month) => safeAdd(total, month.gainsInCents), 0),
		totalExpensesInCents: resolvedMonths.reduce((total, month) => safeAdd(total, month.expensesInCents), 0),
		historicalMonthsUsed: HISTORICAL_MONTH_COUNT, accountCount: input.accountCount,
		accountListIncomplete: input.accountListIncomplete ?? false,
		unverifiedAccountNames: [...new Set(input.unverifiedAccountNames ?? [])].sort((left, right) => left.localeCompare(right, 'pt-BR')),
		creditCardOutstandingInCents: input.creditCardOutstandingInCents ?? null,
		creditCardOutstandingError: input.creditCardOutstandingError ?? false,
		months: resolvedMonths,
	};
}
