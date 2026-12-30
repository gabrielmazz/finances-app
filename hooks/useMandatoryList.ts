import type { LinkedPermission } from '@/domain/linkedPermissions';
import { canUseRecordPermission, resolveScopedRecord, scopedRecordId } from '@/domain/banks';
import { useCategoryRevision } from './useCategoryRevision';
import { useIsFocused } from 'expo-router';
import React from 'react';
import { errorMessage } from '@/application/errors';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { civilDate, mandatoryAmount, mandatoryDueMonth, latestMandatoryMovementId, type MandatoryTemplate } from '@/domain/mandatory';
import type { MovementType } from '@/domain/movements';
import { readCategory } from '@/firebase/categories';
import { getFirebaseClient } from '@/firebase/client';
import { archiveMandatoryTemplate, readMandatoryList } from '@/firebase/mandatory';
import { cancelMandatoryCycle } from '@/firebase/movements';
import { resolveMonthlyOccurrence } from '@/utils/businessCalendar';
import { getCycleKeyFromDate } from '@/utils/mandatoryExpenses';
import { getMandatoryInstallmentEndDateFromTotal } from '@/utils/mandatoryInstallments';
import { toFinancialCivilDate } from '@/utils/financialCivilDate';
import { useCategoryScope } from './useCategoryScope';

type Tag = { name: string; iconFamily: string | null; iconName: string | null; iconStyle: string | null };
type State = { identity: string; items: MandatoryTemplate[] | null; tags: Record<string, Tag>; loading: boolean; error: string | null };

