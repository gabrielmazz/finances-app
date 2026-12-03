import { collection, documentId, getDocsFromServer, limit, orderBy, query, startAfter, type DocumentData } from 'firebase/firestore';
import { bankContextKey, requireBankReadEnvironment } from './banks';
import type { AccountClient } from './profiles';
import { ownerBankScope, scopedRecordId, validId, type BankScope } from '../domain/banks';
import { sumCents, validCents } from '../domain/money';
import type { HomeInvestmentItem, HomeInvestmentPortfolio } from '../types/presentation/home';

export type InvestmentHolding = HomeInvestmentItem & { archived: boolean };

function parseHolding(id: string, data: DocumentData, scope: BankScope): InvestmentHolding {
  const { name, bankId, initialValueInCents, currentValueInCents, valuationAt } = data;
  const date = valuationAt?.toDate?.();
  if (data.schemaVersion !== 1 || data.scopeKind !== 'personal' || data.scopeId !== scope.id ||
      typeof name !== 'string' || !name.trim() || name.length > 100 || !validId(bankId) ||
      !validCents(initialValueInCents) || initialValueInCents < 0 ||
      !validCents(currentValueInCents) || currentValueInCents < 0 ||
      !['active', 'archived'].includes(data.status) || !(date instanceof Date) || !Number.isFinite(date.getTime()))
    throw Error('investments/incompatible');
  return {
    id, name, bankId, bankNameSnapshot: null, cdiPercentage: 0, createdAt: null,
    initialValueInCents, currentBaseValueInCents: currentValueInCents, simulatedValueInCents: currentValueInCents,
    estimatedGainInCents: sumCents([currentValueInCents, -initialValueInCents]),
    lastManualSyncValueInCents: currentValueInCents, lastManualSyncAt: date, archived: data.status === 'archived',
  };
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
    totalSimulatedInCents: current, totalEstimatedGainInCents: sumCents([current, -initial]) };
}
