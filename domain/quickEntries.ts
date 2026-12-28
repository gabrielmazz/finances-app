import { canUseRecordPermission, recordIdForOwner, resolveScopedRecord, type BankAccount, type BankScope } from './banks';
import type { LinkedPermission } from './linkedPermissions';
import type { TagUsageType } from '../utils/tagUsage';
import { applyInvestmentCommand, type InvestmentCommand, type InvestmentPosition } from './investments';
import { civilDate, mandatoryAmount, type MandatoryTemplate } from './mandatory';
import { movementDate, movementEffect, reconcileMovement, validateBankOperation, validateMovement, type BankOperationInput,
  type BankTransferInput, type MovementInput, type MovementType, type ReferenceChoice } from './movements';
import { MAX_ACCOUNT_CENTS, reaisToCents, sumCents, validCents } from './money';
import { financialDateKey } from '../utils/financialCivilDate';
import { getCycleKeyFromDate } from '../utils/mandatoryExpenses';

export const QUICK_ENTRY_TYPES = {
  expense: { label: 'Despesa', permission: 'expense-create' },
  gain: { label: 'Ganho', permission: 'gain-create' },
  'expense-cycle': { label: 'Pagamento obrigatório', permission: 'expense-cycle-confirm' },
  'gain-cycle': { label: 'Recebimento obrigatório', permission: 'gain-cycle-confirm' },
  transfer: { label: 'Transferência', permission: 'transfers' },
  withdrawal: { label: 'Saque', permission: 'withdrawals' },
  // Kept for drafts and receipts created before cash withdrawals used the native withdrawal flow.
  'withdrawal-to-cash': { label: 'Saque', permission: 'transfers' },
  'credit-payment': { label: 'Pagamento de compra no crédito', permission: 'withdrawals' },
  deposit: { label: 'Depósito em dinheiro', permission: 'transfers' },
  adjustment: { label: 'Ajuste de saldo', permission: 'balance-adjustment' },
  'investment-deposit': { label: 'Aporte', permission: null },
  'investment-redemption': { label: 'Resgate de investimento', permission: null },
  'investment-distribution': { label: 'Proventos', permission: null },
  'investment-valuation': { label: 'Atualização de investimento', permission: null },
} as const satisfies Record<string, { label: string; permission: LinkedPermission | null }>;

export type QuickEntryType = keyof typeof QUICK_ENTRY_TYPES;
export type QuickFields = {
  type: QuickEntryType;
  name: string;
  amount: string;
  date: string;
  accountId: string;
  destinationId: string;
  category: string;
  itemId: string;
  installments: string;
  advance: '' | 'yes';
  fees: string;
  explanation: string;
  payment: '' | 'credit' | 'debit';
  gainFormat: '' | 'Variable' | 'External';
  reference: '' | ReferenceChoice;
  destinationReference: '' | ReferenceChoice;
};

export type QuickAdjustment = {
  accountId: string; date: string; targetBalanceCents: number; previousBalanceCents: number; explanation: string;
};

export type QuickCommand =
  | { kind: 'movement'; ownerRecord: string; input: MovementInput }
  | { kind: 'cycle'; ownerRecord: string; input: MovementInput; installments: number; planned: number; revision: number; advance?: true }
  | { kind: 'credit-payment'; ownerRecord: string; input: BankOperationInput }
  | { kind: 'withdrawal'; ownerRecord: string; input: BankOperationInput }
  | { kind: 'transfer'; ownerRecord: string; destinationRecord: string; input: BankTransferInput; purpose?: 'cash-deposit' }
  | { kind: 'adjustment'; ownerRecord: string; input: QuickAdjustment; balanceRevision?: number }
  | { kind: 'investment'; ownerRecord: string; investment: InvestmentCommand; revision: number; reference?: ReferenceChoice };

export type QuickRow = QuickFields & {
  id: string;
  saved?: true;
  error?: string;
  pending?: QuickCommand;
};

