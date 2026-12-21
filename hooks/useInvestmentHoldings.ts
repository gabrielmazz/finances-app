import React from 'react';
import { useIsFocused } from 'expo-router';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { getFirebaseClient } from '@/firebase/client';
import { investmentPortfolio, readInvestmentEvents, readInvestmentHoldings, type InvestmentEvent, type InvestmentHolding } from '@/firebase/investments';

import { investmentPeriodStart } from '@/utils/investmentPerformance';
import type { InvestmentPerformancePeriod } from '@/utils/investmentPortfolio';
import { resolveScopedRecord } from '@/domain/banks';
import { investmentWritesEnabled } from '@/firebase/config';

type Data = {
  key: string; scopeKey: string; periodStart: string; holdings: InvestmentHolding[];
  events: InvestmentEvent[]; error: string | null;
};

const emptyHoldings: InvestmentHolding[] = [];
const emptyEvents: InvestmentEvent[] = [];

export function useInvestmentHoldings(period?: InvestmentPerformancePeriod) {
  const { scope, ledgerRevision } = useBankAccounts();
  const focused = useIsFocused();
  const [revision, reload] = React.useReducer(value => value + 1, 0);
  const periodStart = period ? investmentPeriodStart(period) : '';
  const scopeKey = JSON.stringify([scope?.uid, scope?.kind, scope?.id, scope?.owners?.map(owner => owner.id)]);
  const key = JSON.stringify([scopeKey, revision, period, periodStart, period ? 0 : ledgerRevision]);
  const [data, setData] = React.useState<Data | null>(null);
  React.useEffect(() => {
    if (!scope || !focused) return;
    let active = true;
    const client = getFirebaseClient();
    const loadHoldings = () => readInvestmentHoldings(client, scope, () => active);
    // The history collection is read only in builds with confirmed Rules.
    const supportsHistory = !!period && investmentWritesEnabled(client.db.app.options.projectId);
    const loadEvents = () => supportsHistory ? readInvestmentEvents(client, scope, () => active, { from: periodStart })
      : Promise.resolve([]);
    void Promise.all([loadHoldings(), loadEvents()]).then(async ([holdings, events]) => {
      if (!active) return;
      if (supportsHistory) {
        const revisions = new Map<string, number>();
        for (const event of events) revisions.set(event.investmentId, Math.max(revisions.get(event.investmentId) ?? -1, event.sequence));
        // A commit between the two queries may have landed after the events read.
        if (holdings.some(item => item.position.revision >= 0 && item.position.date >= periodStart &&
          (revisions.get(item.id) ?? -1) < item.position.revision)) events = await loadEvents();
      }
      if (active) setData({ key, scopeKey, periodStart, holdings, events, error: null });
    }).catch(() => {
      if (active) setData({ key, scopeKey, periodStart, holdings: [], events: [], error: 'Não foi possível consultar os investimentos deste contexto.' });
    });
    return () => { active = false; };
  }, [scope, focused, key, scopeKey, period, periodStart]);
  const visible = data?.scopeKey === scopeKey ? data : null;
  const items = visible?.holdings ?? emptyHoldings;
  const portfolio = React.useMemo(() => {
    try { return investmentPortfolio(items); } catch { return null; }
  }, [items]);
  const events = React.useMemo(() => {
    if (!visible || visible.periodStart !== periodStart) return emptyEvents;
    const revisions = new Map(visible.holdings.map(item => [item.id, item.position.revision]));
    return visible.events.filter(event => event.sequence <= (revisions.get(event.investmentId) ?? -1));
  }, [visible, periodStart]);
  async function loadPositionHistory(id: string, signal: AbortSignal) {
    if (!scope) throw Error('session/changed');
    const target = resolveScopedRecord(scope, id);
    return readInvestmentEvents(getFirebaseClient(), target.scope, () => !signal.aborted, { investmentId: target.id });
  }
  return { items, events, loadPositionHistory, periodStart, portfolio, loading: !!scope && visible?.key !== key, reload,
    error: (visible?.key === key ? visible.error : null) ?? (portfolio ? null : 'Não foi possível totalizar os saldos dos investimentos.') };
}
