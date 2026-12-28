import React from 'react';
import { useIsFocused } from 'expo-router';
import { errorMessage } from '@/application/errors';
import type { BankScope } from '@/domain/banks';
import { hasAmbiguousMovementIds } from '@/domain/movements';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { getFirebaseClient } from '@/firebase/client';
import { readInvestmentEvents, readInvestmentHoldings } from '@/firebase/investments';
import { readMandatoryList } from '@/firebase/mandatory';
import { readCreditCardOutstandingByAccount, readMovementTimeline, type TimelineCursor } from '@/firebase/movements';
import { creditInvoiceReadsEnabled, selectedFinancialProject } from '@/firebase/config';
import { toFinancialCivilDate } from '@/utils/financialCivilDate';
import {
	buildFinancialForecast,
	type FinancialForecastData,
	type FinancialForecastPeriod,
} from '@/utils/financialForecast';
import type { MovementRecord } from '@/types/bankMovements';

type ReadState = {
	key: string;
	forecast: FinancialForecastData | null;
	isLoading: boolean;
	isRefreshing: boolean;
	errorMessage: string | null;
};

const messageForForecastError = (error: unknown) => {
	const rawCode = error && typeof error === 'object' && 'code' in error
		? String(error.code)
		: error instanceof Error ? error.message : '';
	if (rawCode.includes('incomplete-history') || rawCode.includes('incompatible'))
		return 'Não foi possível verificar todo o histórico financeiro. Atualize os dados e tente novamente.';
	return errorMessage(error) || 'Não foi possível carregar a previsão financeira. Tente novamente.';
};

const sumSafeCents = (values: number[]) => {
	const total = values.reduce((sum, value) => sum + BigInt(value), 0n);
	if (total > BigInt(Number.MAX_SAFE_INTEGER) || total < BigInt(Number.MIN_SAFE_INTEGER))
		throw new Error('O saldo total excede o limite de centavos seguros.');
	return Number(total);
};

async function readAllForecastMovements(
	scope: BankScope,
	accountIds: string[],
	from: Date,
	to: Date,
	isCurrent: () => boolean,
) {
	if (!accountIds.length) return [];
	const client = getFirebaseClient();
	const items: MovementRecord[] = [];
	let cursor: TimelineCursor | null = null;
	do {
		const page = await readMovementTimeline(client, scope, null, from, to, cursor, accountIds, true);
		if (!isCurrent()) return null;
		if (page.issues || page.cashIncomplete) throw new Error('movements/incomplete-history');
		items.push(...page.items);
		cursor = page.cursor;
	} while (cursor);
	if (hasAmbiguousMovementIds(items)) throw new Error('movements/incomplete-history');
	return items.filter((item): item is MovementRecord & { date: Date } => item.date instanceof Date && Number.isFinite(item.date.getTime()));
}

