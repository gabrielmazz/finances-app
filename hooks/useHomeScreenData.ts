import React from 'react';
import { useIsFocused } from 'expo-router';
import { errorMessage } from '@/application/errors';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { useCreditCardOutstanding } from './useCreditCardOutstanding';
import { canUseRecordPermission, ownerBankScope, scopedRecordId, type BankScope } from '@/domain/banks';
import type { LinkedPermission } from '@/domain/linkedPermissions';
import { civilDate, mandatoryAmount, mandatoryDueMonth, type MandatoryTemplate } from '@/domain/mandatory';
import { summarizeHomeHistory } from '@/domain/homeHistory';
import { CASH_HISTORY_ID, hasAmbiguousMovementIds } from '@/domain/movements';
import { getFirebaseClient } from '@/firebase/client';
import { LOCAL_PROJECT_ID, selectedFinancialProject, usesCanonicalFinance } from '@/firebase/config';
import { readMandatoryPage } from '@/firebase/mandatory';
import { hasCashHistory, readMovementTimeline, type TimelineCursor } from '@/firebase/movements';
import type { HomeInvestmentsData, HomeMovementsData, HomeOverviewData } from '@/types/presentation/home';
import type { MovementRecord } from '@/types/bankMovements';
import type { HomeMandatoryItem } from '@/types/presentation/home-mandatory-schedule';
import { investmentPortfolio } from '@/firebase/investments';
import { useInvestmentHoldings } from './useInvestmentHoldings';
import { resolveMonthlyOccurrence } from '@/utils/businessCalendar';
import { toFinancialCivilDate } from '@/utils/financialCivilDate';
import { getCycleKeyFromDate } from '@/utils/mandatoryExpenses';
import { useRecentMovements } from './useRecentMovements';

function getHomeHistoryRange(today: Date) {
	const year = today.getFullYear(), month = today.getMonth();
	return {
		from: new Date(Math.min(Date.UTC(year, 0, 1), Date.UTC(year, month - 2, 1))),
		monthStart: new Date(Date.UTC(year, month, 1)),
		to: new Date(Date.UTC(year, month, today.getDate() + 1)),
	};
}

async function readHomeMovementRecords(scope: BankScope, banks: string[], from: Date, to: Date, isCurrent: () => boolean) {
	const client = getFirebaseClient();
	const items: MovementRecord[] = [];
	let cursor: TimelineCursor | null = null;
	do {
		const page = await readMovementTimeline(client, scope, null, from, to, cursor, banks, false);
		if (!isCurrent()) return null;
		if (page.issues || page.cashIncomplete) throw Error('movements/incomplete-history');
		items.push(...page.items);
		cursor = page.cursor;
	} while (cursor);
	if (hasAmbiguousMovementIds(items)) throw Error('movements/incomplete-history');
	return items;
}

type HomeHistorySummary = ReturnType<typeof summarizeHomeHistory>;
type HomeMonthHistory = { items: MovementRecord[]; monthly: HomeHistorySummary['monthly'] };

async function readHomeMonth(scope: BankScope, banks: string[], isCurrent: () => boolean): Promise<HomeMonthHistory | null> {
	const today = toFinancialCivilDate(new Date());
	const { monthStart, to } = getHomeHistoryRange(today);
	const items = await readHomeMovementRecords(scope, banks, monthStart, to, isCurrent);
	return items ? { items, monthly: summarizeHomeHistory(items, today).monthly } : null;
}

async function readHomeHistory(scope: BankScope, banks: string[], currentMonthItems: MovementRecord[], isCurrent: () => boolean) {
	const today = toFinancialCivilDate(new Date());
	const { from, monthStart } = getHomeHistoryRange(today);
	const previousItems = await readHomeMovementRecords(scope, banks, from, monthStart, isCurrent);
	if (!previousItems) return null;
	const items = [...previousItems, ...currentMonthItems];
	if (hasAmbiguousMovementIds(items)) throw Error('movements/incomplete-history');
	return summarizeHomeHistory(items, today);
}

