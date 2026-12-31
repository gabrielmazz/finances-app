import React from 'react';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { errorMessage } from '@/application/errors';
import { ownBankScope, resolveScopedRecord } from '@/domain/banks';
import type { InvestmentCommand } from '@/domain/investments';
import type { ReferenceChoice } from '@/domain/movements';
import { getFirebaseClient } from '@/firebase/client';
import { investmentWritesEnabled, selectedFinancialProject } from '@/firebase/config';
import { MovementReferenceConfirmationRequired, newInvestmentOperationId, recordInvestment, type InvestmentCashReceipt } from '@/firebase/movements';

export function useInvestmentSubmit() {
  const accounts = useBankAccounts();
  const workspace = accounts.scope;
  const key = workspace ? JSON.stringify([workspace.uid, workspace.id, workspace.kind]) : null;
  const identity = React.useRef(key);
  identity.current = key;
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reference, setReference] = React.useState<MovementReferenceConfirmationRequired | null>(null);
  const resolution = React.useRef<((choice: ReferenceChoice | null) => void) | null>(null);
  const attempt = React.useRef<{ key: string; id: string } | null>(null);
  const lock = React.useRef<object | null>(null);
  const canWrite = !!workspace && workspace.kind === 'personal' && ownBankScope(workspace).id === workspace.uid &&
    accounts.canWrite && investmentWritesEnabled(selectedFinancialProject());

  const chooseReference = (choice: ReferenceChoice | null) => {
    setReference(null);
    resolution.current?.(choice);
    resolution.current = null;
  };

  React.useEffect(() => {
    setPending(false);
    setReference(null);
    setError(null);
    return () => {
      resolution.current?.(null);
      resolution.current = null;
      attempt.current = null;
      lock.current = null;
    };
  }, [key]);

  async function save(command: InvestmentCommand, target?: { id: string; revision: number }) {
    if (lock.current || !canWrite || !workspace) return false;
    const submission = {};
    lock.current = submission;
    setPending(true);
    setError(null);
    try {
      const client = getFirebaseClient();
      const scope = ownBankScope(workspace);
      const bank = 'bankId' in command && command.bankId ? resolveScopedRecord(workspace, command.bankId) : null;
      const normalized = bank ? { ...command, bankId: bank.id } as InvestmentCommand : command;
      if (bank && bank.scope.id !== scope.id)
        throw Error('relationships/operation-denied');
      const investment = target ? resolveScopedRecord(workspace, target.id) : null;
      if (investment && investment.scope.id !== scope.id) throw Error('relationships/operation-denied');
      const intent = JSON.stringify([normalized, target]);
      if (attempt.current?.key !== intent) attempt.current = { key: intent, id: newInvestmentOperationId(client, scope) };
      const operationId = attempt.current.id;
      const send = (choice?: ReferenceChoice) => recordInvestment(client, scope, operationId,
        investment?.id ?? operationId, normalized, target?.revision ?? null, choice);
      let receipt: InvestmentCashReceipt | null;
      try {
        receipt = await send();
      } catch (cause) {
        if (!(cause instanceof MovementReferenceConfirmationRequired) || lock.current !== submission) throw cause;
        setReference(cause);
        const choice = await new Promise<ReferenceChoice | null>(resolve => { resolution.current = resolve; });
        if (!choice || lock.current !== submission || identity.current !== key) return false;
        receipt = await send(choice);
      }
      if (lock.current !== submission || identity.current !== key) return false;
      attempt.current = null;
      if (command.kind === 'initial-deposit' || command.kind === 'deposit' || command.kind === 'redemption' || command.kind === 'distribution' || command.kind === 'reverse') {
        // Wait for a post-commit server read even when the watcher is active.
        // A failed refresh must never turn a successful write into a retry.
        await accounts.refreshAfterMovement(workspace, true).catch(() => undefined);
      }
      if (lock.current !== submission || identity.current !== key) return false;
      return { receipt };
    } catch (cause) {
      if (lock.current === submission && identity.current === key) setError(errorMessage(cause));
      return false;
    } finally {
      if (lock.current === submission) {
        lock.current = null;
        setPending(false);
      }
    }
  }

  return { accounts, key, canWrite, save, pending, error, setError, reference, chooseReference };
}