export const QUICK_ROW_LIMIT = 100;
export const QUICK_CASH_ID = '$cash';
export const quickToday = () => new Date(financialDateKey(new Date())).toISOString().slice(0, 10);
export const newQuickFields = (type: QuickEntryType = 'expense'): QuickFields => ({
  type, date: quickToday(), name: '', amount: '', accountId: '', destinationId: '', category: '', itemId: '',
  installments: '1', advance: '', fees: '', explanation: '', payment: '', gainFormat: '', reference: '', destinationReference: '',
});

export const isRegularEntry = (type: QuickEntryType): type is MovementType => type === 'expense' || type === 'gain';
export const isCycleEntry = (type: QuickEntryType) => type === 'expense-cycle' || type === 'gain-cycle';
export const isTransferEntry = (type: QuickEntryType) => type === 'transfer' || type === 'deposit' || type === 'withdrawal-to-cash';
export const isInvestmentEntry = (type: QuickEntryType) => QUICK_ENTRY_TYPES[type].permission === null;
export const quickMovementType = (type: QuickEntryType): MovementType => type === 'gain' || type === 'gain-cycle' ? 'gain' : 'expense';
export const adjustmentKey = (accountId: string, date: string) => JSON.stringify([accountId, date]);

type QuickCategory = Pick<MovementInput, 'categoryId' | 'categorySource' | 'isFromMandatory'> & {
  id: string; name: string; usageType?: TagUsageType; iconFamily?: string | null; iconName?: string | null; iconStyle?: string | null;
};
export type QuickTemplate = MandatoryTemplate & { label: string };
export type QuickCreditPurchase = { id: string; name: string; accountId: string; amountCents: number; date: string };
export type QuickPosition = { id: string; name: string; bankId: string; position: InvestmentPosition };
export type QuickOptions = {
  workspace: BankScope;
  banks: readonly BankAccount[];
  categories: Record<MovementType, readonly QuickCategory[]>;
  templates: readonly QuickTemplate[];
  creditPurchases: readonly QuickCreditPurchase[];
  investments: readonly QuickPosition[];
  types: readonly QuickEntryType[];
  extensions: boolean;
  adjustments: Readonly<Record<string, { balanceCents?: number; error?: string }>>;
};

export function quickBanks(options: QuickOptions, type: QuickEntryType, templateId = '', destination = false) {
  const permission = QUICK_ENTRY_TYPES[type].permission;
  const { workspace } = options;
  const templateOwner = templateId && resolveScopedRecord(workspace, templateId).scope.id;
  return options.banks.filter(bank =>
    (!permission || canUseRecordPermission(workspace, bank.id, permission)) &&
    (!templateOwner || bank.scope.id === templateOwner) &&
    (type !== 'adjustment' || bank.scope.kind === 'personal' && bank.openingDate) &&
    (type !== 'deposit' || (destination ? bank.accountType !== 'cash' : bank.accountType === 'cash')) &&
    (type !== 'withdrawal-to-cash' || (destination ? bank.accountType === 'cash' : bank.accountType !== 'cash')));
}

export function quickCategories(options: QuickOptions, type: MovementType, accountId: string) {
  const owner = accountId && accountId !== QUICK_CASH_ID ? resolveScopedRecord(options.workspace, accountId).scope.id : null;
  return options.categories[type].filter(category => !owner || resolveScopedRecord(options.workspace, category.categoryId).scope.id === owner);
}

export function needsQuickReference(bank: BankAccount | undefined, date: string, isCredit = false) {
  return !isCredit && !!bank?.referenceAt && date === new Date(financialDateKey(bank.referenceAt)).toISOString().slice(0, 10);
}

type Effect = { bankId: string; date: string; cents: number };
export type QuickPreview = { command: QuickCommand; effects: Effect[]; amount: number; accounts: string[] };
export type QuickPreviewResult = { preview?: QuickPreview; issue?: string };