function nextMandatory(template: MandatoryTemplate, today: Date, scope: BankScope, canWrite: boolean): HomeMandatoryItem | null {
	if (template.installmentTotal !== null && template.installmentsCompleted >= template.installmentTotal) return null;
	const referenceDate = mandatoryDueMonth(template, today);
	const dueDate = resolveMonthlyOccurrence({ referenceDate, dueDay: template.dueDay, usesBusinessDays: template.usesBusinessDays }).date;
	const permission: LinkedPermission = template.type === 'expense' ? 'expense-cycle-confirm' : 'gain-cycle-confirm';
	const adjustmentPermission: LinkedPermission = template.type === 'expense' ? 'expense-cycle-adjust' : 'gain-cycle-adjust';
	const canRegister = canWrite && canUseRecordPermission(scope, template.id, permission);
	return {
		id: template.id, name: template.name, type: template.type, valueInCents: mandatoryAmount(template, 1), dueDate,
		isOverdue: dueDate < new Date(today.getFullYear(), today.getMonth(), today.getDate()), status: 'pending',
		canRegister,
		canAdjustAmount: canRegister && canUseRecordPermission(scope, template.id, adjustmentPermission),
		registration: {
			tagId: `${template.categorySource}:${template.categoryId}`,
			description: template.description,
			dueDay: template.dueDay,
			usesBusinessDays: template.usesBusinessDays,
		},
		installmentLabel: template.installmentTotal === null ? null : `${template.installmentsCompleted + 1} de ${template.installmentTotal} parcelas`,
	};
}

function currentCycleMandatory(template: MandatoryTemplate, today: Date): HomeMandatoryItem | null {
	const cycle = getCycleKeyFromDate(today);
	if (template.lastCycle !== cycle || !template.lastMovementDate) return null;
	return {
		id: template.lastMovementId ?? `${template.id}-${cycle}`, name: template.name, type: template.type,
		valueInCents: template.lastCycleAmountCents ?? template.lastAmountCents ?? template.valueInCents,
		dueDate: civilDate(template.lastMovementDate), isOverdue: false,
		canRegister: false, canAdjustAmount: false,
		installmentLabel: template.installmentTotal === null ? 'Ciclo mensal' : `${template.installmentsCompleted} de ${template.installmentTotal} parcelas`,
		status: template.type === 'gain' ? 'received' : 'paid',
	};
}

async function readUpcoming(scope: BankScope, canWrite: boolean): Promise<{ items: HomeMandatoryItem[]; incomplete: boolean }> {
	if (scope.owners) {
		const owners = await Promise.all(scope.owners.map(async owner => {
			const result = await readUpcoming(ownerBankScope(scope, owner.id), canWrite);
			return { ...result, items: result.items.map(item => ({ ...item, id: scopedRecordId(owner.id, item.id), name: `${item.name} · ${owner.name}` })) };
		}));
		return {
			items: owners.flatMap(owner => owner.items).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime()),
			incomplete: owners.some(owner => owner.incomplete),
		};
	}
	const client = getFirebaseClient(), today = toFinancialCivilDate(new Date());
	const pages = await Promise.all((['expense', 'gain'] as const).map(async type => {
		const first = await readMandatoryPage(client, scope, type);
		if (!first.next) return first;
		const second = await readMandatoryPage(client, scope, type, first.next);
		return { items: [...first.items, ...second.items], next: second.next };
	}));
	return {
		items: pages.flatMap(page => page.items).flatMap(template => [
			currentCycleMandatory(template, today), nextMandatory(template, today, scope, canWrite),
		].filter((item): item is HomeMandatoryItem => item !== null))
			.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime()),
		incomplete: pages.some(page => page.next !== null),
	};
}

