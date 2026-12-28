import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { bankIntentLock } from '@/application/bankIntentLock';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { financialMovementExtensionsEnabled, selectedFinancialProject } from '@/firebase/config';
import { readMandatoryTemplate } from '@/firebase/mandatory';
import { getFirebaseClient } from '@/firebase/client';
import { confirmMandatoryCycle, createBankTransfer, createCashWithdrawal, createMovement, MovementReferenceConfirmationRequired, newMovementId, payCreditPurchase, updateMovement } from '@/firebase/movements';
import { ownBankScope, recordIdForOwner, resolveScopedRecord } from '@/domain/banks';
import type { BankOperationInput, BankTransferInput, Movement, MovementInput, ReferenceChoice } from '@/domain/movements';
import { MovementReferenceDialog } from '@/components/uiverse/banks/movement-reference-dialog';
import { useCategoryScope } from './useCategoryScope';

type MovementSubmission = MovementInput | (BankOperationInput & { operation: 'cash-withdrawal' }) |
  (BankOperationInput & { operation: 'credit-card-payment'; creditPurchaseId: string }) |
  (BankTransferInput & { operation: 'transfer' | 'cash-deposit' });

export function useMovementSubmit() {
  const workspace = useCategoryScope();
  const { refreshAfterMovement, canWrite } = useBankAccounts();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [reference, setReference] = React.useState<MovementReferenceConfirmationRequired | null>(null);
  const resolveReference = React.useRef<((choice: ReferenceChoice | null) => void) | null>(null);
  const chooseReference = React.useCallback((choice: ReferenceChoice | null) => {
    const resolve = resolveReference.current;
    resolveReference.current = null;
    setReference(null);
    resolve?.(choice);
  }, []);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      resolveReference.current?.(null);
      resolveReference.current = null;
    };
  }, []);
  const running = React.useRef(false);
  const completed = React.useRef<{ key: string; draft: string | null } | null>(null);
  const resetBankOperation = React.useCallback(() => { completed.current = null; }, []);
  const save = React.useCallback(async (value: MovementSubmission, original: MovementSubmission, existing: Movement | null, mandatory?: {
    id: string; installments: number; expectedCents?: number; advanceAfterPaid?: boolean; expectedRevision?: number;
  }) => {
    if (!workspace) throw Error('movements/invalid-context');
    if (!canWrite) throw Error('read-only/operation');
    const targetId = existing?.id ?? mandatory?.id ?? ('creditPurchaseId' in value ? value.creditPurchaseId : null) ?? value.accountId ?? ('categoryId' in value ? value.categoryId : null);
    const scope = targetId ? resolveScopedRecord(workspace, targetId).scope : ownBankScope(workspace);
    const scopedId = (id: string) => recordIdForOwner(workspace, scope, id);
    const rawAccount = value.accountId ? scopedId(value.accountId) : null;
    const client = getFirebaseClient();
    const movementFields = (input: MovementInput): MovementInput => ({
      ...input, accountId: input.accountId ? scopedId(input.accountId) : null, categoryId: scopedId(input.categoryId),
    });
    if (mandatory) {
      if (existing || 'operation' in value) throw Error('movements/unsupported-edit');
      const id = scopedId(mandatory.id);
      const fields = movementFields(value);
      const template = workspace.owners ? await readMandatoryTemplate(client, scope, id) : null;
      return await confirmMandatoryCycle(client, scope, id, template ? { ...fields, name: template.name } : fields,
        mandatory.installments, mandatory.expectedCents, { advanceAfterPaid: mandatory.advanceAfterPaid, expectedRevision: mandatory.expectedRevision });
    }
    if (existing) {
      if ('operation' in value) throw Error('movements/unsupported-edit');
      return await updateMovement(client, scope, { ...movementFields(existing), id: scopedId(existing.id), revision: existing.revision, status: existing.status }, movementFields(value));
    }
    const bankOperation = 'operation' in value;
    const kind = bankOperation ? value.operation : value.type;
    const key = `lumus:movement:v1:${scope.uid}:${scope.kind}:${scope.id}:${kind}`;
    const draft = JSON.stringify({ ...original, explanation: original.explanation.trim() });
    if (completed.current?.key === key && (completed.current.draft === draft || completed.current.draft === null))
      throw Error('movements/already-registered');
    const id = await bankIntentLock(key, async () => {
      const pending = await AsyncStorage.getItem(key);
      if (pending) return pending;
      const next = newMovementId(client, scope);
      await AsyncStorage.setItem(key, next);
      return next;
    });
    const releaseIntent = () => bankIntentLock(key, async () => {
      if (await AsyncStorage.getItem(key) === id) await AsyncStorage.removeItem(key);
    });
    const saved = await (bankOperation
      ? value.operation === 'transfer' || value.operation === 'cash-deposit'
        ? (() => {
          const destination = resolveScopedRecord(workspace, value.destinationAccountId);
          return createBankTransfer(client, scope, id, { ...value, accountId: rawAccount!, destinationAccountId: destination.id }, destination.scope,
            value.operation === 'cash-deposit' ? 'cash-deposit' : undefined);
        })()
        : value.operation === 'credit-card-payment'
          ? (() => {
            const purchase = resolveScopedRecord(workspace, value.creditPurchaseId);
            return payCreditPurchase(client, purchase.scope, id, purchase.id, { ...value, accountId: rawAccount! });
          })()
          : createCashWithdrawal(client, scope, id, { ...value, accountId: rawAccount! })
      : createMovement(client, scope, id, movementFields(value))).catch(async error => {
      if (error instanceof Error && error.message === 'movements/operation-conflict') {
        completed.current = { key, draft: null };
        await releaseIntent();
      }
      throw error;
    });
    completed.current = { key, draft };
    await releaseIntent();
    return saved;
  }, [workspace, canWrite]);
  const submit = React.useCallback(async (value: MovementSubmission, existing: Movement | null = null, mandatory?: {
    id: string; installments: number; expectedCents?: number; advanceAfterPaid?: boolean; expectedRevision?: number;
  }) => {
    if (running.current) throw Error('movements/in-progress');
    running.current = true;
    setIsSubmitting(true);
    let draft = value;
    try {
      for (;;) {
        try {
          const saved = await save(draft, value, existing, mandatory);
          if (workspace) await refreshAfterMovement(workspace);
          return saved;
        }
        catch (error) {
          if (!(error instanceof MovementReferenceConfirmationRequired)) throw error;
          if (!mounted.current) return null;
          const destinationId = 'destinationAccountId' in draft ? draft.destinationAccountId : null;
          const rawDestinationId = destinationId && workspace ? resolveScopedRecord(workspace, destinationId).id : destinationId;
          const sourceId = draft.accountId && workspace ? resolveScopedRecord(workspace, draft.accountId).id : draft.accountId;
          const destination = 'destinationAccountId' in draft && (error.accountId === destinationId || (error.accountId === rawDestinationId && error.accountId !== sourceId)) ? draft : null;
          if (destination ? destination.destinationReferenceTreatment : draft.referenceTreatment) throw error;
          const choice = await new Promise<ReferenceChoice | null>(resolve => {
            resolveReference.current = resolve;
            setReference(error);
          });
          if (!choice) return null;
          draft = destination ? { ...destination, destinationReferenceTreatment: choice } : { ...draft, referenceTreatment: choice };
        }
      }
    } finally {
      running.current = false;
      if (mounted.current) setIsSubmitting(false);
    }
  }, [save, workspace, refreshAfterMovement]);
  const referenceDialog = reference && React.createElement(MovementReferenceDialog, {
    accountName: reference.accountName, referenceAt: reference.referenceAt, onChoice: chooseReference,
  });
  return { submit, isSubmitting, resetBankOperation, canWrite, referenceDialog, supportsNewPaymentFields: financialMovementExtensionsEnabled(selectedFinancialProject()) };
}