export function useFinancialForecastData(personId: string | null, periodInMonths: FinancialForecastPeriod) {
	const accounts = useBankAccounts();
	const focused = useIsFocused();
	const { scope } = accounts;
	const accountDigest = JSON.stringify(accounts.active.items.map(bank => [bank.id, bank.balanceInCents, bank.revision, bank.issue, bank.blocked]));
	const scopeDigest = JSON.stringify([scope?.uid, scope?.kind, scope?.id, scope?.owners?.map(owner => [owner.id, owner.permissions])]);
	const requestKey = JSON.stringify([personId, scopeDigest, periodInMonths, accounts.ledgerRevision, accounts.mandatoryRevision,
		accounts.active.complete, accounts.active.issues, accounts.active.unavailable, accounts.active.contextUnverified, accountDigest]);
	const creditCardReadsEnabled = creditInvoiceReadsEnabled(selectedFinancialProject());
	const generation = React.useRef(0);
	const stateRef = React.useRef<ReadState | null>(null);
	const initialState: ReadState = { key: requestKey, forecast: null, isLoading: Boolean(personId && focused), isRefreshing: false, errorMessage: null };
	const [state, setState] = React.useState<ReadState>(initialState);
	stateRef.current = state;

	React.useEffect(() => {
		if (!focused || !scope || accounts.active.loading || accounts.active.error || accounts.active.issues) return;
		if (!accounts.active.loaded) void accounts.load('active');
		else if (!accounts.active.complete) void accounts.load('active', true);
	}, [focused, scope, accounts.active.loading, accounts.active.loaded, accounts.active.complete, accounts.active.error,
		accounts.active.issues, accounts.load]);

	const loadForecast = React.useCallback(async (asRefresh = false) => {
		const requestGeneration = ++generation.current;
		const isCurrent = () => requestGeneration === generation.current && getFirebaseClient().auth.currentUser?.uid === scope?.uid;
		const previousForecast = stateRef.current?.key === requestKey ? stateRef.current.forecast : null;
		setState({ key: requestKey, forecast: asRefresh ? previousForecast : null,
			isLoading: !asRefresh, isRefreshing: asRefresh, errorMessage: null });

		if (!personId || !scope || personId !== scope.uid) {
			setState({ key: requestKey, forecast: null, isLoading: false, isRefreshing: false,
				errorMessage: 'Não foi possível confirmar a sessão financeira atual.' });
			return;
		}
		if (asRefresh && !accounts.active.unavailable && !accounts.active.contextUnverified &&
			(accounts.active.error || accounts.active.issues)) {
			await accounts.reload();
			return;
		}
		if (accounts.active.error) {
			setState({ key: requestKey, forecast: null, isLoading: false, isRefreshing: false,
				errorMessage: accounts.active.error });
			return;
		}
		if (!accounts.active.loaded || accounts.active.loading || !accounts.active.complete) {
			setState({ key: requestKey, forecast: null, isLoading: true, isRefreshing: false, errorMessage: null });
			return;
		}
		if (accounts.active.error || accounts.active.issues) {
			setState({ key: requestKey, forecast: null, isLoading: false, isRefreshing: false,
				errorMessage: accounts.active.error || 'Uma ou mais contas não puderam ser verificadas. A previsão aguarda a revisão desses registros.' });
			return;
		}

		try {
			const activeBanks = accounts.active.items.filter(bank => bank.status === 'active');
			const verifiedBanks = activeBanks.filter(bank => !bank.blocked && !bank.issue && bank.balanceInCents !== null);
			const unverifiedAccountNames = activeBanks.filter(bank => bank.blocked || bank.issue || bank.balanceInCents === null)
				.map(bank => bank.name.trim()).filter(Boolean);
			const openingBalanceInCents = sumSafeCents(verifiedBanks.map(bank => bank.balanceInCents!));
			const today = toFinancialCivilDate(new Date());
			const from = new Date(Date.UTC(today.getFullYear(), today.getMonth() - 3, 1));
			const to = new Date(Date.UTC(today.getFullYear(), today.getMonth() + periodInMonths, 1));
			const client = getFirebaseClient();
			const accountIds = verifiedBanks.map(bank => bank.id);

			const [movements, expenses, gains, holdings, investmentEvents, creditCardOutstanding] = await Promise.all([
				readAllForecastMovements(scope, accountIds, from, to, isCurrent),
				readMandatoryList(client, scope, 'expense', isCurrent),
				readMandatoryList(client, scope, 'gain', isCurrent),
				readInvestmentHoldings(client, scope, isCurrent),
				readInvestmentEvents(client, scope, isCurrent),
				creditCardReadsEnabled
					? readCreditCardOutstandingByAccount(client, scope).then(value => ({ value, failed: false })).catch(() => ({ value: null, failed: true }))
					: Promise.resolve({ value: null, failed: false }),
			]);
			if (!isCurrent()) return;
			if (!movements || expenses === null || gains === null) throw new Error('session/changed');

			const eventDateByInvestment = new Map<string, Date>();
			for (const event of investmentEvents) {
				if (event.kind !== 'opening' && event.kind !== 'initial-deposit') continue;
				const date = new Date(`${event.date}T12:00:00`);
				const current = eventDateByInvestment.get(event.investmentId);
				if (!current || date < current) eventDateByInvestment.set(event.investmentId, date);
			}

			const templateItems = [...expenses, ...gains].map(template => ({
				id: template.id,
				type: template.type,
				name: template.name,
				paymentMethod: template.paymentMethod,
				valueInCents: template.valueInCents,
				categoryId: template.categoryId,
				categorySource: template.categorySource,
				dueDay: template.dueDay,
				usesBusinessDays: template.usesBusinessDays,
				lastCycle: template.lastCycle,
				installmentTotal: template.installmentTotal,
				installmentTotalValueInCents: template.installmentTotalValueInCents,
				installmentsCompleted: template.installmentsCompleted,
				installmentStartDate: template.installmentStartDate,
				tagName: null,
			}));
			const forecastInvestments = holdings.filter(holding => !holding.archived).map(holding => ({
				id: holding.id,
				name: holding.name,
				currentValueInCents: holding.currentBaseValueInCents,
				date: eventDateByInvestment.get(holding.id) ?? null,
				redemptionTerm: holding.position.redemptionTerm,
			}));
			const creditCardOutstandingInCents = creditCardOutstanding.value
				? sumSafeCents(Object.values(creditCardOutstanding.value).map(invoice => invoice.amountInCents))
				: null;
			const forecast = buildFinancialForecast({
				asOfDate: today,
				periodInMonths,
				openingBalanceInCents,
				accountCount: activeBanks.length,
				accountListIncomplete: accounts.active.unavailable || accounts.active.contextUnverified,
				unverifiedAccountNames,
				creditCardOutstandingInCents,
				creditCardOutstandingError: creditCardOutstanding.failed,
				movements: movements.map(movement => ({
					id: movement.id,
					type: movement.type,
					name: movement.name,
					valueInCents: movement.valueInCents,
					date: movement.date,
					tagId: movement.tagId,
					tagName: movement.tagName,
					paymentMethod: movement.paymentMethod,
					isFromMandatory: movement.isFromMandatory,
					recurringTemplateId: movement.recurringTemplateId,
					isBankTransfer: movement.isBankTransfer,
					isCashRescue: movement.isCashRescue,
					isCreditCardPayment: movement.isCreditCardPayment,
					isInvestmentDeposit: movement.isInvestmentDeposit,
					isInvestmentRedemption: movement.isInvestmentRedemption,
					isFinanceInvestment: movement.isFinanceInvestment,
					isFinanceInvestmentSync: movement.isFinanceInvestmentSync,
					isBalanceAdjustment: movement.isBalanceAdjustment,
				})),
				mandatoryTemplates: templateItems,
				investments: forecastInvestments,
			});
			if (isCurrent()) setState({ key: requestKey, forecast, isLoading: false, isRefreshing: false, errorMessage: null });
		} catch (error) {
			if (isCurrent()) setState({ key: requestKey, forecast: null, isLoading: false, isRefreshing: false,
				errorMessage: messageForForecastError(error) });
		}
	}, [personId, scope, requestKey, periodInMonths, accounts.active, accounts.reload, creditCardReadsEnabled]);

	React.useEffect(() => {
		if (!focused) return;
		void loadForecast();
		return () => { generation.current++; };
	}, [focused, loadForecast]);

	const current = state.key === requestKey ? state : initialState;
	return { ...current, canRetry: !accounts.active.error && !accounts.active.issues, loadForecast };
}
