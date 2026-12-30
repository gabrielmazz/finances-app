import { useCategoryRevision } from './useCategoryRevision';
import React from 'react';
import { useIsFocused } from 'expo-router';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { getFirebaseClient } from '@/firebase/client';
import { cancelBankOperation, cancelMandatoryCycle, readMovement, readMovementTimeline, readTransferCounterpartyName, updateMovement, type TimelineCursor } from '@/firebase/movements';
import { readMandatoryTemplate } from '@/firebase/mandatory';
import { latestMandatoryMovementId, type MandatoryTemplate } from '@/domain/mandatory';
import { errorMessage } from '@/application/errors';
import { canUseRecordPermission, resolveScopedRecord } from '@/domain/banks';
import type { MovementRecord } from '@/types/bankMovements';

function dateBoundary(value: string, end = false): Date | undefined {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (!match) return;
  const [, day, month, year] = match;
  const result = new Date(`${year}-${month}-${day}T00:00:00.000Z`);
  if (!Number.isFinite(result.getTime()) || result.toISOString().slice(0, 10) !== `${year}-${month}-${day}`) return;
  if (end) result.setUTCDate(result.getUTCDate() + 1);
  return result;
}

export function useMovementList(accountId: string | null, start: string, end: string, requested: boolean) {
  const accounts = useBankAccounts();
  const focused = useIsFocused();
  const enabled = requested && focused;
  const scope = accounts.scope;
  const canWrite = accounts.canWrite;
  const categoryRevision = useCategoryRevision(scope);
  const identity = scope ? `${scope.uid}:${scope.kind}:${scope.id}:${accountId}:${start}:${end}:${enabled}` : '';
  const identityRef = React.useRef(identity); identityRef.current = identity;
  const [state, setState] = React.useState<{ identity: string; items: MovementRecord[]; cursor: TimelineCursor | null; issues: number; cashIncomplete: boolean; loading: boolean; error: string | null }>({ identity, items: [], cursor: null, issues: 0, cashIncomplete: false, loading: false, error: null });
  const [transferDetails, setTransferDetails] = React.useState<{ identity: string; names: Record<string, string | null> }>({ identity, names: {} });
  const [displayLimit, setDisplayLimit] = React.useState(20);
  const generation = React.useRef(0);
  const inFlight = React.useRef(false);
  const fetchPeriod = React.useCallback(async () => {
    if (!scope || !accountId || !enabled || inFlight.current) return;
    const from = dateBoundary(start), to = dateBoundary(end, true);
    if (!from || !to || from >= to) {
      setState({ identity, items: [], cursor: null, issues: 0, cashIncomplete: false, loading: false, error: 'Informe um período válido.' });
      return;
    }
    const version = generation.current;
    const isCurrent = () => version === generation.current && identityRef.current === identity;
    inFlight.current = true;
    setState(current => ({ identity, items: current.identity === identity ? current.items : [], cursor: null, issues: 0, cashIncomplete: false, loading: true, error: null }));
    try {
      const client = getFirebaseClient();
      // Fetch the complete selected period, not only the displayed page.
      // The timeline still reveals rows locally in batches; the summary must
      // include every verified record even if the user never scrolls.
      let cursor: TimelineCursor | null = null;
      let issues = 0, cashIncomplete = false;
      const items = new Map<string, MovementRecord>();
      do {
        const page = await readMovementTimeline(client, scope, accountId, from, to, cursor);
        if (!isCurrent()) return;
        for (const item of page.items) items.set(`${item.storageSource}:${item.type}:${item.id}`, item);
        issues += page.issues;
        cashIncomplete ||= page.cashIncomplete;
        cursor = page.cursor;
      } while (cursor);
      if (isCurrent()) setState({ identity, items: [...items.values()], cursor: null, issues, cashIncomplete, loading: false, error: null });
    } catch (error) {
      if (isCurrent()) {
        const denied = error && typeof error === 'object' && 'code' in error && error.code === 'permission-denied';
        if (denied) setTransferDetails({ identity, names: {} });
        setState(current => ({ ...current, ...(denied ? { items: [], cursor: null } : {}), loading: false, error: errorMessage(error) }));
      }
    } finally { if (version === generation.current) inFlight.current = false; }
  }, [scope, accountId, start, end, enabled, identity]);
  React.useEffect(() => {
    generation.current++; inFlight.current = false;
    setState(current => current.identity === identity ? current : {
      identity, items: [], cursor: null, issues: 0, cashIncomplete: false, loading: false, error: null,
    });
    void fetchPeriod();
    return () => { generation.current++; inFlight.current = false; };
  }, [identity, fetchPeriod, enabled ? accounts.ledgerRevision : 0, enabled ? categoryRevision : 0]);
  React.useEffect(() => { setTransferDetails({ identity, names: {} }); setDisplayLimit(20); }, [identity]);
  const canChange = React.useCallback((record: MovementRecord) => {
    if (!scope || !canWrite || record.type === 'sync') return false;
    if (record.isInvestmentDeposit || record.isInvestmentRedemption) return false;
    if (record.isCreditCardPayment) return canUseRecordPermission(scope, record.id, 'withdrawals');
    if (record.isBalanceAdjustment) return canUseRecordPermission(scope, record.id, 'balance-adjustment');
    if (record.recurringTemplateId) return false;
    return canUseRecordPermission(scope, record.id, record.isBankTransfer ? 'transfers' : record.isCashRescue ? 'withdrawals' : `${record.type}-manage`);
  }, [scope, canWrite]);
  const mandatoryIdentity = JSON.stringify([identity, accounts.ledgerRevision, accounts.mandatoryRevision]);
  const mandatoryIdentityRef = React.useRef(mandatoryIdentity);
  mandatoryIdentityRef.current = mandatoryIdentity;
  const [mandatoryDetails, setMandatoryDetails] = React.useState<{ identity: string; templates: Record<string, MandatoryTemplate | null> }>({ identity: mandatoryIdentity, templates: {} });
  const canRequestMandatoryReversal = React.useCallback((record: MovementRecord) => !!scope && canWrite &&
    record.type !== 'sync' && record.storageSource === 'new' && !record.historical && !!record.recurringTemplateId &&
    record.creditPaymentStatus !== 'paid' && canUseRecordPermission(scope, record.id, `${record.type}-cycle-reverse`), [scope, canWrite]);
  const loadMandatoryDetails = React.useCallback(async (record: MovementRecord) => {
    if (!scope || !record.recurringTemplateId || !canRequestMandatoryReversal(record)) return;
    const target = resolveScopedRecord(scope, record.id);
    let template: MandatoryTemplate | null = null;
    try { template = await readMandatoryTemplate(getFirebaseClient(), target.scope, record.recurringTemplateId); }
    catch { /* Missing or unreadable templates cannot be reversed. */ }
    if (mandatoryIdentityRef.current === mandatoryIdentity) setMandatoryDetails(current => ({
      identity: mandatoryIdentity, templates: { ...(current.identity === mandatoryIdentity ? current.templates : {}), [record.id]: template },
    }));
  }, [scope, mandatoryIdentity, canRequestMandatoryReversal]);
  const getMandatoryReversal = React.useCallback((record: MovementRecord) => {
    if (!scope || !canRequestMandatoryReversal(record) || mandatoryDetails.identity !== mandatoryIdentity) return null;
    const template = mandatoryDetails.templates[record.id];
    if (!template?.lastCycle || template.type !== record.type) return null;
    const target = resolveScopedRecord(scope, record.id);
    return latestMandatoryMovementId(template) === target.id ? template : null;
  }, [scope, mandatoryDetails, mandatoryIdentity, canRequestMandatoryReversal]);
  const canReverseMandatory = React.useCallback((record: MovementRecord) => !!getMandatoryReversal(record), [getMandatoryReversal]);
  const canPayCredit = React.useCallback((record: MovementRecord) => !!scope && canWrite && record.storageSource === 'new' && !record.historical &&
    record.type === 'expense' && record.paymentMethod === 'credit' && record.creditPaymentStatus === 'pending' && !!record.bankId &&
    canUseRecordPermission(scope, record.bankId, 'withdrawals'), [scope, canWrite]);
  const cancel = React.useCallback(async (record: MovementRecord) => {
    if (!scope) throw Error('movements/invalid-context');
    const client = getFirebaseClient();
    const target = resolveScopedRecord(scope, record.id);
    if (record.recurringTemplateId) {
      if (!canRequestMandatoryReversal(record)) throw Error('relationships/operation-denied');
      const template = getMandatoryReversal(record);
      if (!template?.lastCycle) throw Error('mandatory/conflict');
      await cancelMandatoryCycle(client, target.scope, record.recurringTemplateId, template.lastCycle, template.revision, target.id);
      if (identityRef.current !== identity) return;
      accounts.invalidateMandatoryTemplates(scope);
      await accounts.refreshAfterMovement(scope);
      return;
    }
    if (!canChange(record)) throw Error('relationships/operation-denied');
    if (record.isBankTransfer || record.isCashRescue || record.isCreditCardPayment || record.isBalanceAdjustment) await cancelBankOperation(client, scope, record.id);
    else await updateMovement(client, target.scope, await readMovement(client, target.scope, target.id), null);
    if (identityRef.current !== identity) return;
    await accounts.refreshAfterMovement(scope);
  }, [scope, canChange, canRequestMandatoryReversal, getMandatoryReversal, identity, accounts.invalidateMandatoryTemplates, accounts.refreshAfterMovement]);
  const loadTransferDetails = React.useCallback(async (movement: MovementRecord) => {
    if (!scope || movement.storageSource !== 'new' || !movement.bankTransferPairId || !movement.bankTransferDirection) return;
    const update = (name: string | null) => {
      if (identityRef.current === identity) {
        setTransferDetails(current => ({ identity, names: { ...(current.identity === identity ? current.names : {}), [movement.id]: name } }));
      }
    };
    update(null);
    try {
      update(await readTransferCounterpartyName(getFirebaseClient(), scope, movement.bankTransferPairId, movement.bankTransferDirection, movement.id));
    }
    catch { update(null); }
  }, [scope, identity]);
  const visible = state.identity === identity ? state : { identity, items: [], cursor: null, issues: 0, cashIncomplete: false, loading: false, error: null };
  return { ...visible, displayLimit, refresh: async () => { await accounts.reload(); await fetchPeriod(); },
    loadMore: () => { if (!visible.loading) setDisplayLimit(limit => Math.min(limit + 20, Math.max(20, visible.items.length))); },
    cancel, canChange, canReverseMandatory, loadMandatoryDetails, canPayCredit, accounts, loadTransferDetails, transferNames: transferDetails.identity === identity ? transferDetails.names : {} };
}