function cashEffect(bank: BankAccount, input: Pick<MovementInput, 'date' | 'paymentMethod' | 'referenceTreatment'>,
  amountCents: number, type: MovementType): Effect {
  const reconciled = reconcileMovement(bank, input);
  return { bankId: bank.id, date: input.date, cents: movementEffect({ ...reconciled, accountId: bank.id, status: 'posted', type, amountCents }, bank.id) };
}

function prepareInvestment(row: QuickRow, options: QuickOptions, positions: Map<string, InvestmentPosition>): QuickPreview {
  const investment = options.investments.find(item => item.id === row.itemId);
  if (!investment) throw Error('quick/investment');
  const previous = positions.get(investment.id) ?? investment.position;
  const kind = row.type === 'investment-deposit' ? 'deposit' : row.type === 'investment-redemption' ? 'redemption'
    : row.type === 'investment-distribution' ? 'distribution' : 'valuation';
  const amount = reaisToCents(row.amount);
  const input = kind === 'redemption' || kind === 'distribution'
    ? { kind, amount, fees: row.fees ? reaisToCents(row.fees) : 0, date: row.date } as const
    : { kind, amount, date: row.date } as const;
  applyInvestmentCommand(previous, input);
  const bank = options.banks.find(item => item.id === investment.bankId);
  if (!bank && kind !== 'valuation') throw Error('movements/invalid-account');
  const effects = bank && kind !== 'valuation'
    ? [cashEffect(bank, { date: row.date, referenceTreatment: row.reference || undefined }, amount, kind === 'deposit' ? 'expense' : 'gain')] : [];
  const command: QuickCommand = { kind: 'investment', ownerRecord: investment.id, investment: input, revision: previous.revision, reference: row.reference || undefined };
  return { command, effects, amount, accounts: bank ? [bank.id] : [] };
}

