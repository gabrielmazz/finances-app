import React from 'react';
import { useIsFocused } from 'expo-router';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { getFirebaseClient } from '@/firebase/client';
import { investmentPortfolio, readInvestmentHoldings, type InvestmentHolding } from '@/firebase/investments';

type Data = { key: string; holdings: InvestmentHolding[]; error: string | null };

export function useInvestmentHoldings() {
  const { scope } = useBankAccounts();
  const focused = useIsFocused();
  const [revision, reload] = React.useReducer(value => value + 1, 0);
  const key = JSON.stringify([scope?.uid, scope?.kind, scope?.id, revision]);
  const [data, setData] = React.useState<Data | null>(null);
  React.useEffect(() => {
    if (!scope || !focused) return;
    let active = true;
    void readInvestmentHoldings(getFirebaseClient(), scope, () => active).then(holdings => {
      if (active) setData({ key, holdings, error: null });
    }).catch(() => {
      if (active) setData({ key, holdings: [], error: 'Não foi possível consultar os investimentos deste contexto.' });
    });
    return () => { active = false; };
  }, [scope, focused, key]);
  const visible = data?.key === key ? data : null;
  const items = visible?.holdings ?? [];
  const portfolio = React.useMemo(() => {
    try { return investmentPortfolio(items); } catch { return null; }
  }, [items]);
  return { items, portfolio, loading: !!scope && !visible, reload,
    error: visible?.error ?? (portfolio ? null : 'Não foi possível totalizar os saldos dos investimentos.') };
}
