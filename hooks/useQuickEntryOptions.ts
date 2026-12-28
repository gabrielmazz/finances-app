import React from 'react';
import { errorMessage } from '@/application/errors';
import { canUseRecordPermission, ownBankScope, ownerBankScope, resolveScopedRecord, scopedRecordId } from '@/domain/banks';
import { movementDate } from '@/domain/movements';
import { adjustmentKey, isInvestmentEntry, QUICK_ENTRY_TYPES, type QuickCreditPurchase, type QuickEntryType, type QuickOptions, type QuickPosition, type QuickRow, type QuickTemplate } from '@/domain/quickEntries';
import { getFirebaseClient } from '@/firebase/client';
import { financialMovementExtensionsEnabled, investmentWritesEnabled, selectedFinancialProject } from '@/firebase/config';
import { readInvestmentHoldings } from '@/firebase/investments';
import { readMandatoryList } from '@/firebase/mandatory';
import { readBankBalanceAtDate, readOpenCreditPurchases } from '@/firebase/movements';
import { movementCategorySelection, useMovementBanks, useMovementOptions } from './useMovementOptions';
import { useRecentMovements } from './useRecentMovements';

const choices = (Object.keys(QUICK_ENTRY_TYPES) as QuickEntryType[]).filter(type => type !== 'withdrawal-to-cash');
const project = selectedFinancialProject();
const extensions = financialMovementExtensionsEnabled(project);
const investmentWrites = investmentWritesEnabled(project);