function prepareRow(row: QuickRow, options: QuickOptions, effects: Effect[], templates: Map<string, QuickTemplate>,
  positions: Map<string, InvestmentPosition>, paidPurchases: Set<string>): QuickPreview {
  if (!options.types.includes(row.type)) throw Error('relationships/operation-denied');
  movementDate(row.date);
  if (isInvestmentEntry(row.type)) return prepareInvestment(row, options, positions);
  if (row.type === 'credit-payment') {
    const purchase = options.creditPurchases.find(item => item.id === row.itemId);
    if (!purchase || paidPurchases.has(purchase.id) || row.date < purchase.date) throw Error('movements/invalid-credit-purchase');
    const purchaseBank = options.banks.find(item => item.id === purchase.accountId);
    const bank = quickBanks(options, row.type).find(item => item.id === (row.accountId || purchase.accountId) && item.scope.id === purchaseBank?.scope.id);
    if (!purchaseBank || !bank) throw Error('movements/invalid-account');
    const input = validateBankOperation({ accountId: resolveScopedRecord(options.workspace, bank.id).id,
      date: row.date, explanation: row.explanation, amountCents: purchase.amountCents,
      referenceTreatment: row.reference || undefined });
    return { command: { kind: 'credit-payment', ownerRecord: purchase.id, input }, amount: input.amountCents,
      accounts: [bank.id], effects: [cashEffect(bank, input, input.amountCents, 'expense')] };
  }
  const isRegular = isRegularEntry(row.type), cycle = isCycleEntry(row.type);
  const cash = isRegular && options.extensions && row.accountId === QUICK_CASH_ID;
  const template = cycle ? templates.get(row.itemId) : undefined;
  if (cycle && !template) throw Error('quick/template');
  const bank = quickBanks(options, row.type, template?.id).find(item => item.id === row.accountId);
  if (!cash && !bank) throw Error('movements/invalid-account');
  const account = bank && resolveScopedRecord(options.workspace, bank.id);
  const common = { accountId: account ? account.id : null, date: row.date, explanation: row.explanation };
  const reference = row.reference || undefined;
  const accounts = bank ? [bank.id] : [];

  if (row.type === 'adjustment' && bank && account) {
    const baseline = options.adjustments[adjustmentKey(bank.id, row.date)];
    if (baseline?.error) throw Error(baseline.error);
    if (baseline?.balanceCents === undefined) throw Error('quick/adjustment-loading');
    if (!bank.openingDate || row.date < bank.openingDate ||
        (bank.referenceAt && movementDate(row.date).getTime() < financialDateKey(bank.referenceAt))) throw Error('movements/before-opening');
    const previousBalanceCents = sumCents([baseline.balanceCents, ...effects.filter(item => item.bankId === bank.id && item.date <= row.date).map(item => item.cents)]);
    const targetBalanceCents = reaisToCents(row.amount);
    const difference = targetBalanceCents - previousBalanceCents;
    if (!validCents(previousBalanceCents) || !validCents(difference) || difference === 0) throw Error('movements/invalid-adjustment');
    if (targetBalanceCents < 0 && row.explanation.trim().length < 3) throw Error('movements/invalid-adjustment-reason');
    validateBankOperation({ ...common, accountId: account.id, amountCents: Math.abs(difference) });
    return { command: { kind: 'adjustment', ownerRecord: bank.id,
      input: { ...common, accountId: account.id, previousBalanceCents, targetBalanceCents } },
      effects: [{ bankId: bank.id, date: row.date, cents: difference }], amount: Math.abs(difference), accounts };
  }

  const installments = template ? Number(row.installments) : 1;
  const planned = template ? mandatoryAmount(template, installments) : undefined;
  const amount = template && !row.amount.trim() ? planned! : reaisToCents(row.amount);
  const amountFields = { ...common, amountCents: amount, referenceTreatment: reference };
  if (bank && (isTransferEntry(row.type) || row.type === 'withdrawal')) {
    const input = validateBankOperation({ ...amountFields, accountId: account!.id });
    const out = cashEffect(bank, input, amount, 'expense');
    if (row.type === 'withdrawal') return { command: { kind: 'withdrawal', ownerRecord: bank.id, input }, effects: [out], amount, accounts };
    const destination = quickBanks(options, row.type, '', true).find(item => item.id === row.destinationId && item.id !== bank.id);
    if (!destination) throw Error(row.destinationId === bank.id ? 'movements/same-account' : 'quick/destination');
    const incoming = cashEffect(destination, { date: row.date, referenceTreatment: row.destinationReference || undefined }, amount, 'gain');
    return { command: { kind: 'transfer', ownerRecord: bank.id, destinationRecord: destination.id,
      input: { ...input, destinationAccountId: resolveScopedRecord(options.workspace, destination.id).id, destinationReferenceTreatment: row.destinationReference || undefined },
      ...(row.type === 'deposit' ? { purpose: 'cash-deposit' as const } : {}) },
      effects: [out, incoming], amount, accounts: [...accounts, destination.id] };
  }

  const type = quickMovementType(row.type);
  const category = template ?? quickCategories(options, type, row.accountId).find(item => item.id === row.category);
  if (!category) throw Error('movements/invalid-category');
  const ownerRecord = template?.id ?? bank?.id ?? category.categoryId;
  const owner = resolveScopedRecord(options.workspace, ownerRecord).scope;
  const paymentMethod = template ? template.paymentMethod : options.extensions && type === 'expense' && bank ? row.payment || 'debit' : undefined;
  const input = validateMovement({ ...amountFields, name: template?.name ?? row.name, type,
    categoryId: recordIdForOwner(options.workspace, owner, category.categoryId), categorySource: category.categorySource,
    ...(template || ('isFromMandatory' in category && category.isFromMandatory) ? { isFromMandatory: true } : {}),
    paymentMethod, paymentFormats: type === 'gain' && row.gainFormat ? [row.gainFormat] : [] });
  const changes = bank ? [cashEffect(bank, input, amount, type)] : [];
  if (!template) return { command: { kind: 'movement', ownerRecord, input }, effects: changes, amount, accounts };

  const cycleKey = getCycleKeyFromDate(civilDate(row.date));
  const samePaidCycle = cycleKey === template.lastCycle && !!template.lastMovementDate;
  const advance = row.advance === 'yes';
  if (template.lastCycle && (cycleKey < template.lastCycle || samePaidCycle && !advance))
    throw Error('mandatory/cycle-already-confirmed');
  if (advance && (!options.extensions || !samePaidCycle || template.installmentTotal === null))
    throw Error('mandatory/cycle-unavailable');
  if (amount !== planned && (!options.extensions || installments !== 1 || !canUseRecordPermission(options.workspace, template.id, type + '-cycle-adjust' as LinkedPermission)))
    throw Error('relationships/operation-denied');
  return { command: { kind: 'cycle', ownerRecord, input, installments, planned: planned!, revision: template.revision, ...(advance ? { advance: true as const } : {}) }, effects: changes, amount, accounts };
}

