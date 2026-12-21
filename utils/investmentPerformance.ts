import { investmentResult, type InvestmentPosition } from '../domain/investments';
import { sumCents } from '../domain/money';
import type { InvestmentEvent } from '../firebase/investments';
import { financialDateKey } from './financialCivilDate';
import type { InvestmentPerformancePeriod } from './investmentPortfolio';

type Snapshot = Pick<InvestmentPosition, 'date' | 'currentValueInCents' | 'contributionsCents' | 'redemptionsCents'>;
type Item = { id: string; position: InvestmentPosition; legacy?: boolean };

export function investmentPeriodStart(period: InvestmentPerformancePeriod, now = new Date()) {
  const cutoff = new Date(financialDateKey(now));
  if (period === '30d') cutoff.setUTCDate(cutoff.getUTCDate() - 29);
  else if (period !== 'all') {
    const day = cutoff.getUTCDate();
    cutoff.setUTCDate(1);
    cutoff.setUTCMonth(cutoff.getUTCMonth() - (period === '6m' ? 6 : 12));
    const lastDay = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0)).getUTCDate();
    cutoff.setUTCDate(Math.min(day, lastDay));
  }
  return period === 'all' ? '' : cutoff.toISOString().slice(0, 10);
}

export function investmentPerformance(items: Item[], events: InvestmentEvent[], start: string) {
  const byInvestment = new Map<string, InvestmentEvent[]>();
  for (const event of events) {
    const history = byInvestment.get(event.investmentId) ?? [];
    history.push(event);
    byInvestment.set(event.investmentId, history);
  }
  const changes = new Map<string, { value: number; applied: number }>();
  function track(previous: Snapshot | null, current: Snapshot) {
    const { netApplied } = investmentResult(current);
    const oldApplied = previous ? investmentResult(previous).netApplied : 0;
    const date = current.date < start ? start : current.date;
    const change = changes.get(date) ?? { value: 0, applied: 0 };
    change.value = sumCents([change.value, current.currentValueInCents, -(previous?.currentValueInCents ?? 0)]);
    change.applied = sumCents([change.applied, netApplied, -oldApplied]);
    changes.set(date, change);
  }
  const results = items.map(({ id, position, legacy }) => {
    const history = (byInvestment.get(id) ?? []).sort((a, b) => a.sequence - b.sequence);
    const oldest = history[0];
    let previous: Snapshot | null = oldest?.previousDate ? {
      date: oldest.previousDate, currentValueInCents: oldest.previousValue,
      contributionsCents: oldest.previousContributions, redemptionsCents: oldest.previousRedemptions,
    } : null;
    let baseline = previous;
    if (previous) track(null, previous);
    for (const event of history) {
      const snapshot: Snapshot = { date: event.date, currentValueInCents: event.value,
        contributionsCents: event.contributions, redemptionsCents: event.redemptions };
      track(previous, snapshot);
      if (snapshot.date < start) baseline = snapshot;
      previous = snapshot;
    }
    if (!previous) track(null, position);
    const { netApplied, gain } = investmentResult(position);
    const periodGain = legacy ? null : !start ? gain : history.length || position.date < start
      ? sumCents([gain, -(baseline ? investmentResult(baseline).gain : 0)]) : null;
    return { id, gain: legacy ? null : gain, netApplied: legacy ? null : netApplied, periodGain, history };
  });
  let value = 0;
  let applied = 0;
  const evolution = [...changes].sort(([left], [right]) => left.localeCompare(right)).map(([date, delta]) => {
    value = sumCents([value, delta.value]);
    applied = sumCents([applied, delta.applied]);
    return { label: date.split('-').reverse().join('/'), projectedValueInCents: value, netAppliedInCents: applied };
  });
  return {
    results: Object.fromEntries(results.map(result => [result.id, result])),
    evolution,
    projectedValueInCents: sumCents(items.filter(item => item.position.status === 'active').map(item => item.position.currentValueInCents)),
    totalGainInCents: results.every(item => item.gain !== null) ? sumCents(results.map(item => item.gain ?? 0)) : null,
    netAppliedInCents: results.every(item => item.netApplied !== null) ? sumCents(results.map(item => item.netApplied ?? 0)) : null,
    periodGainInCents: results.every(item => item.periodGain !== null) ? sumCents(results.map(item => item.periodGain ?? 0)) : null,
  };
}
