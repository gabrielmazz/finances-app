import { civilDateKey, financialDateKey } from '@/utils/financialCivilDate';
import { useMovementBanks } from './useMovementOptions';

export function useRescueFormData(accountId: string | null, date: Date | null, operation: 'withdrawal' | 'deposit' = 'withdrawal', destinationAccountId: string | null = null) {
	const { accounts, writable, optionsError: error } = useMovementBanks(operation === 'deposit' ? 'transfers' : 'withdrawals');
	const { active } = accounts;
	const hasMore = !active.complete;
	const eligibleSourceAccounts = operation === 'deposit' ? writable.filter(bank => bank.accountType === 'cash') : writable;
	const eligibleDestinationAccounts = operation === 'deposit' ? writable.filter(bank => bank.accountType !== 'cash') : [];
	const bank = eligibleSourceAccounts.find(account => account.id === accountId);
	const destination = eligibleDestinationAccounts.find(account => account.id === destinationAccountId);
	return {
		mayAlreadyBeIncluded: !!(date && bank?.referenceAt && civilDateKey(date) <= financialDateKey(bank.referenceAt)),
		personId: accounts.scope?.uid ?? null,
		banks: eligibleSourceAccounts.map(account => ({ id: account.id, name: account.name, iconKey: account.institutionKey, colorHex: account.colorHex })),
		destinationBanks: eligibleDestinationAccounts.map(account => ({ id: account.id, name: account.name, iconKey: account.institutionKey, colorHex: account.colorHex })),
		isLoadingBanks: active.loading,
		banksError: error,
		error,
		reload: accounts.reload,
		hasMore,
		loadMore: () => accounts.load('active', true),
		currentBankBalanceInCents: bank?.balanceInCents ?? null,
		isLoadingBankBalance: active.loading && !!accountId,
		needsBank: accounts.canWrite && active.loaded && !active.loading && !hasMore && !eligibleSourceAccounts.length,
		destinationBalanceInCents: destination?.balanceInCents ?? null,
		isLoadingDestinationBalance: active.loading && !!destinationAccountId,
	};
}
