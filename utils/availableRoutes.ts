import type { RouteVisibilityKey } from '@/contexts/RouteVisibilityContext';
import { financialLedgerAllowsWrites, investmentWritesEnabled, LOCAL_PROJECT_ID, selectedFinancialProject, usesCanonicalFinance } from '@/firebase/config';

// A preferência local não habilita módulos cuja reconstrução ainda não terminou.
const availableRoutes: ReadonlySet<RouteVisibilityKey> = new Set([
	'homeDashboard', 'addRegisterBank', 'addRegisterTag', 'addRegisterGain', 'addRegisterExpenses', 'bankMovements', 'profile',
	'addUserRelation', 'categoryAnalysis',
]);

export function isRebuiltRoute(key: RouteVisibilityKey): boolean {
	if (key === 'bankBalanceAdjustment') return selectedFinancialProject() === LOCAL_PROJECT_ID;
	if (key === 'addFinance') {
		const project = selectedFinancialProject();
		return investmentWritesEnabled(project) || usesCanonicalFinance(project);
	}
	if (key === 'transferScreen' || key === 'addRescue' || key === 'addMandatoryGains' || key === 'addMandatoryExpenses') {
		return financialLedgerAllowsWrites(selectedFinancialProject());
	}
	return availableRoutes.has(key);
}