export function useMandatoryList(type: MovementType) {
  const scope = useCategoryScope(), accounts = useBankAccounts(), focused = useIsFocused();
  const categoryRevision = useCategoryRevision(scope);
  const identity = JSON.stringify([scope?.uid, scope?.kind, scope?.id, type]);
  const current = React.useRef(identity);
  current.current = identity;
  const [state, setState] = React.useState<State>({ identity, items: null, tags: {}, loading: true, error: null });
  const request = React.useRef(0);
  const load = React.useCallback(async () => {
    if (!scope || !focused) return;
    const token = ++request.current;
    const isCurrent = () => current.current === identity && request.current === token;
    setState(previous => previous.identity === identity ? { ...previous, loading: true, error: null }
      : { identity, items: null, tags: {}, loading: true, error: null });
    try {
      const client = getFirebaseClient(), items = await readMandatoryList(client, scope, type, isCurrent);
      if (!items || !isCurrent()) return;
      const refs = new Map(items.map(item => [`${item.categorySource}:${item.categoryId}`, { source: item.categorySource, id: item.categoryId }]));
      const tags: Record<string, Tag> = {};
      await Promise.all([...refs].map(async ([key, ref]) => {
        try { tags[key] = await readCategory(client, scope, ref); }
        catch { /* A category may have been archived or lost its binding. */ }
      }));
      if (isCurrent()) setState({ identity, items, tags, loading: false, error: null });
    } catch (error) {
      if (isCurrent()) setState({ identity, items: null, tags: {}, loading: false, error: errorMessage(error) });
    }
  }, [focused, identity, scope, type]);
  React.useEffect(() => {
    if (!scope) {
      setState({ identity, items: null, tags: {}, loading: false, error: null });
      return;
    }
    if (focused) void load();
    return () => { request.current++; };
  }, [focused, identity, load, scope, focused ? accounts.ledgerRevision : 0, focused ? accounts.mandatoryRevision : 0, focused ? categoryRevision : 0]);

  const items = state.identity === identity ? state.items : null;
  const rows = React.useMemo(() => {
    const today = toFinancialCivilDate(new Date()), cycle = getCycleKeyFromDate(today);
    return (items ?? []).map(template => {
      const tagId = `${template.categorySource}:${template.categoryId}`;
      const startDate = template.installmentStartDate ? civilDate(template.installmentStartDate) : null;
      const due = resolveMonthlyOccurrence({ referenceDate: mandatoryDueMonth(template, today), dueDay: template.dueDay, usesBusinessDays: template.usesBusinessDays });
      const complete = template.lastCycle === cycle && template.lastMovementDate !== null;
      const remaining = template.installmentTotal === null ? null : template.installmentTotal - template.installmentsCompleted;
      const isInstallmentComplete = remaining === 0;
      const date = template.lastMovementDate ? civilDate(template.lastMovementDate) : null;
      const lastId = date ? (() => {
        const target = resolveScopedRecord(scope!, template.id);
        return scopedRecordId(target.scope.id, template.lastMovementId ?? `${target.id}-${template.lastCycle}`);
      })() : null;
      return { ...template, reminderEnabled: template.reminderEnabled === true, reminderSummary: template.reminderEnabled ? 'Ativado' : 'Desativado', tagId, resolvedDueDate: due.date, holidayName: due.holiday?.name ?? null,
        installmentStartDate: startDate, installmentEndDate: getMandatoryInstallmentEndDateFromTotal(startDate, template.installmentTotal),
        installmentLabel: remaining === null ? null : `${template.installmentsCompleted} de ${template.installmentTotal} parcelas`,
        remainingInstallments: remaining ?? undefined, isInstallmentComplete, remainingValueInCents: remaining ? mandatoryAmount(template, remaining) : 0,
        displayValueInCents: complete ? template.lastCycleAmountCents ?? template.lastAmountCents ?? template.valueInCents : isInstallmentComplete ? template.valueInCents : mandatoryAmount(template, 1),
        isPaidForCurrentCycle: complete, lastPaymentCycle: date ? template.lastCycle : null, lastPaymentDate: date, lastPaymentExpenseId: lastId,
        lastPaymentValueInCents: template.lastAmountCents,
        isReceivedForCurrentCycle: complete, lastReceiptCycle: date ? template.lastCycle : null, lastReceiptDate: date, lastReceiptGainId: lastId,
        lastReceiptValueInCents: template.lastAmountCents };
    });
  }, [items, scope]);
  const canAct = React.useCallback((action: 'register' | 'advance' | 'edit' | 'delete' | 'reclaim', id: string) => {
    if (!scope || !accounts.canWrite) return false;
    if (action === 'reclaim') {
      const item = items?.find(value => value.id === id);
      if (!item || !latestMandatoryMovementId(item)) return false;
    }
    const permission: LinkedPermission = action === 'edit' || action === 'delete' ? `${type}-template-manage`
      : action === 'reclaim' ? `${type}-cycle-reverse` : `${type}-cycle-confirm`;
    return canUseRecordPermission(scope, id, permission);
  }, [scope, accounts.canWrite, type, items]);
  const canAdjustAmount = React.useCallback((id: string) => {
    if (!scope || !accounts.canWrite) return false;
    return canAct('register', id) && canUseRecordPermission(scope, id, `${type}-cycle-adjust`);
  }, [scope, accounts.canWrite, type, canAct]);
  const canUndoLatest = React.useCallback((id: string) => {
    const item = items?.find(value => value.id === id);
    return !!item && !!latestMandatoryMovementId(item) && canAct('reclaim', id);
  }, [items, canAct]);

  async function change(id: string, action: 'delete' | 'reclaim', expectedRevision?: number) {
    const item = items?.find(value => value.id === id);
    if (!scope || !item) throw Error('mandatory/not-found');
    if (!canAct(action, id)) throw Error('relationships/operation-denied');
    const client = getFirebaseClient();
    const target = resolveScopedRecord(scope, item.id);
    if (action === 'delete') {
      await archiveMandatoryTemplate(client, target.scope, { ...item, id: target.id });
      accounts.invalidateMandatoryTemplates(scope);
    }
    else {
      if (expectedRevision !== undefined && item.revision !== expectedRevision) throw Error('mandatory/conflict');
      if (!item.lastCycle || !item.lastMovementDate) throw Error('mandatory/cycle-unavailable');
      await cancelMandatoryCycle(client, target.scope, target.id, item.lastCycle, item.revision,
        item.lastMovementId ?? `${target.id}-${item.lastCycle}`);
      await accounts.refreshAfterMovement(scope);
    }
  }
  function amount(id: string, installments: number) {
    const item = items?.find(value => value.id === id);
    return item ? mandatoryAmount(item, installments) : null;
  }
  const visible = state.identity === identity ? state : null;
  return { rows, canAct, canWrite: accounts.canWrite, tags: visible?.tags ?? {}, isLoading: !!scope && (!visible || visible.loading && !visible.items),
    isRefreshing: !!visible?.items && visible.loading, hasLoadedData: !!visible?.items, loadError: visible?.error ?? null,
    load, change, amount, canAdjustAmount, canUndoLatest };
}
