import { applyInvestmentCommand, reverseInvestmentEvent, investmentResult, type InvestmentDetails } from '../domain/investments';
import { applyDailyCdi, investmentCdiBasis, projectInvestmentCdi } from '../utils/investmentCdi';
import { investmentPerformance, investmentPeriodStart } from '../utils/investmentPerformance';
import type { InvestmentEvent } from '../firebase/investments';

const details: InvestmentDetails = {
  name: 'Investimento', assetType: 'fund', redemptionTerm: 'anytime', description: '', cdiPercentageInBasisPoints: 0,
};

it('separates existing capital, cash distributions, net redemption and confirmed position value', () => {
  const first = applyInvestmentCommand(null, { kind: 'opening', details, bankId: 'bank-1', date: '2025-01-02', amount: 10_000, currentValue: 13_000 });
  const dividend = applyInvestmentCommand(first, { kind: 'distribution', amount: 300, fees: 0, date: '2025-01-03' });
  expect(dividend.currentValueInCents).toBe(13_000);
  const redeemed = applyInvestmentCommand(dividend, { kind: 'redemption', amount: 12_650, fees: 350, date: '2025-01-04' });
  expect(investmentResult(redeemed)).toEqual({ gain: 2_950, netApplied: -2_950 });
  expect(() => applyInvestmentCommand(redeemed, { kind: 'valuation', date: '2025-01-03', amount: 0 })).toThrow('out-of-order');
});

it('uses the balance ahead of the selected period and excludes deposits from investment gain', () => {
  const first = applyInvestmentCommand(null, { kind: 'initial-deposit', details, bankId: 'bank', date: '2025-01-02', amount: 10_000 });
  const position = applyInvestmentCommand(first, { kind: 'valuation', date: '2025-05-19', amount: 12_500 });
  const before = { investmentId: 'item', sequence: 0, kind: 'initial-deposit', date: first.date, value: 10_000, contributions: 10_000, redemptions: 0,
    previousDate: null, previousValue: 0, previousContributions: 0, previousRedemptions: 0, amount: 10_000, fees: 0 };
  const events: InvestmentEvent[] = [
    before,
    { ...before, kind: 'valuation', sequence: 1, date: '2025-04-18', value: 11_000, amount: 11_000,
      previousDate: before.date, previousValue: 10_000, previousContributions: 10_000 },
    { ...before, kind: 'valuation', sequence: 2, date: position.date, value: 12_500, amount: 12_500,
      previousDate: '2025-04-18', previousValue: 11_000, previousContributions: 10_000 },
  ];
  const result = investmentPerformance([{ id: 'item', position }], events, investmentPeriodStart('30d', new Date('2025-05-20T12:00:00Z')));
  expect(result.totalGainInCents).toBe(2_500);
  expect(result.periodGainInCents).toBe(1_500);
  expect(result.evolution).toEqual([
    { label: '21/04/2025', projectedValueInCents: 11_000, netAppliedInCents: 10_000 },
    { label: '19/05/2025', projectedValueInCents: 12_500, netAppliedInCents: 10_000 },
  ]);
});

it('compounds the observed daily rates in cents with the contracted CDI fraction', () => {
  expect(applyDailyCdi(100_000, 11_000, ['0.050788', '0.050788', '0.050788'])).toBe(100_168);
  expect(applyDailyCdi(100_000, 10_000, [])).toBe(100_000);
  expect(() => applyDailyCdi(100_000, 10_000, ['invalid'])).toThrow('invalid-cdi-response');
});

it('preserves CDI accrued before an additional deposit', () => {
  const basis = { date: '2025-05-19', value: 100_000, cash: [{ date: '2025-05-20', change: 50_000 }] };
  expect(projectInvestmentCdi(basis, [
    { date: '2025-05-19', rate: '0.050788' },
    { date: '2025-05-20', rate: '0.050788' },
  ], 10_000)).toBe(150_127);
});


it('restores the previous position and CDI basis for an exactly reversed deposit', () => {
  const first = applyInvestmentCommand(null, { kind: 'opening', details, bankId: 'bank', date: '2025-05-19', amount: 10_000, currentValue: 13_000 });
  const deposit = applyInvestmentCommand(first, { kind: 'deposit', amount: 41_501, date: '2025-05-20' });
  const opening: InvestmentEvent = { id: 'opening', investmentId: 'item', sequence: 0, kind: 'opening', date: first.date,
    value: 13_000, contributions: 10_000, redemptions: 0, amount: 10_000, fees: 0,
    previousDate: null, previousValue: 0, previousContributions: 0, previousRedemptions: 0 };
  const original: InvestmentEvent = { ...opening, id: 'deposit', sequence: 1, kind: 'deposit', date: deposit.date, amount: 41_501,
    value: 54_501, contributions: 51_501, previousDate: first.date, previousValue: 13_000, previousContributions: 10_000 };
  const reversed = reverseInvestmentEvent(deposit, { ...original, bankId: 'bank' });
  expect(reversed).toMatchObject({ currentValueInCents: 13_000, contributionsCents: 10_000, revision: 2 });
  const reversal: InvestmentEvent = { ...original, id: 'reversal', reversalOf: original.id, sequence: 2, kind: 'valuation',
    amount: 13_000, value: 13_000, contributions: 10_000, previousDate: deposit.date, previousValue: 54_501, previousContributions: 51_501 };
  expect(investmentCdiBasis(reversed, [opening, original, reversal])).toEqual({ date: first.date, value: 13_000, cash: [] });
  expect(investmentPerformance([{ id: 'item', position: reversed }], [opening, original, reversal], '').totalGainInCents).toBe(3000);
  expect(() => reverseInvestmentEvent(reversed, { ...original, bankId: 'bank' })).toThrow('reversal-unavailable');
  expect(() => reverseInvestmentEvent(reversed, { ...reversal, bankId: 'bank' })).toThrow('reversal-unavailable');
});
