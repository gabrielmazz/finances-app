import React from 'react';
import { resolveScopedRecord } from '@/domain/banks';
import { useMovementBanks } from './useMovementOptions';

export function useInvestmentBankOptions(selectedBankId: string | null) {
  const { accounts, banks, writable, optionsError } = useMovementBanks();
  const { scope, active } = accounts;
  const ownBanks = React.useMemo(() => scope?.kind === 'personal'
    ? banks.filter(bank => resolveScopedRecord(scope, bank.id).scope.id === scope.uid) : [], [banks, scope]);
  return {
    banks: ownBanks, isLoadingBanks: active.loading && !active.items.length,
    originBalanceInCents: writable.find(bank => bank.id === selectedBankId)?.balanceInCents ?? null,
    isLoadingBankBalance: active.loading && !!selectedBankId,
    reload: accounts.reload, loadMore: () => accounts.load('active', true),
    hasMore: active.loaded && !active.complete, error: optionsError, banksError: optionsError,
  };
}
