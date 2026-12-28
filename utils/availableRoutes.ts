import type { RouteVisibilityKey } from '@/contexts/RouteVisibilityContext';
import { financialLedgerAllowsWrites, investmentWritesEnabled, selectedFinancialProject, usesCanonicalFinance } from '@/firebase/config';

// A preferência local não habilita módulos cuja reconstrução ainda não terminou.
const availableRoutes: ReadonlySet<RouteVisibilityKey> = new Set([
	'homeDashboard', 'addRegisterBank', 'addRegisterTag', 'addRegisterGain', 'addRegisterExpenses', 'bankMovements', 'profile',
	'addUserRelation', 'categoryAnalysis', 'financialForecast',
]);

export function isRebuiltRoute(key: RouteVisibilityKey): boolean {
	if (key === 'bankBalanceAdjustment' || key === 'quickEntries') return financialLedgerAllowsWrites(selectedFinancialProject());
	if (key === 'addFinance') {
		const project = selectedFinancialProject();
		return investmentWritesEnabled(project) || usesCanonicalFinance(project);
	}
	if (key === 'transferScreen' || key === 'addRescue' || key === 'addMandatoryGains' || key === 'addMandatoryExpenses') {
		return financialLedgerAllowsWrites(selectedFinancialProject());
	}
	return availableRoutes.has(key);
}
