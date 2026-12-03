import React from 'react';
import { errorMessage } from '@/application/errors';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { resolveScopedRecord, scopedRecordId, type BankScope } from '@/domain/banks';
import { categorySupports, type CategorySource } from '@/domain/categories';
import type { Movement, MovementInput, MovementType } from '@/domain/movements';
import { isTagVisibleInMandatoryUsageList, isTagVisibleInRegularUsageList } from '@/utils/tagUsage';
import { useCategories } from './useCategories';

export function useMovementBanks() {
  const accounts = useBankAccounts();
  const writable = React.useMemo(() => accounts.active.items.filter(item => item.source === 'new' && !item.blocked && item.balanceInCents !== null), [accounts.active.items]);
  const banks = React.useMemo(() => writable.map(item => ({ id: item.id, name: item.name, iconKey: item.institutionKey, colorHex: item.colorHex })), [writable]);
  const optionsError = accounts.scopeError || (accounts.scope && !accounts.canWrite ? errorMessage(Error('read-only/operation')) : null) || accounts.active.error;
  return { accounts, banks: accounts.canWrite ? banks : [], writable: accounts.canWrite ? writable : [], optionsError };
}

const MANDATORY_PREFIX = 'mandatory:';

export function movementCategorySelection(selection: string): Pick<MovementInput, 'categoryId' | 'categorySource' | 'isFromMandatory'> | null {
  const mandatory = selection.startsWith(MANDATORY_PREFIX);
  const key = mandatory ? selection.slice(MANDATORY_PREFIX.length) : selection;
  const separator = key.indexOf(':');
  if (separator < 1) return null;
  return { categorySource: key.slice(0, separator) as CategorySource, categoryId: key.slice(separator + 1), ...(mandatory ? { isFromMandatory: true } : {}) };
}

export function categoryMatchesBank(scope: BankScope | null, category: string | null, bankId: string) {
  if (!scope?.owners || !category) return true;
  const tag = movementCategorySelection(category);
  try { return !!tag && resolveScopedRecord(scope, tag.categoryId).scope.id === resolveScopedRecord(scope, bankId).scope.id; }
  catch { return false; }
}

export function useMovementOptions(type: MovementType, editing: Movement | null, selectedBankId: string | null, templateId?: string | null) {
  const { accounts, banks, optionsError } = useMovementBanks();
  const destination = editing ? (editing.isFromMandatory ? `mandatory-${type}` as const : type) : `movement-${type}` as const;
  const workspace = accounts.scope;
  const fixedOwner = editing?.id ?? templateId;
  const categoryRecord = fixedOwner ?? selectedBankId;
  const target = React.useMemo(() => {
    if (!workspace?.owners || !categoryRecord) return undefined;
    try { return resolveScopedRecord(workspace, categoryRecord).scope; }
    catch { return undefined; }
  }, [workspace, categoryRecord]);
  const availableBanks = fixedOwner && target ? banks.filter(bank => resolveScopedRecord(workspace!, bank.id).scope.id === target.id) : banks;
  const categories = useCategories(true, destination, target);
  const tags = React.useMemo(() => categories.items.filter(item => categorySupports(item, type)).flatMap(item => {
    const tag = { id: `${item.source}:${target ? scopedRecordId(target.id, item.id) : item.id}`, name: item.name, usageType: item.usageType ?? undefined, iconFamily: item.iconFamily, iconName: item.iconName, iconStyle: item.iconStyle };
    const mandatory = isTagVisibleInMandatoryUsageList(item, type);
    const regular = isTagVisibleInRegularUsageList(item, type);
    if (editing) return (editing.isFromMandatory ? mandatory : regular) ? [tag] : [];
    if (!mandatory) return [tag];
    const mandatoryTag = { ...tag, id: MANDATORY_PREFIX + tag.id, name: `${tag.name} (${type === 'gain' ? 'ganho obrigatório' : 'gasto obrigatório'})` };
    return regular ? [tag, mandatoryTag] : [mandatoryTag];
  }), [categories.items, editing, type, target]);
  return { scope: workspace, banks: availableBanks, tags, optionsError: optionsError || categories.error, isLoadingBanks: accounts.active.loading && !accounts.active.items.length, isLoadingTags: categories.loading && !categories.items.length, loadMoreBanks: () => accounts.load('active', true), loadMoreTags: categories.loadMore, hasMoreTags: categories.hasMore, isLoadingMoreTags: categories.loading, reloadTags: categories.reload, reloadBanks: accounts.reload };
}
