import React from 'react';
import { useFocusEffect } from 'expo-router';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { summarizeCategoryAnalysis } from '@/domain/categoryAnalysis';
import { hasAmbiguousMovementIds } from '@/domain/movements';
import { getFirebaseClient } from '@/firebase/client';
import { LOCAL_PROJECT_ID, selectedFinancialProject, usesCanonicalFinance } from '@/firebase/config';
import { readMovementTimeline, type TimelineCursor } from '@/firebase/movements';
import { getCategoryAnalysisRangeError, getDefaultCategoryAnalysisRange } from '@/utils/categoryAnalysis';
import { civilDateKey, toFinancialCivilDate } from '@/utils/financialCivilDate';
import type { CategoryAnalysisData } from '@/types/presentation/category-analysis';
import type { MovementRecord } from '@/types/bankMovements';

type ReadState = { key: string; analysis: CategoryAnalysisData | null; isLoading: boolean; isRefreshing: boolean; errorMessage: string | null };

export function useCategoryAnalysisData(_personId: string | null) {
  const accounts = useBankAccounts();
  const { scope } = accounts;
  const today = toFinancialCivilDate(new Date());
  const [range, setRange] = React.useState(() => getDefaultCategoryAnalysisRange(today));
  const rangeError = getCategoryAnalysisRangeError(range, today);
  const project = selectedFinancialProject();
  const ready = !!scope && !rangeError && (usesCanonicalFinance(project) || project === LOCAL_PROJECT_ID && accounts.active.loaded);
  const requestKey = JSON.stringify([scope?.uid, scope?.kind, scope?.id, range.startDate.getTime(), range.endDate.getTime(), accounts.ledgerRevision, ready]);
  const request = React.useRef(0);
  const empty: ReadState = { key: requestKey, analysis: null, isLoading: ready, isRefreshing: false, errorMessage: accounts.scopeError ?? accounts.active.error };
  const [state, setState] = React.useState<ReadState>(empty);
  const loadAnalysis = React.useCallback(async (asRefresh = false) => {
    if (!ready || !scope) return;
    const token = ++request.current;
    setState({ key: requestKey, analysis: null, isLoading: !asRefresh, isRefreshing: asRefresh, errorMessage: null });
    try {
      const client = getFirebaseClient(), generatedAt = new Date();
      const current = toFinancialCivilDate(generatedAt);
      const periods = [
        [civilDateKey(range.startDate), civilDateKey(range.endDate) + 86400000],
        [Date.UTC(current.getFullYear(), current.getMonth(), 1), civilDateKey(current) + 86400000],
      ];
      if (project === LOCAL_PROJECT_ID && !accounts.active.complete) throw Error('movements/incomplete-history');
      const bankIds = accounts.active.items.filter(bank => !bank.blocked).map(bank => bank.id);
      const movements: MovementRecord[] = [];
      for (const [from, to] of periods) {
        let cursor: TimelineCursor | null = null;
        do {
          const page = await readMovementTimeline(client, scope, null, new Date(from), new Date(to), cursor, bankIds);
          if (request.current !== token) return;
          if (page.issues || page.cashIncomplete) throw Error('movements/incomplete-history');
          movements.push(...page.items);
          cursor = page.cursor;
        } while (cursor);
      }
      if (hasAmbiguousMovementIds(movements)) throw Error('movements/incomplete-history');
      setState({ key: requestKey, analysis: summarizeCategoryAnalysis(movements, accounts.active.items, range, generatedAt),
        isLoading: false, isRefreshing: false, errorMessage: null });
    } catch {
      if (request.current === token) setState({ key: requestKey, analysis: null, isLoading: false, isRefreshing: false,
        errorMessage: 'Não foi possível verificar o histórico por categoria. Confira o período e tente novamente.' });
    }
  }, [ready, requestKey, scope, range, project, accounts.active.complete, accounts.active.items]);
  useFocusEffect(React.useCallback(() => {
    void loadAnalysis();
    return () => { request.current++; };
  }, [loadAnalysis]));
  const visible = state.key === requestKey ? state : empty;
  return { ...visible, isReady: !!visible.analysis, loadAnalysis, range, rangeError, requestKey,
    setStartDate: (date: Date) => setRange(current => ({ ...current, startDate: date })),
    setEndDate: (date: Date) => setRange(current => ({ ...current, endDate: date })),
  };
}
