import type { BankScope } from '../domain/banks';
import { resolveScopedRecord } from '../domain/banks';
import type { QuickCommand } from '../domain/quickEntries';
import { postMandatoryCycle, createBankBalanceAdjustment, createBankTransfer, createCashWithdrawal, postMovement,
  payCreditPurchase, readBankBalanceAtDate, recordInvestment } from './movements';
import type { AccountClient } from './profiles';

export async function prepareQuickCommit(client: AccountClient, workspace: BankScope, command: QuickCommand): Promise<QuickCommand> {
  if (command.kind !== 'adjustment' || command.balanceRevision !== undefined) return command;
  const { scope } = resolveScopedRecord(workspace, command.ownerRecord);
  const { accountId, date, previousBalanceCents } = command.input;
  const baseline = await readBankBalanceAtDate(client, scope, accountId, date);
  if (baseline.balanceCents !== previousBalanceCents) throw Error('movements/stale-balance');
  return { ...command, balanceRevision: baseline.balanceRevision };
}

export async function commitQuickEntry(client: AccountClient, workspace: BankScope, id: string, command: QuickCommand) {
  const owner = resolveScopedRecord(workspace, command.ownerRecord);
  const { scope } = owner;
  switch (command.kind) {
    case 'movement':
      return postMovement(client, scope, id, command.input);
    case 'cycle':
      return postMandatoryCycle(client, scope, owner.id, command.input, command.installments, command.planned,
        { startingRevision: command.revision, advanceAfterPaid: command.advance, expectedRevision: command.revision });
    case 'credit-payment':
      return payCreditPurchase(client, scope, id, owner.id, command.input);
    case 'withdrawal':
      return createCashWithdrawal(client, scope, id, command.input);
    case 'transfer':
      return createBankTransfer(client, scope, id, command.input, resolveScopedRecord(workspace, command.destinationRecord).scope, command.purpose);
    case 'adjustment':
      if (command.balanceRevision === undefined) throw Error('movements/stale-balance');
      return createBankBalanceAdjustment(client, scope, id, { ...command.input, expectedBalanceRevision: command.balanceRevision });
    case 'investment':
      return recordInvestment(client, scope, id, owner.id, command.investment, command.revision, command.reference);
  }
}
