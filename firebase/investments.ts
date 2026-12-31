import { collection, doc, documentId, getDocsFromServer, limit, orderBy, query, startAfter, Timestamp, where, type QueryDocumentSnapshot, type DocumentData } from 'firebase/firestore';
import { bankContextKey, requireBankReadEnvironment } from './banks';
import type { AccountClient } from './profiles';
import { ownerBankScope, scopedRecordId, validId, type BankScope } from '../domain/banks';
import { sumCents, validCents } from '../domain/money';
import { investmentResult, validateInvestmentDetails, type InvestmentPosition } from '../domain/investments';
import { financialDateKey } from '../utils/financialCivilDate';
import { movementDate } from '../domain/movements';
import type { HomeInvestmentItem, HomeInvestmentPortfolio } from '../types/presentation/home';

export type InvestmentHolding = HomeInvestmentItem & {
  archived: boolean; position: InvestmentPosition; ownerId: string; legacy: boolean;
};

export function investmentRef(client: AccountClient, scope: BankScope, id: string) {
  if (!validId(id)) throw Error('investments/invalid-id');
  return doc(client.db, 'financialContexts', bankContextKey(scope), 'investments', id);
}

export function investmentEvents(client: AccountClient, scope: BankScope) {
  return collection(client.db, 'financialContexts', bankContextKey(scope), 'investmentEvents');
}

export function parseInvestmentPosition(data: DocumentData, scope: BankScope): InvestmentPosition {
  const { name, bankId, initialValueInCents, currentValueInCents, valuationAt, status, schemaVersion } = data;
  const instant = valuationAt?.toDate?.();
  if (![1, 2].includes(schemaVersion) || data.scopeKind !== 'personal' || data.scopeId !== scope.id ||
      !validId(bankId) || !validCents(initialValueInCents) || initialValueInCents < 0 ||
      !validCents(currentValueInCents) || currentValueInCents < 0 ||
      !['active', 'archived'].includes(status) || !(instant instanceof Date) || !Number.isFinite(instant.getTime()))
    throw Error('investments/incompatible');
  const legacy = schemaVersion === 1;
  const date = (legacy ? new Date(financialDateKey(instant)) : instant).toISOString().slice(0, 10);
  if (legacy) return legacyPosition(date);
  movementDate(date, Number.POSITIVE_INFINITY);
  const { contributionsCents, redemptionsCents, revision } = data;
  if (![contributionsCents, redemptionsCents].every(value => validCents(value) && value >= 0) ||
      contributionsCents < initialValueInCents || !Number.isSafeInteger(revision) || revision < 0)
    throw Error('investments/incompatible');
  return { ...validateInvestmentDetails({ name, assetType: data.assetType, redemptionTerm: data.redemptionTerm,
    description: data.description, cdiPercentageInBasisPoints: data.cdiPercentageInBasisPoints }),
    bankId, initialValueInCents, currentValueInCents, contributionsCents, redemptionsCents, date, status, revision };

  function legacyPosition(date: string): InvestmentPosition {
    return { ...validateInvestmentDetails({ name, assetType: 'other', redemptionTerm: 'anytime', description: '', cdiPercentageInBasisPoints: 0 }),
      bankId, initialValueInCents, currentValueInCents, date, status,
      contributionsCents: initialValueInCents, redemptionsCents: 0, revision: -1 };
  }
}

function parseHolding(id: string, data: DocumentData, scope: BankScope): InvestmentHolding {
  const position = parseInvestmentPosition(data, scope);
  const { name, bankId, initialValueInCents, currentValueInCents, status } = position;
  const legacy = data.schemaVersion === 1 || typeof data.historicalSourcePath === 'string';
  const date = data.schemaVersion === 1 ? data.valuationAt.toDate() : new Date(position.date + 'T15:00:00Z');
  return {
    id, name, bankId, bankNameSnapshot: null, cdiPercentage: position.cdiPercentageInBasisPoints / 100, createdAt: null,
    initialValueInCents, currentBaseValueInCents: currentValueInCents, simulatedValueInCents: currentValueInCents,
    estimatedGainInCents: legacy ? null : investmentResult(position).gain,
    lastManualSyncValueInCents: currentValueInCents, lastManualSyncAt: date, archived: status === 'archived',
    position, ownerId: scope.id, legacy,
  };
}

export type InvestmentEvent = {
  id?: string; reversalOf?: string; investmentId: string; sequence: number; date: string; kind: string;
  value: number; contributions: number; redemptions: number; amount: number; fees: number;
  previousDate: string | null; previousValue: number; previousContributions: number; previousRedemptions: number;
};

