import type { InvestmentPosition } from '../domain/investments';
import type { InvestmentEvent } from '../firebase/investments';
import { validCents } from '../domain/money';
import { financialDateKey } from './financialCivilDate';
import { investmentDateFromInput } from './investmentPortfolio';

const FACTOR_SCALE = 10n ** 16n;
const DAILY_RATE_TO_FACTOR = 10n ** 4n;
const FINAL_FACTOR_SCALE = 10n ** 8n;
type DailyCdi = { date: string; rate: string };
const asBrazilianDate = (value: string) => value.split('-').reverse().join('/');

function dailyRateUnits(value: string) {
  const match = /^(\d{1,2})(?:\.(\d{1,6}))?$/.exec(value);
  if (!match) throw Error('investments/invalid-cdi-response');
  return BigInt(match[1]) * 1_000_000n + BigInt((match[2] ?? '').padEnd(6, '0'));
}

// SGS reports percent per day to six decimal places. B3 truncates the
// product at 16 places and rounds the final factor to eight places.
function dailyCdiFactor(rate: string, basisPoints: bigint) {
  return FACTOR_SCALE + dailyRateUnits(rate) * basisPoints * DAILY_RATE_TO_FACTOR;
}

export function applyDailyCdi(balance: number, contractedBasisPoints: number, rates: string[]) {
  if (!validCents(balance) || balance < 0 || !Number.isInteger(contractedBasisPoints) ||
      contractedBasisPoints < 0 || contractedBasisPoints > 100_000) throw Error('investments/invalid-details');
  let product = FACTOR_SCALE;
  const fraction = BigInt(contractedBasisPoints);
  for (const rate of rates) product = product * dailyCdiFactor(rate, fraction) / FACTOR_SCALE;
  const roundedFactor = (product + FINAL_FACTOR_SCALE / 2n) / FINAL_FACTOR_SCALE;
  const cents = Number((BigInt(balance) * roundedFactor + FINAL_FACTOR_SCALE / 2n) / FINAL_FACTOR_SCALE);
  if (!validCents(cents)) throw Error('investments/amount-limit');
  return cents;
}

export function investmentCdiBasis(position: InvestmentPosition, events: InvestmentEvent[]) {
  const recorded = events.filter(event => event.sequence <= position.revision).sort((a, b) => a.sequence - b.sequence);
  if (position.revision >= 0 && recorded.at(-1)?.sequence !== position.revision) throw Error('investments/conflict');
  // A reversal is stored as a valuation for compatibility with earlier
  // builds, but it is not a new confirmed CDI baseline. Remove both legs.
  const reversedIds = new Set(recorded.flatMap(event => event.reversalOf ? [event.reversalOf] : []));
  const history = recorded.filter(event => !event.reversalOf && (!event.id || !reversedIds.has(event.id)));
  const confirmed = history.findLastIndex(event => ['opening', 'initial-deposit', 'valuation'].includes(event.kind));
  const baseline = history[confirmed];
  const first = history[0];
  return {
    date: baseline?.date ?? first?.previousDate ?? position.date,
    value: baseline?.value ?? (first?.previousDate ? first.previousValue : position.currentValueInCents),
    cash: history.slice(confirmed + 1).filter(event => event.kind === 'deposit' || event.kind === 'redemption')
      .map(event => ({ date: event.date, change: event.value - event.previousValue })),
  };
}

export function projectInvestmentCdi(basis: ReturnType<typeof investmentCdiBasis>, rates: DailyCdi[], basisPoints: number) {
  if (!basis.cash.length) return applyDailyCdi(basis.value, basisPoints, rates.map(({ rate }) => rate));
  let value = BigInt(basis.value) * FACTOR_SCALE, rateIndex = 0;
  const fraction = BigInt(basisPoints);
  const applyUntil = (end?: string) => {
    while (rateIndex < rates.length && (!end || rates[rateIndex].date < end)) {
      value = value * dailyCdiFactor(rates[rateIndex].rate, fraction) / FACTOR_SCALE;
      rateIndex++;
    }
  };
  for (const flow of basis.cash) {
    applyUntil(flow.date);
    value += BigInt(flow.change) * FACTOR_SCALE;
  }
  applyUntil();
  const cents = Number((value + FACTOR_SCALE / 2n) / FACTOR_SCALE);
  if (!validCents(cents) || cents < 0) throw Error('investments/amount-limit');
  return cents;
}

export async function readDailyCdi(start: string, signal: AbortSignal, now = new Date()): Promise<DailyCdi[]> {
  const yesterday = new Date(financialDateKey(now) - 86_400_000).toISOString().slice(0, 10);
  if (start > yesterday) return [];
  const entries = new Map<string, string>();
  let first = start;
  while (first <= yesterday) {
    const end = new Date(first + 'T00:00:00Z');
    end.setUTCFullYear(end.getUTCFullYear() + 9);
    const last = end.toISOString().slice(0, 10);
    const params = new URLSearchParams({ formato: 'json', dataInicial: asBrazilianDate(first), dataFinal: asBrazilianDate(last < yesterday ? last : yesterday) });
    const response = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?${params}`, { signal });
    const payload = await response.json();
    const empty = response.status === 404 && typeof payload?.erro?.detail === 'string' &&
      payload.erro.detail.endsWith('Value(s) not found');
    if (!empty && !response.ok) throw Error('investments/cdi-unavailable');
    if (!empty && !Array.isArray(payload)) throw Error('investments/invalid-cdi-response');
    for (const record of empty ? [] : payload) {
      const date = investmentDateFromInput(typeof record?.data === 'string' ? record.data : '');
      if (!date || date < first || date > last || date > yesterday || typeof record?.valor !== 'string' || entries.has(date))
        throw Error('investments/invalid-cdi-response');
      entries.set(date, record.valor);
    }
    end.setUTCDate(end.getUTCDate() + 1);
    first = end.toISOString().slice(0, 10);
  }
  return [...entries].sort(([left], [right]) => left.localeCompare(right)).map(([date, rate]) => ({ date, rate }));
}