export function previewQuickEntries(rows: readonly QuickRow[], options: QuickOptions) {
  const results = new Map<string, QuickPreviewResult>();
  const templates = new Map(options.templates.map(item => [item.id, item]));
  const positions = new Map<string, InvestmentPosition>();
  const balances = new Map(options.banks.map(bank => [bank.id, bank.balanceInCents ?? 0]));
  const effects: Effect[] = [];
  const paidPurchases = new Set<string>();
  for (const row of rows) {
    if (row.saved || row.pending) continue;
    try {
      const preview = prepareRow(row, options, effects, templates, positions, paidPurchases);
      const { command } = preview;
      const changes = preview.effects.map(effect => ({ ...effect, balance: balances.get(effect.bankId)! + effect.cents }));
      for (const change of changes) {
        if (Math.abs(change.balance) > MAX_ACCOUNT_CENTS) throw Error('movements/amount-limit');
        if (change.balance < 0 && (command.kind === 'credit-payment' || change.cents < 0 && ['withdrawal', 'transfer', 'investment', 'cycle'].includes(command.kind)))
          throw Error('movements/insufficient-balance');
      }
      if (command.kind === 'cycle') {
        const template = templates.get(command.ownerRecord)!;
        templates.set(template.id, { ...template, revision: template.revision + 1, lastMovementDate: row.date,
          lastCycle: getCycleKeyFromDate(civilDate(row.date)),
          installmentsCompleted: template.installmentsCompleted + (template.installmentTotal === null ? 0 : command.installments) });
      }
      if (command.kind === 'investment') {
        const previous = positions.get(command.ownerRecord) ?? options.investments.find(item => item.id === command.ownerRecord)!.position;
        positions.set(command.ownerRecord, applyInvestmentCommand(previous, command.investment));
      }
      if (command.kind === 'credit-payment') paidPurchases.add(command.ownerRecord);
      for (const change of changes) balances.set(change.bankId, change.balance);
      effects.push(...preview.effects);
      results.set(row.id, { preview });
    } catch (error) {
      results.set(row.id, { issue: error instanceof Error ? error.message : 'quick/invalid' });
    }
  }
  return results;
}

export function summarizeQuickEntries(previews: Iterable<QuickPreviewResult>) {
  let expenses = 0, gains = 0, transfers = 0, impact = 0;
  const accounts = new Set<string>();
  for (const { preview } of previews) {
    if (!preview) continue;
    const { amount, command } = preview;
    if (command.kind === 'transfer') transfers += amount;
    if (command.kind === 'movement' || command.kind === 'cycle') {
      if (command.input.type === 'expense') expenses += amount;
      else gains += amount;
    }
    for (const effect of preview.effects) impact += effect.cents;
    for (const account of preview.accounts) accounts.add(account);
  }
  return { expenses, gains, transfers, impact, accounts };
}