export async function readInvestmentEvents(client: AccountClient, scope: BankScope, isCurrent: () => boolean,
  selection: { from?: string; investmentId?: string } = {},
) {
  if (scope.kind === 'group') return [];
  const targets = scope.owners?.map(owner => ownerBankScope(scope, owner.id)) ?? [scope];
  const pages = await Promise.all(targets.map(async target => {
    requireBankReadEnvironment(client, target);
    const base = investmentEvents(client, target);
    const records = selection.investmentId ? [where('investmentId', '==', selection.investmentId)]
      : selection.from ? [where('date', '>=', Timestamp.fromDate(movementDate(selection.from, Number.POSITIVE_INFINITY))), orderBy('date')] : [];
    const rows: InvestmentEvent[] = [];
    let after: QueryDocumentSnapshot | undefined;
    do {
      if (!isCurrent()) throw Error('session/changed');
      const page = await getDocsFromServer(query(base, ...records, orderBy(documentId()), ...(after ? [startAfter(after)] : []), limit(20)));
      requireBankReadEnvironment(client, target);
      rows.push(...page.docs.map(item => {
        const data = item.data();
        const { kind, sequence, value, contributions, redemptions, amount, fees, previousValue, previousContributions, previousRedemptions } = data;
        if (!validId(data.investmentId) || !Number.isInteger(sequence) || sequence < 0 ||
            !['opening', 'initial-deposit', 'deposit', 'redemption', 'distribution', 'valuation', 'edit', 'archive', 'restore'].includes(kind) ||
            ![value, contributions, redemptions, amount, fees, previousValue, previousContributions, previousRedemptions]
              .every(number => validCents(number) && number >= 0))
          throw Error('investments/incompatible-event');
        return { id: item.id, ...(typeof data.reversalOf === 'string' ? { reversalOf: data.reversalOf } : {}), investmentId: scope.owners ? scopedRecordId(target.id, data.investmentId) : data.investmentId,
          sequence, kind, value, contributions, redemptions, amount, fees, previousValue, previousContributions, previousRedemptions,
          date: data.date.toDate().toISOString().slice(0, 10),
          previousDate: data.previousDate?.toDate().toISOString().slice(0, 10) ?? null };
      }));
      after = page.size === 20 ? page.docs.at(-1) : undefined;
    } while (after);
    return rows;
  }));
  return pages.flat();
}

export async function readInvestmentHoldings(client: AccountClient, scope: BankScope, isCurrent: () => boolean): Promise<InvestmentHolding[]> {
  if (scope.kind === 'group') return [];
  const targets = scope.owners?.map(owner => ({ scope: ownerBankScope(scope, owner.id), owner })) ?? [{ scope, owner: undefined }];
  const holdings = await Promise.all(targets.map(async ({ scope, owner }) => {
    const rows: InvestmentHolding[] = [];
    requireBankReadEnvironment(client, scope);
    const base = collection(client.db, 'financialContexts', bankContextKey(scope), 'investments');
    let after: string | undefined;
    do {
      if (!isCurrent()) throw Error('session/changed');
      const page = await getDocsFromServer(query(base, orderBy(documentId()), ...(after ? [startAfter(after)] : []), limit(20)));
      requireBankReadEnvironment(client, scope);
      rows.push(...page.docs.map(item => {
        const holding = parseHolding(item.id, item.data(), scope);
        return owner ? { ...holding, name: `${holding.name} · ${owner.name}`, id: scopedRecordId(owner.id, item.id),
          bankId: scopedRecordId(owner.id, holding.bankId!) } : holding;
      }));
      after = page.size === 20 ? page.docs.at(-1)!.id : undefined;
    } while (after);
    return rows;
  }));
  return holdings.flat();
}

export function investmentPortfolio(holdings: InvestmentHolding[]): HomeInvestmentPortfolio {
  const items = holdings.filter(item => !item.archived);
  const current = sumCents(items.map(item => item.currentBaseValueInCents));
  const initial = sumCents(items.map(item => item.initialValueInCents));
  return { items, investmentCount: items.length, totalInitialInCents: initial, totalCurrentBaseInCents: current,
    totalSimulatedInCents: current, totalEstimatedGainInCents: items.some(item => item.estimatedGainInCents === null)
      ? null : sumCents(items.map(item => item.estimatedGainInCents ?? 0)) };
}