export function useQuickEntryOptions(rows: QuickRow[], busy: boolean) {
  const { accounts, writable: banks, optionsError } = useMovementBanks();
  const workspace = accounts.scope;
  const [version, refreshLookups] = React.useReducer(value => value + 1, 0);
  const [templates, setTemplates] = React.useState<QuickTemplate[]>([]);
  const [creditPurchases, setCreditPurchases] = React.useState<QuickCreditPurchase[]>([]);
  const [investments, setInvestments] = React.useState<QuickPosition[]>([]);
  const [lookupError, setLookupError] = React.useState<string | null>(null);
  const [lookingUp, setLookingUp] = React.useState(false);
  const [adjustments, setAdjustments] = React.useState<QuickOptions['adjustments']>({});
  const [adjustmentLoading, setAdjustmentLoading] = React.useState(false);
  const needs = (type: QuickRow['type']) => rows.some(row => !row.saved && !row.pending && row.type === type);
  const credit = extensions && needs('credit-payment');
  const gain = needs('gain'), expense = needs('expense'), gainCycle = needs('gain-cycle'), expenseCycle = needs('expense-cycle');
  const investment = rows.some(row => !row.saved && !row.pending && isInvestmentEntry(row.type));
  const gainOptions = useMovementOptions('gain', null, null, null, gain);
  const expenseOptions = useMovementOptions('expense', null, null, null, expense);
  const history = useRecentMovements(workspace, banks, (gain || expense) && accounts.active.loaded);

  React.useEffect(() => {
    if (!workspace || !accounts.canWrite || busy) return;
    const enabled = ([expenseCycle ? 'expense' : null, gainCycle ? 'gain' : null] as const).filter(type => type !== null);
    let active = true;
    setLookingUp(enabled.length > 0 || credit || investment && investmentWrites);
    setLookupError(null);
    const client = getFirebaseClient();
    const targets = workspace.owners?.map(owner => ({ scope: ownerBankScope(workspace, owner.id), owner })) ?? [{ scope: workspace, owner: null }];
    const templateLoads = enabled.flatMap(type => targets.filter(({ owner }) =>
      !owner || canUseRecordPermission(workspace, scopedRecordId(owner.id, 'permission'), `${type}-cycle-confirm`)).map(async ({ scope, owner }) => {
      const items = await readMandatoryList(client, scope, type, () => active);
      return (items ?? []).map(item => owner ? { ...item, id: scopedRecordId(owner.id, item.id),
        categoryId: scopedRecordId(owner.id, item.categoryId), label: `${item.name} · ${owner.name}` } : { ...item, label: item.name });
    }));
    const portfolio = investment && investmentWrites && workspace.kind === 'personal'
      ? readInvestmentHoldings(client, ownBankScope(workspace), () => active).then(items => items.filter(item => !item.archived && !item.legacy).map(item => ({
          ...item, id: workspace.owners ? scopedRecordId(workspace.uid, item.id) : item.id,
          bankId: workspace.owners ? scopedRecordId(workspace.uid, item.position.bankId) : item.position.bankId,
        }))) : Promise.resolve([]);
    const purchases = credit ? Promise.all(targets.filter(({ scope }) =>
      canUseRecordPermission(scope, scope.id, 'withdrawals')).map(async ({ scope, owner }) => {
        const items: QuickCreditPurchase[] = [];
        for await (const entry of readOpenCreditPurchases(client, scope, () => active)) {
          if (!entry.historical) items.push(owner ? { ...entry, id: scopedRecordId(owner.id, entry.id),
            accountId: scopedRecordId(owner.id, entry.accountId), name: `${entry.name} · ${owner.name}` } : entry);
        }
        return items;
      })) : Promise.resolve([]);
    void Promise.allSettled([Promise.all(templateLoads), portfolio, purchases]).then(([cycles, positions, openPurchases]) => {
      if (!active) return;
      setTemplates(cycles.status === 'fulfilled' ? cycles.value.flat() : []);
      setInvestments(positions.status === 'fulfilled' ? positions.value : []);
      setCreditPurchases(openPurchases.status === 'fulfilled' ? openPurchases.value.flat() : []);
      const rejected = [cycles, positions, openPurchases].find(result => result.status === 'rejected');
      setLookupError(rejected?.status === 'rejected' ? errorMessage(rejected.reason) : null);
      setLookingUp(false);
    });
    return () => { active = false; };
  }, [workspace, accounts.canWrite, accounts.mandatoryRevision, accounts.ledgerRevision, gainCycle, expenseCycle, investment, credit, busy, version]);

  const adjustmentKeys = [...new Set(rows.flatMap(row => {
    if (row.type !== 'adjustment' || row.saved || row.pending || !workspace ||
        !banks.some(bank => bank.id === row.accountId && bank.scope.kind === 'personal') ||
        !canUseRecordPermission(workspace, row.accountId, 'balance-adjustment')) return [];
    try { movementDate(row.date); return [adjustmentKey(row.accountId, row.date)]; } catch { return []; }
  }))].sort().join('\n');

  React.useEffect(() => {
    if (!workspace || !accounts.canWrite || busy) return;
    let active = true;
    setAdjustments({});
    setAdjustmentLoading(!!adjustmentKeys);
    const client = getFirebaseClient();
    const keys = adjustmentKeys ? adjustmentKeys.split('\n') : [];
    void Promise.all(keys.map(async key => {
      const [record, date] = JSON.parse(key) as [string, string];
      const { scope, id } = resolveScopedRecord(workspace, record);
      try {
        return [key, await readBankBalanceAtDate(client, scope, id, date)] as const;
      } catch (reason) {
        return [key, { error: errorMessage(reason) }] as const;
      }
    })).then(results => {
      if (!active) return;
      setAdjustments(Object.fromEntries(results));
      setAdjustmentLoading(false);
    });
    return () => { active = false; };
  }, [workspace, accounts.canWrite, accounts.ledgerRevision, adjustmentKeys, busy, version]);

  const owners = workspace?.owners ? workspace.owners.map(owner => ownerBankScope(workspace, owner.id)) : workspace ? [workspace] : [];
  const types = choices.filter(type => {
    const permission = QUICK_ENTRY_TYPES[type].permission;
    if (type === 'credit-payment' && !extensions) return false;
    if (!permission) return investmentWrites && workspace?.kind === 'personal';
    if (type === 'adjustment' && workspace?.kind !== 'personal') return false;
    return workspace && owners.some(owner => canUseRecordPermission(owner, owner.id, permission));
  });
  const parseOptions = (tags: typeof expenseOptions.tags) => tags.flatMap(tag => {
    const category = movementCategorySelection(tag.id);
    return category ? [{ ...tag, ...category }] : [];
  });
  const options: QuickOptions | null = workspace ? {
    workspace, banks, types, investments, adjustments, extensions,
    templates: templates.filter(item => canUseRecordPermission(workspace, item.id, `${item.type}-cycle-confirm`)),
    creditPurchases: creditPurchases.filter(item => canUseRecordPermission(workspace, item.accountId, 'withdrawals')),
    categories: { expense: parseOptions(expenseOptions.tags), gain: parseOptions(gainOptions.tags) },
  } : null;
  function refresh() {
    refreshLookups();
    if (gain) gainOptions.reloadTags();
    if (expense) expenseOptions.reloadTags();
  }
  return { options, accounts, history: history.items, refresh, adjustmentLoading,
    loading: !accounts.active.loaded && !accounts.active.error || lookingUp || gainOptions.isLoadingTags || expenseOptions.isLoadingTags,
    error: optionsError || gainOptions.optionsError || expenseOptions.optionsError || lookupError };
}
