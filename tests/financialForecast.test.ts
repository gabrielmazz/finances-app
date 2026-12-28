import { buildFinancialForecast, type FinancialForecastMandatoryTemplate, type FinancialForecastMovement } from '@/utils/financialForecast';

const date = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12);

const baseInput = {
	asOfDate: date(2026, 2, 15),
	periodInMonths: 3 as const,
	openingBalanceInCents: 100_000,
	accountCount: 1,
	movements: [] as FinancialForecastMovement[],
	mandatoryTemplates: [] as FinancialForecastMandatoryTemplate[],
	investments: [],
};

describe('financial forecast calculator', () => {
	it('uses verified opening balance and subtracts already posted and scheduled amounts from the current month average', () => {
		const history: FinancialForecastMovement[] = [
			{ id: 'nov', type: 'expense', name: 'Mercado', valueInCents: 10_000, date: date(2025, 11, 5), tagId: 'new:food', tagName: 'Alimentação' },
			{ id: 'dec', type: 'expense', name: 'Mercado', valueInCents: 10_000, date: date(2025, 12, 5), tagId: 'new:food', tagName: 'Alimentação' },
			{ id: 'jan', type: 'expense', name: 'Mercado', valueInCents: 10_000, date: date(2026, 1, 5), tagId: 'new:food', tagName: 'Alimentação' },
			{ id: 'current', type: 'expense', name: 'Mercado', valueInCents: 3_000, date: date(2026, 2, 5), tagId: 'new:food', tagName: 'Alimentação' },
			{ id: 'planned', type: 'expense', name: 'Compra agendada', valueInCents: 2_000, date: date(2026, 2, 20), tagId: 'new:food', tagName: 'Alimentação' },
		];
		const forecast = buildFinancialForecast({ ...baseInput, movements: history });

		expect(forecast.months[0].scheduledExpensesInCents).toBe(2_000);
		expect(forecast.months[0].variableExpensesInCents).toBe(5_000);
		expect(forecast.months[0].expensesInCents).toBe(7_000);
		expect(forecast.finalBalanceInCents).toBe(73_000);
		expect(forecast.historicalMonthsUsed).toBe(3);
	});

	it('skips a confirmed monthly cycle and caps an installment plan at its final remainder', () => {
		const templates: FinancialForecastMandatoryTemplate[] = [
			{
				id: 'rent', type: 'expense', name: 'Aluguel', valueInCents: 5_000, categoryId: 'rent', categorySource: 'new',
				dueDay: 5, usesBusinessDays: false, lastCycle: '2026-02', installmentTotal: null,
				installmentTotalValueInCents: null, installmentsCompleted: 0, installmentStartDate: null,
			},
			{
				id: 'device', type: 'expense', name: 'Celular', valueInCents: 3_000, categoryId: 'device', categorySource: 'new',
				dueDay: 20, usesBusinessDays: false, lastCycle: '2026-01', installmentTotal: 2,
				installmentTotalValueInCents: 6_500, installmentsCompleted: 1, installmentStartDate: '2026-01-01',
			},
		];
		const forecast = buildFinancialForecast({ ...baseInput, asOfDate: date(2026, 2, 10), mandatoryTemplates: templates });

		expect(forecast.months.map(month => month.fixedExpensesInCents)).toEqual([3_500, 5_000, 5_000]);
		expect(forecast.months[0].commitments.some(item => item.id === 'mandatory-rent-2026-02')).toBe(false);
		expect(forecast.months[1].commitments.some(item => item.id === 'mandatory-device-2026-03')).toBe(false);
	});

	it('shows credit purchases and investment liquidity without treating them as guaranteed cash', () => {
		const forecast = buildFinancialForecast({
			...baseInput,
			asOfDate: date(2026, 1, 15),
			openingBalanceInCents: 50_000,
			creditCardOutstandingInCents: 7_500,
			movements: [{
				id: 'credit', type: 'expense', name: 'Compra no cartão', valueInCents: 4_000,
				date: date(2026, 1, 20), paymentMethod: 'credit',
			}],
			investments: [{
				id: 'investment', name: 'CDB', currentValueInCents: 80_000,
				date: date(2025, 12, 31), redemptionTerm: '1m',
			}],
		});

		expect(forecast.finalBalanceInCents).toBe(50_000);
		expect(forecast.creditCardOutstandingInCents).toBe(7_500);
		expect(forecast.months[0].expensesInCents).toBe(0);
		expect(forecast.months[0].commitments.map(item => item.kind)).toEqual(expect.arrayContaining(['credit-expense', 'investment-liquidity']));
	});

	it('excludes transfers and cash withdrawals while counting dated investment cash flows', () => {
		const movements: FinancialForecastMovement[] = [
			{ id: 'transfer', type: 'expense', name: 'Transferência', valueInCents: 10_000, date: date(2026, 2, 20), isBankTransfer: true },
			{ id: 'cash', type: 'expense', name: 'Saque', valueInCents: 2_000, date: date(2026, 2, 21), isCashRescue: true },
			{ id: 'deposit', type: 'expense', name: 'Aporte', valueInCents: 5_000, date: date(2026, 2, 22), isInvestmentDeposit: true },
			{ id: 'redemption', type: 'gain', name: 'Resgate', valueInCents: 2_000, date: date(2026, 2, 23), isInvestmentRedemption: true },
		];
		const forecast = buildFinancialForecast({ ...baseInput, movements });

		expect(forecast.months[0].expensesInCents).toBe(5_000);
		expect(forecast.months[0].gainsInCents).toBe(2_000);
		expect(forecast.finalBalanceInCents).toBe(97_000);
	});
});