export function useHomeScreenData(_personId?: string | null, shouldLoadHistory = false) {
	const accounts = useBankAccounts();
	const holdings = useInvestmentHoldings();
	const { scope } = accounts;
	const focused = useIsFocused();
	const project = selectedFinancialProject();
	const canonical = usesCanonicalFinance(project);
	const upcomingAvailable = canonical || project === LOCAL_PROJECT_ID;
	const recent = useRecentMovements(scope, accounts.active.items, focused && accounts.active.loaded, accounts.ledgerRevision);
	const [refresh, setRefresh] = React.useState(0);
	const accountIds = canonical ? '[]' : JSON.stringify(accounts.active.items.filter(bank => !bank.blocked).map(bank => bank.id).sort());
	const historyReady = canonical || accounts.active.loaded && accounts.active.complete;
	const creditOutstanding = useCreditCardOutstanding(focused && accounts.active.loaded);
	const historyKey = JSON.stringify([scope?.uid, scope?.kind, scope?.id, accountIds, refresh, accounts.ledgerRevision]);
	const [history, setHistory] = React.useState<{ key: string; value?: HomeHistorySummary; error?: string }>();
	const [monthHistory, setMonthHistory] = React.useState<{ key: string; value?: HomeMonthHistory; error?: string }>();
	const [requestedHistoryKey, setRequestedHistoryKey] = React.useState<string | null>(null);
	const period = history?.key === historyKey ? history : null;
	const monthPeriod = monthHistory?.key === historyKey ? monthHistory : null;
	const historyRequested = shouldLoadHistory || requestedHistoryKey === historyKey;
	const requestHistory = React.useCallback(() => setRequestedHistoryKey(historyKey), [historyKey]);
	React.useEffect(() => {
		if (shouldLoadHistory && requestedHistoryKey !== historyKey) setRequestedHistoryKey(historyKey);
	}, [historyKey, requestedHistoryKey, shouldLoadHistory]);
	React.useEffect(() => {
		if (!focused || !scope || !historyReady) return;
		let active = true;
		void readHomeMonth(scope, JSON.parse(accountIds), () => active).then(value => {
			if (active && value) setMonthHistory({ key: historyKey, value });
		}).catch(() => {
			if (active) setMonthHistory({ key: historyKey, error: 'Não foi possível verificar o histórico financeiro do período.' });
		});
		return () => { active = false; };
	}, [focused, scope, historyKey, historyReady, accountIds]);
	React.useEffect(() => {
		if (!focused || !scope || !historyReady || requestedHistoryKey !== historyKey || period || !monthPeriod) return;
		if (monthPeriod.error || !monthPeriod.value) {
			setHistory({ key: historyKey, error: monthPeriod.error ?? 'Não foi possível verificar o histórico financeiro do período.' });
			return;
		}
		let active = true;
		void readHomeHistory(scope, JSON.parse(accountIds), monthPeriod.value.items, () => active).then(value => {
			if (active && value) setHistory({ key: historyKey, value });
		}).catch(() => {
			if (active) setHistory({ key: historyKey, error: 'Não foi possível verificar o histórico financeiro do período.' });
		});
		return () => { active = false; };
	}, [focused, scope, historyReady, requestedHistoryKey, historyKey, period, monthPeriod, accountIds]);
	const [cashHistoryScope, setCashHistoryScope] = React.useState<BankScope | null>(null);
	const [schedule, setSchedule] = React.useState<{ scope: BankScope; value?: Awaited<ReturnType<typeof readUpcoming>>; error?: string }>();
	React.useEffect(() => {
		if (!scope) {
			setCashHistoryScope(null);
			setSchedule(undefined);
			return;
		}
		if (!focused) return;
		let active = true;
		if (canonical || project === LOCAL_PROJECT_ID) {
			void hasCashHistory(getFirebaseClient(), scope).then(exists => { if (active) setCashHistoryScope(exists ? scope : null); })
				.catch(() => { if (active) setCashHistoryScope(null); });
		}
		if (upcomingAvailable) {
			void readUpcoming(scope, accounts.canWrite).then(value => { if (active) setSchedule({ scope, value }); })
				.catch(error => { if (active) setSchedule({ scope, error: errorMessage(error) }); });
		}
		return () => { active = false; };
	}, [scope, focused, canonical, project, upcomingAvailable, refresh, accounts.canWrite, accounts.ledgerRevision, accounts.mandatoryRevision]);
	const monthly = period?.value?.monthly ?? monthPeriod?.value?.monthly ?? null;
	const mandatory = schedule?.scope === scope ? schedule : null;
	return {
		overview: {
			data: {
				bankBalances: accounts.active.items.map((bank) => ({
					id: bank.id,
					name: bank.name,
					balanceInCents: bank.balanceInCents,
					colorHex: bank.colorHex,
					creditOutstandingInCents: !creditOutstanding.available || creditOutstanding.loading || creditOutstanding.error
						? null : creditOutstanding.invoices[bank.id]?.amountInCents ?? 0,
					source: bank.source,
					institutionKey: bank.institutionKey,
				})),
				cashSummary: scope && cashHistoryScope === scope ? {
					id: CASH_HISTORY_ID, name: 'Transações em dinheiro', balanceInCents: null,
					currentMonthExpensesInCents: monthly?.cashExpenses ?? null, currentMonthGainsInCents: monthly?.cashGains ?? null,
				} : null,
				currentMonthExpensesByBankId: monthly?.expensesByBank ?? {},
				currentMonthGainsByBankId: monthly?.gainsByBank ?? {},
				expenseHistoryLastThreeMonths: period?.value?.months ?? [],
				activityHeatmap: period?.value?.activity ?? { startDate: '', endDate: '', dailyActionCounts: {}, totalActions: 0 },
				upcomingMandatoryItems: mandatory?.value?.items ?? [],
			} as HomeOverviewData,
			loading: accounts.active.loading,
			error: accounts.scopeError || accounts.active.error,
			monthly,
			mandatoryLoading: upcomingAvailable && !!scope && !mandatory,
			mandatoryError: upcomingAvailable ? mandatory?.error ?? null : 'Compromissos indisponíveis nesta versão.',
			mandatoryIncomplete: mandatory?.value?.incomplete ?? false,
			warning: accounts.active.loaded && accounts.active.contextUnverified
				? null
				: accounts.active.loaded && accounts.active.issues > 0
				? 'Alguns registros de contas não puderam ser verificados. Os dados existentes não foram alterados.'
				: accounts.active.loaded && accounts.sharedReadStatus === 'authorized'
					? 'Há acesso compartilhado autorizado que ainda não é consultado nesta versão.'
				: accounts.active.loaded && accounts.sharedReadStatus === 'group-listed'
					? 'Abra Meu perfil para consultar seus vínculos de grupo.'
				: accounts.active.loaded && accounts.sharedReadStatus === 'unverified'
					? 'Não foi possível verificar o acesso compartilhado. As contas pessoais continuam disponíveis para consulta.'
				: accounts.active.loaded && accounts.active.unavailable
					? accounts.active.items.length
						? 'A fonte de contas novas está indisponível nesta versão.'
						: accounts.scope?.kind === 'group'
							? 'Nenhuma conta antiga ativa foi encontrada no grupo atual nesta página. A fonte de contas novas está indisponível nesta versão.'
							: 'Nenhuma conta pessoal antiga ativa foi encontrada nesta página. A fonte de contas novas está indisponível nesta versão.'
					: null,
			historyLoaded: !!period?.value,
			historyLoading: historyRequested && !!scope && (historyReady ? !period && !monthPeriod?.error : accounts.active.loading),
			historyError: historyRequested
				? period?.error ?? monthPeriod?.error ?? (scope && !historyReady && !accounts.active.loading ? 'Não foi possível verificar todas as contas para consultar o histórico.' : null)
				: null,
		},
		movements: {
			data: { timelineMovements: recent.items, bankColorsById: {} } as HomeMovementsData,
			loading: recent.loading,
			error: recent.error,
			cashIncomplete: recent.cashIncomplete,
			incomplete: recent.incomplete || (accounts.active.loaded && !accounts.active.complete),
		},
		investments: {
			data: { portfolio: holdings.portfolio ?? investmentPortfolio([]), projectionStatus: 'confirmed_only' } as HomeInvestmentsData,
			loading: holdings.loading,
			error: holdings.error,
		},
		requestHistory,
		reload: async () => { await accounts.reload(); recent.refresh(); holdings.reload(); setRefresh(value => value + 1); },
	};
}
