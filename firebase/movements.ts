import { collection, deleteField, doc, documentId, getDocFromServer, getDocsFromServer, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, startAfter, Timestamp, where, type QueryConstraint, type DocumentReference, type QueryDocumentSnapshot, type QuerySnapshot } from 'firebase/firestore';
import type { AccountClient } from './profiles';
import { bankContextKey, readBank, requireBankEnvironment, requireBankReadEnvironment, usesCanonicalRead } from './banks';
import { LOCAL_PROJECT_ID, OFFICIAL_PROJECT_ID, investmentWritesEnabled, usesCanonicalFinance } from './config';
import { measureRead } from './diagnostics';
import { readCategory, resolveHistoricalCategory } from './categories';
import { categorySupports } from '../domain/categories';
import { canUseLinkedPermission, canUseRecordPermission, ownerBankScope, requireLinkedPermission, parseBank, resolveScopedRecord, scopedRecordId, validId, type BankAccount, type BankScope } from '../domain/banks';
import { investmentEvents, investmentRef, parseInvestmentPosition } from './investments';
import { applyInvestmentCommand, reverseInvestmentEvent, type InvestmentCommand } from '../domain/investments';
import { validCents } from '../domain/money';
import { civilDateKey, financialDateKey, financialDayStart, financialTime, toFinancialCivilDate } from '../utils/financialCivilDate';
import { isTagVisibleInRegularUsageList } from '../utils/tagUsage';
import { getCycleKeyFromDate } from '../utils/mandatoryExpenses';
import { civilDate, mandatoryAmount } from '../domain/mandatory';
import { mandatoryRef, parseMandatory } from './mandatory';
import { CASH_DEPOSIT_MOVEMENT_NAME, CASH_HISTORY_ID, MovementReferenceConfirmationRequired, reconcileMovement, movementDate, movementEffect, movementInstant, validateBankOperation, validateMovement, type BankLedgerInput, type BankOperationInput, type BankTransferInput, type LedgerEntry, type LedgerInput, type Movement, type MovementInput } from '../domain/movements';

function movements(client: AccountClient, scope: BankScope) {
  requireBankReadEnvironment(client, scope);
  return collection(client.db, 'financialContexts', bankContextKey(scope), 'movements');
}

// A server-confirmed commit invalidates every affected account, including old
// statement dates and cancellations that leave the posted movements query.
export function watchMovementChanges(client: AccountClient, scope: BankScope, onChange: (initial: boolean) => void) {
  const latest = query(movements(client, scope), orderBy('updatedAt', 'desc'), limit(1));
  let last: string | undefined;
  return onSnapshot(latest, { includeMetadataChanges: true }, snapshot => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites || client.auth.currentUser?.uid !== scope.uid) return;
    const movement = snapshot.docs[0];
    const stamp = movement?.data().updatedAt as Timestamp | undefined;
    const key = JSON.stringify([movement?.id, stamp?.seconds, stamp?.nanoseconds, movement?.data().revision]);
    if (key === last) return;
    const initial = last === undefined;
    last = key;
    onChange(initial);
  }, () => { /* Scoped queries surface read errors and the group watcher handles revocation. */ });
}
function movementRef(client: AccountClient, scope: BankScope, id: string) {
  if (!/^[A-Za-z0-9]{20}(-credit|-\d{4}-(0[1-9]|1[0-2])(?:-a[1-9][0-9]{0,9})?)?$/.test(id)) throw Error('movements/invalid-id');
  return doc(movements(client, scope), id);
}
function accountRef(client: AccountClient, scope: BankScope, id: string) {
  if (!/^[A-Za-z0-9]{20}$/.test(id)) throw Error('movements/invalid-account');
  return doc(client.db, 'financialContexts', bankContextKey(scope), 'bankAccounts', id);
}
function parseLedgerEntry(id: string, data: Record<string, any>, scope: BankScope): LedgerEntry {
  if (data.scopeKind !== scope.kind || data.scopeId !== scope.id || data.schemaVersion !== 1 || !['posted', 'cancelled'].includes(data.status) || !Number.isSafeInteger(data.revision) || data.revision < 0 || typeof data.date?.toDate !== 'function') throw Error('movements/incompatible');
  const date = data.date.toDate().toISOString().slice(0, 10);
  // Firestore already checked the posting time. Other devices can have a lagging clock.
  const latest = Number.POSITIVE_INFINITY;
  let time: string | undefined;
  if (data.occurredAt !== undefined) {
    if (typeof data.occurredAt?.toDate !== 'function') throw Error('movements/incompatible');
    const instant = data.occurredAt.toDate();
    time = financialTime(instant);
    if (movementInstant(date, time, latest).getTime() !== instant.getTime() || data.occurredAt.nanoseconds !== 0) throw Error('movements/incompatible');
  }
  const common = { name: data.name, type: data.type, amountCents: data.amountCents, accountId: data.accountId, date,
    ...(time ? { time } : {}), ...(data.referenceTreatment !== undefined ? { referenceTreatment: data.referenceTreatment } : {}),
    explanation: data.explanation, paymentFormats: data.paymentFormats };
  const metadata = { id, status: data.status, revision: data.revision };
  if (data.operation === undefined) {
    const movement = validateMovement({ ...common, categoryId: data.categoryId, categorySource: data.categorySource, paymentMethod: data.paymentMethod, ...(data.isFromMandatory === true ? { isFromMandatory: true } : {}) }, latest);
    const paymentId = data.creditPaymentMovementId;
    if (paymentId !== undefined && (!/^[A-Za-z0-9]{20}$/.test(paymentId) || movement.paymentMethod !== 'credit')) throw Error('movements/incompatible');
    return { ...metadata, ...movement, ...(paymentId ? { creditPaymentMovementId: paymentId } : {}) };
  }
  const operation: unknown = data.operation;
  const bankOperation = { ...common, ...validateBankOperation(common, latest) };
  if (operation === 'cash-withdrawal' && data.type === 'expense') return { ...metadata, ...bankOperation, operation };
  if (operation === 'credit-card-payment' && data.type === 'expense' && /^[A-Za-z0-9]{20}(-[0-9]{4}-(0[1-9]|1[0-2])(-a[1-9][0-9]{0,9})?)?$/.test(data.creditPurchaseId))
    return { ...metadata, ...bankOperation, operation, creditPurchaseId: data.creditPurchaseId };
  if ((operation === 'transfer-out' || operation === 'transfer-in') && data.type === (operation === 'transfer-out' ? 'expense' : 'gain') && /^[A-Za-z0-9]{20}$/.test(data.transferId)) {
    return { ...metadata, ...bankOperation, operation, transferId: data.transferId,
      ...(data.counterpartyOwnerId ? { counterpartyOwnerId: data.counterpartyOwnerId } : {}) };
  }
  if ((operation === 'investment-deposit' || operation === 'investment-redemption' || operation === 'investment-distribution') &&
      data.type === (operation === 'investment-deposit' ? 'expense' : 'gain') && validId(data.investmentId))
    return { ...metadata, ...bankOperation, operation, investmentId: data.investmentId };
  if (operation === 'balance-adjustment' && data.scopeKind === 'personal' &&
      validCents(data.adjustmentPreviousBalanceCents) && validCents(data.adjustmentTargetBalanceCents)) {
    const difference = data.adjustmentTargetBalanceCents - data.adjustmentPreviousBalanceCents;
    if (!validCents(difference) || difference === 0 || data.amountCents !== Math.abs(difference) ||
        data.type !== (difference > 0 ? 'gain' : 'expense') || (data.adjustmentTargetBalanceCents < 0 && data.explanation.trim().length < 3))
      throw Error('movements/incompatible');
    return { ...metadata, ...bankOperation, operation, adjustmentPreviousBalanceCents: data.adjustmentPreviousBalanceCents,
      adjustmentTargetBalanceCents: data.adjustmentTargetBalanceCents };
  }
  throw Error('movements/incompatible');
}
function parseMovement(id: string, data: Record<string, any>, scope: BankScope): Movement {
  if (typeof data.historicalSourcePath === 'string') throw Error('movements/unsupported-edit');
  const entry = parseLedgerEntry(id, data, scope);
  if ('operation' in entry) throw Error('movements/unsupported-edit');
  return entry;
}
async function checkCategory(client: AccountClient, scope: BankScope, value: MovementInput) {
  const category = await readCategory(client, scope, { id: value.categoryId, source: value.categorySource });
  const mandatory = value.type === 'gain' ? category.isMandatoryGain : category.isMandatoryExpense;
  if (!categorySupports(category, value.type) || (value.isFromMandatory && !mandatory)) throw Error('movements/invalid-category');
  return mandatory && !isTagVisibleInRegularUsageList(category, value.type);
}

function matchesPostedInput(entry: LedgerEntry, expected: LedgerInput) {
  const { id, status, revision, ...current } = entry;
  if (!('operation' in current) && 'creditPaymentMovementId' in current && !('creditPaymentMovementId' in expected)) delete current.creditPaymentMovementId;
  if (expected.referenceTreatment === undefined) delete current.referenceTreatment;
  return status === 'posted' && Object.keys(current).length === Object.keys(expected).length
    && Object.entries(current).every(([key, value]) => JSON.stringify(value) === JSON.stringify(Reflect.get(expected, key)));
}

function ledgerFields({ time, ...value }: LedgerInput) {
  return { ...value, date: Timestamp.fromDate(movementDate(value.date)),
    ...(time ? { occurredAt: Timestamp.fromDate(movementInstant(value.date, time)) } : {}) };
}

export { MovementReferenceConfirmationRequired } from '../domain/movements';

// A competing commit can reach Rules before the SDK reports ABORTED. Retry
// only when a server-confirmed account revision actually changed.
async function withBalanceRetry<T>(client: AccountClient, scope: BankScope, action: (observe: (id: string, revision: number, owner?: BankScope) => void) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const observed = new Map<string, { ref: DocumentReference; revision: number }>();
    try {
      return await action((id, revision, owner = scope) => {
        const ref = accountRef(client, owner, id);
        observed.set(ref.path, { ref, revision });
      });
    }
    catch (error) {
      if (attempt >= 2 || !error || typeof error !== 'object' || !('code' in error) || error.code !== 'permission-denied' || !observed.size) throw error;
      let changed = false;
      try {
        for (const { ref, revision } of observed.values()) {
          const latest = await getDocFromServer(ref);
          if (latest.exists() && (latest.data().balanceRevision ?? 0) !== revision) changed = true;
        }
      } catch { throw error; }
      if (!changed) throw error;
    }
  }
}
export function newMovementId(client: AccountClient, scope: BankScope) {
  requireBankEnvironment(client, scope);
  return doc(movements(client, scope)).id;
}
export async function readMovement(client: AccountClient, scope: BankScope, id: string): Promise<Movement> {
  if (scope.owners) {
    const target = resolveScopedRecord(scope, id);
    const movement = await readMovement(client, target.scope, target.id);
    return { ...movement, id, categoryId: scopedRecordId(target.scope.id, movement.categoryId),
      accountId: movement.accountId ? scopedRecordId(target.scope.id, movement.accountId) : null };
  }
  const snap = await getDocFromServer(movementRef(client, scope, id));
  requireBankReadEnvironment(client, scope);
  if (!snap.exists()) throw Error('movements/not-found');
  return parseMovement(snap.id, snap.data(), scope);
}
export type CreditCardInvoiceSummary = { amountInCents: number; purchaseCount: number };

export async function readCreditCardOutstandingByAccount(client: AccountClient, workspace: BankScope): Promise<Record<string, CreditCardInvoiceSummary>> {
  if (workspace.owners) {
    // A linked workspace is a client-side composition (its ID contains ':'),
    // not a Firestore context. Validate each real context and read it once.
    if (client.auth.currentUser?.uid !== workspace.uid) throw Error('session/changed');
    const owners = workspace.owners;
    if (workspace.kind !== 'personal' || !owners.some(owner => owner.id === workspace.uid) ||
        owners.some(owner => !validId(owner.id)) || new Set(owners.map(owner => owner.id)).size !== owners.length)
      throw Error('banks/invalid-context');
    const scopes = owners.map(owner => ownerBankScope(workspace, owner.id));
    const results = await Promise.all(scopes.map(scope => readCreditCardOutstandingByAccount(client, scope)));
    const totals: Record<string, CreditCardInvoiceSummary> = {};
    results.forEach((result, index) => Object.entries(result).forEach(([accountId, cents]) => {
      totals[scopedRecordId(scopes[index].id, accountId)] = cents;
    }));
    if (client.auth.currentUser?.uid !== workspace.uid) throw Error('session/changed');
    return totals;
  }
  const totals: Record<string, CreditCardInvoiceSummary> = {};
  for await (const entry of readOpenCreditPurchases(client, workspace)) {
    const summary = totals[entry.accountId] ?? { amountInCents: 0, purchaseCount: 0 };
    const next = summary.amountInCents + entry.amountCents;
    if (!validCents(next)) throw Error('movements/amount-limit');
    totals[entry.accountId] = { amountInCents: next, purchaseCount: summary.purchaseCount + 1 };
  }
  return totals;
}

export async function* readOpenCreditPurchases(client: AccountClient, scope: BankScope, isCurrent = () => true) {
  requireBankReadEnvironment(client, scope);
  let cursor: QueryDocumentSnapshot | null = null;
  while (isCurrent()) {
    const constraints: QueryConstraint[] = [where('paymentMethod', '==', 'credit'), orderBy(documentId()), limit(MAX_PAGE_SIZE)];
    const page: QuerySnapshot = await getDocsFromServer(query(movements(client, scope), ...constraints, ...(cursor ? [startAfter(cursor)] : [])));
    requireBankReadEnvironment(client, scope);
    if (!isCurrent()) return;
    for (const item of page.docs) {
      const data = item.data();
      if (data.status !== 'posted') continue;
      const entry = parseLedgerEntry(item.id, data, scope);
      if ('operation' in entry || entry.paymentMethod !== 'credit' || entry.creditPaymentMovementId || !entry.accountId) continue;
      yield { id: entry.id, name: entry.name, accountId: entry.accountId, amountCents: entry.amountCents,
        date: entry.date, historical: !!data.historicalSourcePath };
    }
    if (page.size < MAX_PAGE_SIZE) break;
    cursor = page.docs[page.docs.length - 1];
  }
}
type TimelinePosition = { date: Timestamp; id: string };
type MovementOrder = { day: number; createdAt?: Timestamp; id: string; source?: string };
const MAX_PAGE_SIZE = 20;
const MAX_PAGE_READS = 4;

function compareMovementOrder(a: MovementOrder, b: MovementOrder, descendingId = false) {
  const aSeconds = a.createdAt?.seconds ?? Number.MIN_SAFE_INTEGER;
  const bSeconds = b.createdAt?.seconds ?? Number.MIN_SAFE_INTEGER;
  const idOrder = a.id === b.id ? 0 : a.id < b.id ? -1 : 1;
  return b.day - a.day || bSeconds - aSeconds || (b.createdAt?.nanoseconds ?? 0) - (a.createdAt?.nanoseconds ?? 0)
    || (descendingId ? -idOrder : idOrder)
    || (a.source === b.source ? 0 : (a.source ?? '') < (b.source ?? '') ? -1 : 1);
}

// A legacy instant may belong to an earlier São Paulo day than its UTC day.
function unreadDay(after: TimelinePosition | null, exhausted: boolean) {
  return exhausted ? -Infinity : after ? Math.floor(after.date.seconds / 86400) * 86400000 : Infinity;
}

type PendingLedgerEntry = MovementOrder & { entry: LedgerEntry };
export type MovementCursor = { after: TimelinePosition | null; exhausted: boolean; pending: PendingLedgerEntry[] };
export async function readMovementPage(client: AccountClient, scope: BankScope, filters: { accountId?: string; type?: MovementInput['type']; from?: Date; to?: Date }, cursor?: MovementCursor | null) {
  const constraints: QueryConstraint[] = [where('status', '==', 'posted')];
  if (filters.accountId) constraints.push(where('accountId', '==', filters.accountId));
  if (filters.type) constraints.push(where('type', '==', filters.type));
  if (filters.from) constraints.push(where('date', '>=', Timestamp.fromDate(filters.from)));
  if (filters.to) constraints.push(where('date', '<', Timestamp.fromDate(filters.to)));
  constraints.push(orderBy('date', 'desc'), orderBy(documentId()), limit(MAX_PAGE_SIZE));
  let after = cursor?.after ?? null, exhausted = cursor?.exhausted ?? false;
  const pending = [...(cursor?.pending ?? [])];
  for (let reads = 0; reads < MAX_PAGE_READS && !exhausted && pending.filter(item => item.day > unreadDay(after, exhausted)).length < MAX_PAGE_SIZE; reads++) {
    const position = after ? [startAfter(after.date, after.id)] : [];
    const snap = await getDocsFromServer(query(movements(client, scope), ...constraints, ...position));
    requireBankReadEnvironment(client, scope);
    for (const item of snap.docs) {
      const data = item.data();
      const entry = parseLedgerEntry(item.id, data, scope);
      const day = typeof data.historicalSourcePath === 'string' ? financialDateKey(data.date.toDate()) : movementDate(entry.date, Infinity).getTime();
      pending.push({ entry, day, createdAt: data.createdAt, id: item.id });
    }
    const last = snap.docs.at(-1);
    if (last) after = { date: last.data().date, id: last.id };
    exhausted = snap.size < MAX_PAGE_SIZE;
  }
  pending.sort(compareMovementOrder);
  const firstUnready = pending.findIndex(item => item.day <= unreadDay(after, exhausted));
  const items = pending.splice(0, firstUnready < 0 ? MAX_PAGE_SIZE : Math.min(firstUnready, MAX_PAGE_SIZE)).map(item => item.entry);
  return { items, cursor: !exhausted || pending.length ? { after, exhausted, pending } : null };
}

export async function readBankBalanceAtDate(client: AccountClient, scope: BankScope, accountId: string, date: string) {
  requireBankReadEnvironment(client, scope);
  movementDate(date);
  const verified = await readBank(client, scope, { id: accountId, source: 'new' });
  if (verified.status !== 'active' || verified.balanceInCents === null || !verified.openingDate) throw Error('movements/invalid-account');
  if (date < verified.openingDate || (verified.referenceAt && movementDate(date).getTime() < financialDateKey(verified.referenceAt)))
    throw Error('movements/before-opening');

  for (let attempt = 0; attempt < 3; attempt++) {
    const accountSnap = await getDocFromServer(accountRef(client, scope, accountId));
    requireBankReadEnvironment(client, scope);
    if (!accountSnap.exists()) throw Error('movements/invalid-account');
    const account = parseBank(accountSnap.id, 'new', accountSnap.data(), scope);
    if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
    const balanceRevision = accountSnap.data().balanceRevision ?? 0;
    if (!Number.isSafeInteger(balanceRevision) || balanceRevision < 0) throw Error('movements/incompatible');

    const from = new Date(`${date}T00:00:00.000Z`);
    from.setUTCDate(from.getUTCDate() + 1);
    let cursor: MovementCursor | null = null;
    let laterEffect = 0n;
    do {
      const page = await readMovementPage(client, scope, { accountId, from }, cursor);
      for (const movement of page.items) laterEffect += BigInt(movementEffect(movement, accountId));
      cursor = page.cursor;
    } while (cursor);

    const latest = await getDocFromServer(accountRef(client, scope, accountId));
    requireBankReadEnvironment(client, scope);
    if (!latest.exists()) throw Error('movements/invalid-account');
    if ((latest.data().balanceRevision ?? 0) !== balanceRevision) continue;
    const base = BigInt(account.balanceInCents) - laterEffect;
    if (base > 9_000_000_000_000n || base < -9_000_000_000_000n) throw Error('movements/amount-limit');
    return { balanceCents: Number(base), balanceRevision };
  }
  throw Error('movements/stale-balance');
}

export async function postMovement(client: AccountClient, scope: BankScope, id: string, input: MovementInput) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, `${input.type}-create`);
  if (!/^[A-Za-z0-9]{20}$/.test(id)) throw Error('movements/invalid-id');
  const value = validateMovement(input);
  const existing = await getDocFromServer(movementRef(client, scope, id));
  requireBankEnvironment(client, scope);
  if (existing.exists()) {
    const current = parseMovement(id, existing.data(), scope);
    if (!value.isFromMandatory && current.isFromMandatory) value.isFromMandatory = true;
    if (!matchesPostedInput(current, value)) throw Error('movements/operation-conflict');
    return current;
  }
  if (await checkCategory(client, scope, value)) value.isFromMandatory = true;
  await createLedgerEntries(client, scope, [{ id, value }]);
}

export async function createMovement(client: AccountClient, scope: BankScope, id: string, input: MovementInput) {
  return await postMovement(client, scope, id, input) ?? readMovement(client, scope, id);
}

type MandatoryCycleOptions = { advanceAfterPaid?: boolean; expectedRevision?: number; startingRevision?: number };

export async function postMandatoryCycle(client: AccountClient, scope: BankScope, templateId: string, input: MovementInput, installments = 1, expectedCents?: number,
  options: MandatoryCycleOptions = {}) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, `${input.type}-cycle-confirm`);
  const value = validateMovement({ ...input, isFromMandatory: true });
  if (!value.accountId) throw Error('movements/invalid-format');
  const cycle = getCycleKeyFromDate(civilDate(value.date));
  if (options.advanceAfterPaid && (!Number.isSafeInteger(options.expectedRevision) || options.expectedRevision! < 0)) throw Error('mandatory/conflict');
  const id = options.advanceAfterPaid ? `${templateId}-${cycle}-a${options.expectedRevision! + 1}` : `${templateId}-${cycle}`;
  const template = mandatoryRef(client, scope, templateId), bank = accountRef(client, scope, value.accountId);
  await withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const plan = await tx.get(template);
    requireBankEnvironment(client, scope);
    if (!plan.exists()) throw Error('mandatory/not-found');
    const current = parseMandatory(templateId, plan.data());
    const ref = movementRef(client, scope, id);
    const [previous, account] = await Promise.all([tx.get(ref), tx.get(bank)]);
    if (previous.exists() && previous.data().status === 'posted') {
      if (previous.data().installmentCount === installments && matchesPostedInput(parseMovement(id, previous.data(), scope), value)) return;
      throw Error('mandatory/cycle-already-confirmed');
    }
    if (options.startingRevision !== undefined && current.revision !== options.startingRevision) throw Error('mandatory/conflict');
    if (options.advanceAfterPaid && (current.revision !== options.expectedRevision || current.lastCycle !== cycle || !current.lastMovementDate))
      throw Error('mandatory/conflict');
    if (!current.isActive || (current.lastCycle && cycle < current.lastCycle)) throw Error('mandatory/cycle-unavailable');
    if (current.lastCycle === cycle && current.lastMovementDate && !options.advanceAfterPaid) throw Error('mandatory/cycle-already-confirmed');
    if (options.advanceAfterPaid && current.lastCycle !== cycle) throw Error('mandatory/cycle-unavailable');
    if ((current.paymentMethod === 'credit') !== (value.paymentMethod === 'credit')) throw Error('mandatory/payment-method-conflict');
    const planned = mandatoryAmount(current, installments);
    if (value.type !== current.type || value.name !== current.name || value.categoryId !== current.categoryId || value.categorySource !== current.categorySource ||
        (expectedCents !== undefined && expectedCents !== planned) ||
        (value.amountCents !== planned && expectedCents !== planned)) throw Error('mandatory/conflict');
    if (value.amountCents !== planned) requireLinkedPermission(scope, `${value.type}-cycle-adjust`);
    if (!account.exists()) throw Error('movements/invalid-account');
    const accountData = account.data(), parsed = parseBank(account.id, 'new', accountData, scope);
    if (parsed.status !== 'active' || parsed.balanceInCents === null) throw Error('movements/invalid-account');
    const reconciled = reconcileMovement(parsed, value);
    const posted = { ...reconciled, status: 'posted' as const };
    const balance = parsed.balanceInCents + movementEffect(posted, account.id);
    if (!validCents(balance)) throw Error('movements/amount-limit');
    const fields = ledgerFields(reconciled);
    observe(account.id, accountData.balanceRevision ?? 0);
    tx.update(bank, { balanceCents: balance, balanceRevision: (accountData.balanceRevision ?? 0) + 1, lastMovementId: id });
    const cancelled = previous.data();
    const audit = cancelled?.reversalHistory ?? [];
    if (audit.length >= 50) throw Error('mandatory/reversal-limit');
    const reversalHistory = cancelled && (cancelled.plannedInstallmentCents !== undefined || audit.length) ? [...audit, {
      revision: cancelled.revision, date: cancelled.date, amountCents: cancelled.amountCents, accountId: cancelled.accountId,
      plannedInstallmentCents: cancelled.plannedInstallmentCents ?? null, installmentCount: cancelled.installmentCount,
      cancelledAt: cancelled.updatedAt, cancelledBy: cancelled.updatedBy,
    }] : null;
    const previousMandatoryMovementId = current.lastMovementId ?? (current.lastCycle && current.lastMovementDate ? `${templateId}-${current.lastCycle}` : null);
    const previousData = plan.data();
    const modernCycle = options.advanceAfterPaid || Object.prototype.hasOwnProperty.call(previousData, 'lastMovementId');
    const previousMandatorySnapshot = previousMandatoryMovementId ? {
      previousMandatoryState: {
        cycle: current.lastCycle, date: previousData.lastMovementDate ?? null, amountCents: current.lastAmountCents,
        installments: current.lastInstallments, cycleAmountCents: current.lastCycleAmountCents ?? current.lastAmountCents,
        cycleInstallments: current.lastCycleInstallments,
      },
    } : {};
    const sameCycle = current.lastCycle === cycle && current.lastMovementDate !== null;
    const cycleAmountCents = (sameCycle ? current.lastCycleAmountCents ?? current.lastAmountCents ?? 0 : 0) + value.amountCents;
    const cycleInstallments = (sameCycle ? current.lastCycleInstallments ?? current.lastInstallments : 0) + installments;
    tx.set(ref, { schemaVersion: 1, scopeKind: scope.kind, scopeId: scope.id, ...fields, status: 'posted', recurringTemplateId: templateId,
      installmentCount: installments, ...(reversalHistory ? { reversalHistory } : {}), ...(value.amountCents !== planned ? { plannedInstallmentCents: planned } : {}), revision: previous.exists() ? previous.data().revision + 1 : 0,
      ...(modernCycle ? { previousMandatoryMovementId, ...previousMandatorySnapshot, mandatoryCycleAmountCents: cycleAmountCents, mandatoryCycleInstallments: cycleInstallments } : {}),
      createdBy: previous.exists() ? previous.data().createdBy : scope.uid, createdAt: previous.exists() ? previous.data().createdAt : serverTimestamp(),
      updatedBy: scope.uid, updatedAt: serverTimestamp() });
    tx.update(template, { revision: current.revision + 1, lastCycle: cycle, lastMovementDate: fields.date, lastAmountCents: value.amountCents,
      lastInstallments: installments, ...(modernCycle ? { lastMovementId: id, lastCycleAmountCents: cycleAmountCents, lastCycleInstallments: cycleInstallments } : {}),
      installmentsCompleted: current.installmentsCompleted + (current.installmentTotal === null ? 0 : installments), updatedBy: scope.uid, updatedAt: serverTimestamp() });
  }));
  return id;
}

export async function confirmMandatoryCycle(client: AccountClient, scope: BankScope, templateId: string, input: MovementInput, installments = 1, expectedCents?: number, options: MandatoryCycleOptions = {}) {
  const id = await postMandatoryCycle(client, scope, templateId, input, installments, expectedCents, options);
  return readMovement(client, scope, id);
}

export async function cancelMandatoryCycle(client: AccountClient, scope: BankScope, templateId: string, cycle: string, expectedRevision: number, movementId?: string) {
  requireBankEnvironment(client, scope);
  const template = mandatoryRef(client, scope, templateId);
  await withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const plan = await tx.get(template);
    requireBankEnvironment(client, scope);
    if (!plan.exists()) throw Error('mandatory/not-found');
    const current = parseMandatory(templateId, plan.data());
    const id = movementId ?? (current.lastCycle === cycle ? current.lastMovementId : null) ?? `${templateId}-${cycle}`;
    const ref = movementRef(client, scope, id), old = await tx.get(ref);
    if (!old.exists()) throw Error('mandatory/not-found');
    const movement = parseMovement(id, old.data(), scope);
    requireLinkedPermission(scope, `${current.type}-cycle-reverse`);
    if (movement.status === 'cancelled') return;
    if (movement.creditPaymentMovementId) throw Error('movements/credit-payment-first');
    if (!current.isActive || current.lastCycle !== cycle || old.data().recurringTemplateId !== templateId) throw Error('mandatory/cycle-unavailable');
    if (current.revision !== expectedRevision) throw Error('mandatory/conflict');
    const installmentCount = old.data().installmentCount;
    if (!Number.isSafeInteger(installmentCount) || installmentCount <= 0 || installmentCount > 360 || installmentCount !== current.lastInstallments || (current.lastMovementId && current.lastMovementId !== id)) throw Error('mandatory/conflict');
    if (!movement.accountId) throw Error('movements/invalid-account');
    const previousId = typeof old.data().previousMandatoryMovementId === 'string' ? old.data().previousMandatoryMovementId : null;
    const previousSnapshot = old.data().previousMandatoryState;
    const hasPreviousSnapshot = previousSnapshot !== null && typeof previousSnapshot === 'object';
    const previousRef = !hasPreviousSnapshot && previousId && previousId !== id ? movementRef(client, scope, previousId) : null;
    const previous = previousRef ? await tx.get(previousRef) : null;
    if (previous && (!previous.exists() || previous.data().status !== 'posted' || previous.data().recurringTemplateId !== templateId)) throw Error('mandatory/conflict');
    const bank = accountRef(client, scope, movement.accountId), account = await tx.get(bank);
    requireBankEnvironment(client, scope);
    if (!account.exists()) throw Error('movements/invalid-account');
    const data = account.data(), parsed = parseBank(account.id, 'new', data, scope);
    if (parsed.status !== 'active' || parsed.balanceInCents === null) throw Error('movements/invalid-account');
    reconcileMovement(parsed, movement);
    const balance = parsed.balanceInCents - movementEffect(movement, bank.id);
    if (!validCents(balance)) throw Error('movements/amount-limit');
    observe(account.id, data.balanceRevision ?? 0);
    tx.update(bank, { balanceCents: balance, balanceRevision: (data.balanceRevision ?? 0) + 1, lastMovementId: id });
    tx.update(ref, { status: 'cancelled', revision: movement.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
    const modernCycle = Object.prototype.hasOwnProperty.call(plan.data(), 'lastMovementId');
    if (!modernCycle) {
      tx.update(template, { revision: current.revision + 1, lastMovementDate: null, lastAmountCents: null, lastInstallments: 0, installmentsCompleted: current.installmentsCompleted - (current.installmentTotal === null ? 0 : installmentCount), updatedBy: scope.uid, updatedAt: serverTimestamp() });
      return;
    }
    const previousData = previous?.data();
    const previousDate = hasPreviousSnapshot ? previousSnapshot.date : previousData?.date ?? null;
    const previousCycle = hasPreviousSnapshot ? previousSnapshot.cycle : previousDate
      ? getCycleKeyFromDate(civilDate(previousDate.toDate().toISOString().slice(0, 10))) : null;
    tx.update(template, { revision: current.revision + 1, lastCycle: previousCycle, lastMovementDate: previousDate,
      lastMovementId: previousId && (hasPreviousSnapshot || previousData) ? previousId : null,
      lastAmountCents: hasPreviousSnapshot ? previousSnapshot.amountCents : previousData?.amountCents ?? null,
      lastInstallments: hasPreviousSnapshot ? previousSnapshot.installments : previousData?.installmentCount ?? 0,
      lastCycleAmountCents: hasPreviousSnapshot ? previousSnapshot.cycleAmountCents : previousData ? previousData.mandatoryCycleAmountCents ?? previousData.amountCents : null,
      lastCycleInstallments: hasPreviousSnapshot ? previousSnapshot.cycleInstallments : previousData ? previousData.mandatoryCycleInstallments ?? previousData.installmentCount : 0,
      installmentsCompleted: current.installmentsCompleted - (current.installmentTotal === null ? 0 : installmentCount), updatedBy: scope.uid, updatedAt: serverTimestamp() });
  }));
}

export async function createCashWithdrawal(client: AccountClient, scope: BankScope, id: string, input: BankOperationInput) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, 'withdrawals');
  const value: BankLedgerInput = { ...validateBankOperation(input), name: 'Saque em dinheiro', type: 'expense', paymentFormats: [], operation: 'cash-withdrawal' };
  await createLedgerEntries(client, scope, [{ id, value }]);
  return id;
}

export async function createBankBalanceAdjustment(client: AccountClient, scope: BankScope, id: string, input: {
  accountId: string; date: string; targetBalanceCents: number; previousBalanceCents: number;
  expectedBalanceRevision: number; explanation: string;
}) {
  requireBankEnvironment(client, scope);
  if (scope.kind !== 'personal' || scope.owners) throw Error('movements/invalid-context');
  if (!canUseLinkedPermission(scope, 'balance-adjustment')) throw Error('relationships/operation-denied');
  if (!Number.isSafeInteger(input.expectedBalanceRevision) || input.expectedBalanceRevision < 0 ||
      !validCents(input.previousBalanceCents) || !validCents(input.targetBalanceCents)) throw Error('movements/invalid-adjustment');
  const difference = input.targetBalanceCents - input.previousBalanceCents;
  if (!validCents(difference) || difference === 0) throw Error('movements/invalid-adjustment');
  if (input.targetBalanceCents < 0 && input.explanation.trim().length < 3) throw Error('movements/invalid-adjustment-reason');
  const account = await readBank(client, scope, { id: input.accountId, source: 'new' });
  if (account.status !== 'active' || account.balanceInCents === null || !account.openingDate) throw Error('movements/invalid-account');
  const date = movementDate(input.date);
  if (date.getTime() < movementDate(account.openingDate, Number.POSITIVE_INFINITY).getTime() ||
      (account.referenceAt && date.getTime() < financialDateKey(account.referenceAt))) throw Error('movements/before-opening');
  const referenceTreatment = account.referenceAt && date.getTime() === financialDateKey(account.referenceAt) ? 'after' as const : undefined;
  const value: BankLedgerInput = {
    ...validateBankOperation({ accountId: input.accountId, amountCents: Math.abs(difference), date: input.date,
      ...(referenceTreatment ? { referenceTreatment } : {}), explanation: input.explanation }),
    name: 'Ajuste de saldo', type: difference > 0 ? 'gain' : 'expense', paymentFormats: [], operation: 'balance-adjustment',
    adjustmentPreviousBalanceCents: input.previousBalanceCents, adjustmentTargetBalanceCents: input.targetBalanceCents,
  };
  await createLedgerEntries(client, scope, [{ id, value }], { accountId: input.accountId, revision: input.expectedBalanceRevision });
  return id;
}

export async function payCreditPurchase(client: AccountClient, scope: BankScope, id: string, creditPurchaseId: string, input: BankOperationInput) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, 'withdrawals');
  if (!/^[A-Za-z0-9]{20}$/.test(id)) throw Error('movements/invalid-id');
  const value = validateBankOperation(input);
  if (!canUseRecordPermission(scope, value.accountId, 'withdrawals')) throw Error('relationships/operation-denied');
  const purchaseRef = movementRef(client, scope, creditPurchaseId), paymentRef = movementRef(client, scope, id);
  const effectiveId = await withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const [purchaseSnap, paymentSnap] = await Promise.all([tx.get(purchaseRef), tx.get(paymentRef)]);
    requireBankEnvironment(client, scope);
    if (!purchaseSnap.exists() || purchaseSnap.data().historicalSourcePath) throw Error('movements/not-found');
    const purchase = parseMovement(purchaseSnap.id, purchaseSnap.data(), scope);
    if (purchase.paymentMethod !== 'credit' || purchase.status !== 'posted') throw Error('movements/invalid-credit-purchase');
    if (purchase.creditPaymentMovementId) {
      const linkedRef = movementRef(client, scope, purchase.creditPaymentMovementId);
      const linkedSnap = id === purchase.creditPaymentMovementId ? paymentSnap : await tx.get(linkedRef);
      if (!linkedSnap.exists()) throw Error('movements/incomplete-operation');
      const linked = parseLedgerEntry(linkedSnap.id, linkedSnap.data(), scope);
      if (!('operation' in linked) || linked.operation !== 'credit-card-payment' || linked.creditPurchaseId !== creditPurchaseId ||
        linked.status !== 'posted' || linked.amountCents !== purchase.amountCents) throw Error('movements/incomplete-operation');
      return linked.id;
    }
    if (paymentSnap.exists()) throw Error('movements/operation-conflict');
    if (!purchase.accountId || value.amountCents !== purchase.amountCents)
      throw Error('movements/invalid-credit-purchase');
    const bank = accountRef(client, scope, value.accountId), accountSnap = await tx.get(bank);
    requireBankEnvironment(client, scope);
    if (!accountSnap.exists()) throw Error('movements/invalid-account');
    const accountData = accountSnap.data(), account = parseBank(accountSnap.id, 'new', accountData, scope);
    if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
    const referenceTreatment = account.referenceAt && value.time && movementDate(value.date).getTime() === financialDateKey(account.referenceAt) &&
      movementInstant(value.date, value.time).getTime() > account.referenceAt.getTime() ? 'after' as const : value.referenceTreatment;
    const operation: BankLedgerInput = { ...value, ...(referenceTreatment ? { referenceTreatment } : {}), name: 'Pagamento de compra no crédito', type: 'expense', paymentFormats: [],
      operation: 'credit-card-payment', creditPurchaseId };
    const reconciled = reconcileMovement(account, operation);
    const posted = { ...reconciled, status: 'posted' as const };
    const effect = movementEffect(posted, account.id), balance = account.balanceInCents + effect;
    if (!validCents(balance)) throw Error('movements/amount-limit');
    if (balance < 0) throw Error('movements/insufficient-balance');
    observe(account.id, accountData.balanceRevision ?? 0);
    tx.update(bank, { balanceCents: balance, balanceRevision: (accountData.balanceRevision ?? 0) + 1, lastMovementId: id });
    tx.update(purchaseRef, { creditPaymentMovementId: id, revision: purchase.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
    tx.set(paymentRef, { schemaVersion: 1, scopeKind: scope.kind, scopeId: scope.id, ...ledgerFields(reconciled), status: 'posted', revision: 0,
      createdBy: scope.uid, updatedBy: scope.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return id;
  }));
  return effectiveId;
}

export async function createBankTransfer(client: AccountClient, scope: BankScope, id: string, input: BankTransferInput, destinationScope = scope, purpose?: 'cash-deposit') {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, 'transfers');
  requireBankEnvironment(client, destinationScope);
  requireLinkedPermission(destinationScope, 'transfers');
  const value = validateBankOperation(input);
  const crossOwner = bankContextKey(scope) !== bankContextKey(destinationScope);
  if (crossOwner && (scope.kind !== 'personal' || destinationScope.kind !== 'personal')) throw Error('movements/invalid-context');
  if (!crossOwner && value.accountId === input.destinationAccountId) throw Error('movements/same-account');
  const common = { ...value, name: purpose === 'cash-deposit' ? CASH_DEPOSIT_MOVEMENT_NAME : 'Transferência entre bancos', paymentFormats: [], transferId: id };
  const { referenceTreatment: _originTreatment, ...destination } = common;
  const credit = validateBankOperation({ ...destination, accountId: input.destinationAccountId,
    referenceTreatment: input.destinationReferenceTreatment });
  await createLedgerEntries(client, scope, [
    { id, value: { ...common, type: 'expense', operation: 'transfer-out',
      ...(crossOwner ? { counterpartyOwnerId: destinationScope.id } : {}) } },
    { id: `${id}-credit`, scope: destinationScope, value: { ...destination, ...credit, type: 'gain', operation: 'transfer-in',
      ...(crossOwner ? { counterpartyOwnerId: scope.id } : {}) } },
  ]);
  return id;
}

export async function cancelBankOperation(client: AccountClient, workspace: BankScope, movementId: string) {
  const { scope, id } = resolveScopedRecord(workspace, movementId);
  requireBankEnvironment(client, scope);
  const selected = movementRef(client, scope, id);
  await withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const current = await tx.get(selected);
    if (!current.exists()) throw Error('movements/not-found');
    const data = current.data();
    if (data.historicalSourcePath) throw Error('movements/unsupported-edit');
    const entry = parseLedgerEntry(id, data, scope);
    if (!('operation' in entry) || 'investmentId' in entry) throw Error('movements/unsupported-edit');
    requireLinkedPermission(scope, entry.operation === 'cash-withdrawal' || entry.operation === 'credit-card-payment' ? 'withdrawals' :
      entry.operation === 'balance-adjustment' ? 'balance-adjustment' : 'transfers');
    if (entry.operation === 'credit-card-payment') {
      if (entry.status === 'cancelled') return;
      const purchaseRef = movementRef(client, scope, entry.creditPurchaseId), purchaseSnap = await tx.get(purchaseRef);
      requireBankEnvironment(client, scope);
      if (!purchaseSnap.exists() || purchaseSnap.data().historicalSourcePath) throw Error('movements/incomplete-operation');
      const purchase = parseMovement(purchaseSnap.id, purchaseSnap.data(), scope);
      if (purchase.paymentMethod !== 'credit' || purchase.status !== 'posted' || purchase.creditPaymentMovementId !== entry.id ||
        purchase.amountCents !== entry.amountCents) throw Error('movements/incomplete-operation');
      const bank = accountRef(client, scope, entry.accountId), bankSnap = await tx.get(bank);
      requireBankEnvironment(client, scope);
      if (!bankSnap.exists()) throw Error('movements/invalid-account');
      const bankData = bankSnap.data(), account = parseBank(bankSnap.id, 'new', bankData, scope);
      if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
      reconcileMovement(account, entry);
      const balance = account.balanceInCents - movementEffect(entry, account.id);
      if (!validCents(balance)) throw Error('movements/amount-limit');
      observe(account.id, bankData.balanceRevision ?? 0);
      tx.update(bank, { balanceCents: balance, balanceRevision: (bankData.balanceRevision ?? 0) + 1, lastMovementId: entry.id });
      tx.update(selected, { status: 'cancelled', revision: entry.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
      tx.update(purchaseRef, { creditPaymentMovementId: deleteField(), revision: purchase.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
      return;
    }
    const movements = [{ ref: selected, entry, owner: scope }];
    if (entry.operation !== 'cash-withdrawal' && entry.operation !== 'balance-adjustment') {
      const outgoing = entry.operation === 'transfer-out';
      const owner = entry.counterpartyOwnerId ? ownerBankScope(workspace, entry.counterpartyOwnerId) : scope;
      requireBankEnvironment(client, owner);
      requireLinkedPermission(owner, 'transfers');
      const opposite = movementRef(client, owner, outgoing ? entry.transferId + '-credit' : entry.transferId);
      const snapshot = await tx.get(opposite);
      if (!snapshot.exists() || snapshot.data().historicalSourcePath) throw Error('movements/incomplete-operation');
      const pair = parseLedgerEntry(snapshot.id, snapshot.data(), owner);
      if (!('transferId' in pair) || pair.transferId !== entry.transferId || pair.operation !== (outgoing ? 'transfer-in' : 'transfer-out')
          || pair.counterpartyOwnerId !== (entry.counterpartyOwnerId ? scope.id : undefined) ||
          (owner.id === scope.id && pair.accountId === entry.accountId) || pair.amountCents !== entry.amountCents || pair.date !== entry.date || pair.time !== entry.time ||
          pair.explanation !== entry.explanation || pair.status !== entry.status) throw Error('movements/incomplete-operation');
      movements.push({ ref: opposite, entry: pair, owner });
    }
    requireBankEnvironment(client, scope);
    if (entry.status === 'cancelled') return;
    const banks = await Promise.all(movements.map(item => tx.get(accountRef(client, item.owner, item.entry.accountId))));
    requireBankEnvironment(client, scope);
    for (const [index, snapshot] of banks.entries()) {
      if (!snapshot.exists()) throw Error('movements/invalid-account');
      const { ref, entry: leg, owner } = movements[index];
      const data = snapshot.data(), bank = parseBank(snapshot.id, 'new', data, owner);
      if (bank.status !== 'active' || bank.balanceInCents === null) throw Error('movements/invalid-account');
      reconcileMovement(bank, leg);
      const effect = movementEffect(leg, bank.id);
      const balance = bank.balanceInCents - effect;
      if (!validCents(balance)) throw Error('movements/amount-limit');
      if (entry.operation !== 'balance-adjustment' && effect > 0 && balance < 0) throw Error('movements/insufficient-balance');
      const revision = data.balanceRevision ?? 0;
      observe(bank.id, revision, owner);
      tx.update(snapshot.ref, { balanceCents: balance, balanceRevision: revision + 1, lastMovementId: leg.id });
      tx.update(ref, { status: 'cancelled', revision: leg.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
    }
  }));
}

export async function readTransferCounterpartyName(client: AccountClient, workspace: BankScope, transferId: string, direction: 'outgoing' | 'incoming', movementId?: string) {
  const target = resolveScopedRecord(workspace, movementId ?? transferId);
  const currentId = direction === 'outgoing' ? target.id : movementId ? target.id : target.id + '-credit';
  const current = await getDocFromServer(movementRef(client, target.scope, currentId));
  if (!current.exists()) return null;
  const entry = parseLedgerEntry(current.id, current.data(), target.scope);
  if (!('transferId' in entry)) return null;
  const scope = entry.counterpartyOwnerId ? ownerBankScope(workspace, entry.counterpartyOwnerId) : target.scope;
  const oppositeId = direction === 'outgoing' ? `${entry.transferId}-credit` : entry.transferId;
  const other = await getDocFromServer(movementRef(client, scope, oppositeId));
  requireBankReadEnvironment(client, scope);
  if (!other.exists()) return null;
  const pair = parseLedgerEntry(other.id, other.data(), scope);
  if (!('transferId' in pair) || pair.operation !== (direction === 'outgoing' ? 'transfer-in' : 'transfer-out') || pair.transferId !== entry.transferId || pair.status !== 'posted') return null;
  return (await readBank(client, scope, { id: pair.accountId, source: 'new' })).name;
}

export function newInvestmentOperationId(client: AccountClient, scope: BankScope) {
  return doc(investmentEvents(client, scope)).id;
}

export type InvestmentCashReceipt = { beforeCents: number; afterCents: number; effectCents: number };

export async function recordInvestment(
  client: AccountClient, scope: BankScope, operationId: string, investmentId: string,
  command: InvestmentCommand, expectedRevision: number | null, referenceTreatment?: BankOperationInput['referenceTreatment'],
) {
  function authorize() {
    requireBankEnvironment(client, scope);
    if (!investmentWritesEnabled(client.db.app.options.projectId) || scope.kind !== 'personal' || scope.id !== scope.uid)
      throw Error('read-only/operation');
  }
  authorize();
  if (!/^[A-Za-z0-9]{20}$/.test(operationId)) throw Error('investments/invalid-id');
  const positionRef = investmentRef(client, scope, investmentId);
  const eventRef = doc(investmentEvents(client, scope), operationId);
  const cash = command.kind === 'initial-deposit' || command.kind === 'deposit' || command.kind === 'redemption' || command.kind === 'distribution';
  const amount = 'amount' in command ? command.amount : 0;
  const fees = command.kind === 'redemption' || command.kind === 'distribution' ? command.fees : 0;

  return withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const [snapshot, existing] = await Promise.all([tx.get(positionRef), tx.get(eventRef)]);
    authorize();
    if (existing.exists()) {
      const event = existing.data();
      if (command.kind === 'reverse') {
        if (event.investmentId !== investmentId || event.reversalOf !== command.eventId || event.sequence !== (expectedRevision ?? -1) + 1)
          throw Error('investments/conflict');
        return null;
      }
      if (event.investmentId !== investmentId || event.kind !== command.kind || event.amount !== amount ||
          event.fees !== fees || (command.kind === 'opening' && event.value !== command.currentValue) || ('date' in command && event.date.toDate().toISOString().slice(0, 10) !== command.date) || event.sequence !== (expectedRevision === null ? 0 : expectedRevision + 1))
        throw Error('investments/conflict');
      // A replay has no trustworthy historical bank balance in the event.
      return null;
    }
    const previous = snapshot.exists() ? parseInvestmentPosition(snapshot.data(), scope) : null;
    if ((previous?.revision ?? null) !== expectedRevision) throw Error('investments/conflict');
    if (command.kind === 'reverse') {
      if (!previous || snapshot.data()?.lastEventId !== command.eventId || !/^[A-Za-z0-9]{20}$/.test(command.eventId))
        throw Error('investments/reversal-unavailable');
      const original = await tx.get(doc(investmentEvents(client, scope), command.eventId));
      if (!original.exists() || original.data().investmentId !== investmentId) throw Error('investments/reversal-unavailable');
      const data = original.data();
      const next = reverseInvestmentEvent(previous, { kind: data.kind, sequence: data.sequence, date: data.date.toDate().toISOString().slice(0,10),
        bankId: data.bankId, value: data.value, contributions: data.contributions, redemptions: data.redemptions,
        previousValue: data.previousValue, previousContributions: data.previousContributions, previousRedemptions: data.previousRedemptions,
        reversalOf: data.reversalOf });
      let receipt: InvestmentCashReceipt | null = null;
      if (['initial-deposit','deposit','redemption','distribution'].includes(data.kind)) {
        const ref = movementRef(client, scope, command.eventId);
        const bankRef = accountRef(client, scope, data.bankId);
        const [movement, bank] = await Promise.all([tx.get(ref), tx.get(bankRef)]);
        authorize();
        if (!movement.exists() || !bank.exists()) throw Error('investments/reversal-unavailable');
        const entry = parseLedgerEntry(movement.id, movement.data(), scope);
        if (!('investmentId' in entry) || entry.investmentId !== investmentId || entry.accountId !== data.bankId ||
            entry.amountCents !== data.amount || entry.status !== 'posted') throw Error('investments/reversal-unavailable');
        const account = parseBank(bank.id, 'new', bank.data(), scope);
        if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
        const effect = -movementEffect(entry, bank.id) || 0;
        const balance = account.balanceInCents + effect;
        if (!validCents(balance)) throw Error('movements/amount-limit');
        if (effect < 0 && balance < 0) throw Error('movements/insufficient-balance');
        receipt = { beforeCents: account.balanceInCents, afterCents: balance, effectCents: effect };
        observe(bank.id, bank.data().balanceRevision ?? 0);
        tx.update(bankRef, { balanceCents: balance, balanceRevision: (bank.data().balanceRevision ?? 0) + 1, lastMovementId: movement.id });
        tx.update(ref, { status: 'cancelled', revision: entry.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
      }
      authorize();
      tx.update(positionRef, { initialValueInCents: next.initialValueInCents, currentValueInCents: next.currentValueInCents,
        contributionsCents: next.contributionsCents, redemptionsCents: next.redemptionsCents, revision: next.revision, lastEventId: operationId });
      // Keep the existing valuation wire kind so earlier releases can still read the history.
      tx.set(eventRef, { investmentId, kind: 'valuation', reversalOf: command.eventId, sequence: next.revision,
        date: data.date, bankId: data.bankId, amount: next.currentValueInCents, fees: 0,
        value: next.currentValueInCents, contributions: next.contributionsCents, redemptions: next.redemptionsCents,
        previousDate: data.date, previousValue: previous.currentValueInCents, previousContributions: previous.contributionsCents,
        previousRedemptions: previous.redemptionsCents, createdAt: serverTimestamp() });
      return receipt;
    }
    const next = applyInvestmentCommand(previous, command);
    if (!previous && investmentId !== operationId) throw Error('investments/invalid-id');
    const { date, ...position } = next;
    const valuationAt = Timestamp.fromDate(movementDate(date));

    let receipt: InvestmentCashReceipt | null = null;
    if (cash || !previous || next.bankId !== previous.bankId) {
      const bankRef = accountRef(client, scope, next.bankId);
      const bank = await tx.get(bankRef);
      authorize();
      if (!bank.exists()) throw Error('movements/invalid-account');
      const data = bank.data(), account = parseBank(bank.id, 'new', data, scope);
      if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
      if (cash) {
        const redemption = command.kind === 'redemption' || command.kind === 'distribution';
        const operation: BankLedgerInput = {
          ...validateBankOperation({ accountId: next.bankId, amountCents: amount, date, explanation: command.kind === 'distribution' ? 'Proventos do investimento' : '', referenceTreatment }),
          name: next.name, paymentFormats: [], type: redemption ? 'gain' : 'expense',
          operation: command.kind === 'distribution' ? 'investment-distribution' : redemption ? 'investment-redemption' : 'investment-deposit', investmentId,
        };
        const entry = reconcileMovement(account, operation);
        const effect = movementEffect({ ...entry, status: 'posted' }, bank.id);
        const balance = account.balanceInCents + effect;
        if (!validCents(balance)) throw Error('movements/amount-limit');
        if (effect < 0 && balance < 0) throw Error('movements/insufficient-balance');
        receipt = { beforeCents: account.balanceInCents, afterCents: balance, effectCents: effect };
        observe(bank.id, data.balanceRevision ?? 0);
        tx.update(bankRef, { balanceCents: balance, balanceRevision: (data.balanceRevision ?? 0) + 1, lastMovementId: operationId });
        tx.set(movementRef(client, scope, operationId), { schemaVersion: 1, scopeKind: scope.kind, scopeId: scope.id,
          ...ledgerFields(entry), status: 'posted', revision: 0, createdBy: scope.uid, updatedBy: scope.uid,
          createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
    }
    const fields = { ...position, schemaVersion: 2, scopeKind: scope.kind, scopeId: scope.id, valuationAt, lastEventId: operationId };
    if (previous) tx.update(positionRef, fields);
    else tx.set(positionRef, fields);
    tx.set(eventRef, {
      investmentId, kind: command.kind, sequence: next.revision, date: valuationAt, bankId: next.bankId, amount, fees,
      value: next.currentValueInCents, contributions: next.contributionsCents, redemptions: next.redemptionsCents,
      previousDate: previous ? Timestamp.fromDate(movementDate(previous.date)) : null,
      previousValue: previous?.currentValueInCents ?? 0, previousContributions: previous?.contributionsCents ?? 0,
      previousRedemptions: previous?.redemptionsCents ?? 0, createdAt: serverTimestamp(),
    });
    return receipt;
  }));
}

async function createLedgerEntries(client: AccountClient, scope: BankScope, entries: { id: string; value: LedgerInput; scope?: BankScope }[],
  expectedBalance?: { accountId: string; revision: number }) {
  const documents = entries.map(({ id, value, scope: owner = scope }) => ({
    id, value, owner, ref: movementRef(client, owner, id), bank: value.accountId ? accountRef(client, owner, value.accountId) : null,
  }));
  await withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const [existing, balances] = await Promise.all([
      Promise.all(documents.map(item => tx.get(item.ref))),
      Promise.all(documents.map(item => item.bank ? tx.get(item.bank) : null)),
    ]);
    requireBankEnvironment(client, scope);
    if (existing.some(item => item.exists())) {
      if (!existing.every(item => item.exists())) throw Error('movements/incomplete-operation');
      if (!existing.every((item, index) => matchesPostedInput(parseLedgerEntry(item.id, item.data()!, documents[index].owner), documents[index].value))) throw Error('movements/operation-conflict');
      return;
    }
    for (const [index, { id, value, ref, bank, owner }] of documents.entries()) {
      const bankSnap = balances[index];
      if (!bank) {
        tx.set(ref, { schemaVersion: 1, scopeKind: owner.kind, scopeId: owner.id, ...ledgerFields(value), status: 'posted', revision: 0,
          createdBy: scope.uid, updatedBy: scope.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        continue;
      }
      if (!bankSnap?.exists()) throw Error('movements/invalid-account');
      observe(bankSnap.id, bankSnap.data().balanceRevision ?? 0, owner);
      if (expectedBalance && owner.id === scope.id && bankSnap.id === expectedBalance.accountId &&
          (bankSnap.data().balanceRevision ?? 0) !== expectedBalance.revision) throw Error('movements/stale-balance');
      const account = parseBank(bankSnap.id, 'new', bankSnap.data(), owner);
      if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
      if (value.name === CASH_DEPOSIT_MOVEMENT_NAME && 'operation' in value &&
        (value.operation === 'transfer-out' && account.accountType !== 'cash' ||
          value.operation === 'transfer-in' && account.accountType === 'cash')) throw Error('movements/invalid-account');
      let reconciled;
      try { reconciled = reconcileMovement(account, value); }
      catch (error) {
        if (error instanceof MovementReferenceConfirmationRequired && 'counterpartyOwnerId' in value)
          throw new MovementReferenceConfirmationRequired(scopedRecordId(owner.id, error.accountId), error.accountName, error.referenceAt);
        throw error;
      }
      const effect = movementEffect({ ...reconciled, status: 'posted' }, account.id);
      const next = account.balanceInCents + effect;
      if (!validCents(next)) throw Error('movements/amount-limit');
      if ('operation' in value && value.operation !== 'balance-adjustment' && effect < 0 && next < 0) throw Error('movements/insufficient-balance');
      tx.update(bank, { balanceCents: next, balanceRevision: (bankSnap.data().balanceRevision ?? 0) + 1, lastMovementId: id });
      tx.set(ref, { schemaVersion: 1, scopeKind: owner.kind, scopeId: owner.id, ...ledgerFields(reconciled), status: 'posted', revision: 0, createdBy: scope.uid, updatedBy: scope.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  }));
}
export async function updateMovement(client: AccountClient, scope: BankScope, expected: Movement, input: MovementInput | null) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, `${expected.type}-manage`);
  if (/^[A-Za-z0-9]{20}-[0-9]{4}-[0-9]{2}$/.test(expected.id)) throw Error('mandatory/manage-in-template');
  if (expected.creditPaymentMovementId) throw Error('movements/credit-payment-first');
  if (input?.isFromMandatory && !expected.isFromMandatory) throw Error('movements/invalid-category');
  const value = input ? validateMovement(expected.isFromMandatory ? { ...input, isFromMandatory: true } : input) : null;
  if (value && value.type !== expected.type) throw Error('movements/invalid-type');
  const ref = movementRef(client, scope, expected.id);
  await getDocFromServer(ref);
  if (value && (value.categoryId !== expected.categoryId || value.categorySource !== expected.categorySource)) await checkCategory(client, scope, value);
  await withBalanceRetry(client, scope, observe => runTransaction(client.db, async tx => {
    const snap = await tx.get(ref);
    requireBankEnvironment(client, scope);
    if (!snap.exists()) throw Error('movements/not-found');
    const current = parseMovement(snap.id, snap.data(), scope);
    if (current.status === 'cancelled' && !value && current.revision === expected.revision + 1) return;
    if (JSON.stringify(current) !== JSON.stringify(expected) || current.status !== 'posted') throw Error('movements/conflict');
    if (current.creditPaymentMovementId) throw Error('movements/credit-payment-first');
    const sameDate = value?.date === current.date;
    const samePosition = sameDate && value?.accountId === current.accountId;
    const ids = [...new Set([current.accountId, value?.accountId])].filter((id): id is string => !!id);
    const refs = ids.map(id => accountRef(client, scope, id));
    const accounts = await Promise.all(refs.map(ref => tx.get(ref)));
    requireBankEnvironment(client, scope);
    const banks = accounts.map(accountSnap => {
      if (!accountSnap.exists()) throw Error('movements/invalid-account');
      observe(accountSnap.id, accountSnap.data().balanceRevision ?? 0);
      const account = parseBank(accountSnap.id, 'new', accountSnap.data(), scope);
      if (account.status !== 'active' || account.balanceInCents === null) throw Error('movements/invalid-account');
      if (current.accountId === account.id) reconcileMovement(account, current);
      return { ...account, balanceInCents: account.balanceInCents };
    });
    const draft = value ? {
      ...value, ...(sameDate && current.time ? { time: current.time } : {}),
      ...(samePosition && current.referenceTreatment && value.paymentMethod !== 'credit' ? { referenceTreatment: current.referenceTreatment } : {}),
    } : null;
    const destination = banks.find(account => account.id === draft?.accountId);
    const reconciled = draft && destination ? reconcileMovement(destination, draft, sameDate && !samePosition) : draft;
    const next = reconciled ? { ...reconciled, status: 'posted' as const } : null;
    banks.forEach((account, index) => {
      const balance = account.balanceInCents + movementEffect(next, account.id) - movementEffect(current, account.id);
      if (!validCents(balance)) throw Error('movements/amount-limit');
      tx.update(refs[index], { balanceCents: balance, balanceRevision: (accounts[index].data()!.balanceRevision ?? 0) + 1, lastMovementId: expected.id });
    });
    const fields = reconciled ? ledgerFields(reconciled) : null;
    tx.update(ref, { ...(fields ? { ...fields, occurredAt: fields.occurredAt ?? deleteField(), referenceTreatment: fields.referenceTreatment ?? deleteField(), paymentMethod: reconciled?.paymentMethod ?? deleteField() } : { status: 'cancelled' }),
      revision: current.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
  }));
  return readMovement(client, scope, expected.id);
}

// Historical roots are read-only: never infer a group or apply their amounts to a balance.
export async function readHistoricalMovement(client: AccountClient, scope: BankScope, type: 'gain' | 'expense', id: string) {
  requireBankReadEnvironment(client, scope);
  if (usesCanonicalFinance(client.db.app.options.projectId)) throw Error('movements/not-found');
  if (scope.kind !== 'personal' || scope.id !== scope.uid || !['gain', 'expense'].includes(type) || typeof id !== 'string' || !id || id.includes('/')) throw Error('movements/incompatible');
  const snap = await getDocFromServer(doc(client.db, type === 'gain' ? 'gains' : 'expenses', id));
  requireBankReadEnvironment(client, scope);
  if (!snap.exists()) throw Error('movements/not-found');
  const data = snap.data();
  if (data.personId !== scope.uid || data.groupId != null || data.financialGroupId != null || data.ledgerGroupId != null ||
      (data.type != null && data.type !== type) || typeof data.name !== 'string' || !data.name.trim() ||
      !validCents(data.valueInCents) || data.valueInCents <= 0 || typeof data.date?.toDate !== 'function' ||
      typeof data.bankId !== 'string' || !data.bankId || typeof data.tagId !== 'string' || !data.tagId)
    throw Error('movements/incompatible');
  const category = await readCategory(client, scope, { id: data.tagId, source: 'legacy' });
  // Historical lookup does not assign a type to an untyped legacy category;
  // the write path still requires categorySupports() for new movements.
  if (category.blocked || (category.usageType !== type && category.usageType !== 'both' && category.usageType !== null)) throw Error('movements/incompatible');
  const date = data.date.toDate();
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw Error('movements/incompatible');
  return { id: snap.id, type, name: data.name, amountCents: data.valueInCents, accountId: data.bankId, categoryId: data.tagId ?? null, date };
}

type TimelineSource = 'new' | 'legacy-gain' | 'legacy-expense' | 'legacy-cash' | 'group-legacy';
type PresentationSource = TimelineSource;
type TimelineItem = MovementOrder & { record: import('../types/bankMovements').MovementRecord };
type TimelineStream = { ownerId?: string; source: TimelineSource; accountIds?: string[]; after: TimelinePosition | null; exhausted: boolean; pending: TimelineItem[] };
export type TimelineCursor = { streams: TimelineStream[] };

export async function hasCashHistory(client: AccountClient, scope: BankScope): Promise<boolean> {
  if (scope.owners) {
    const found = await Promise.all(scope.owners.map(owner => hasCashHistory(client, ownerBankScope(scope, owner.id))));
    return found.some(Boolean);
  }
  if (!usesCanonicalFinance(client.db.app.options.projectId) && client.db.app.options.projectId !== LOCAL_PROJECT_ID) return false;
  const result = await getDocsFromServer(query(movements(client, scope), where('status', '==', 'posted'), where('accountId', '==', null),
    orderBy('date', 'desc'), orderBy(documentId(), 'asc'), limit(1)));
  requireBankReadEnvironment(client, scope);
  return !result.empty;
}

// Firestore pages use the stored timestamp. Only emit a civil day once all
// streams have passed it so sorting by creation stays stable across pages.
export async function readMovementTimeline(client: AccountClient, scope: BankScope, accountId: string | null, from: Date, to: Date, cursor?: TimelineCursor | null, allowedAccountIds?: readonly string[], includeCategories = true) {
  const owners = scope.owners;
  if ((accountId !== null && (!accountId || accountId.includes('/'))) || (accountId === null && !allowedAccountIds) || !(from < to)) throw Error('movements/invalid-account');
  const legacyFrom = financialDayStart(from), legacyTo = financialDayStart(to);
  const local = client.db.app.options.projectId === LOCAL_PROJECT_ID;
  const officialLegacy = !owners && !usesCanonicalRead(client, scope) && client.db.app.options.projectId === OFFICIAL_PROJECT_ID;
  const requestingCash = accountId === CASH_HISTORY_ID;
  const selected = owners && accountId && !requestingCash ? resolveScopedRecord(scope, accountId) : null;
  const targets = owners
    ? owners.filter(owner => !selected || owner.id === selected.scope.id).map(owner => ({
      scope: ownerBankScope(scope, owner.id), owner,
      account: selected?.id ?? accountId,
      allowed: (allowedAccountIds ?? []).flatMap(id => id.startsWith(owner.id + ':') ? [id.slice(owner.id.length + 1)] : []),
    }))
    : [{ scope, owner: undefined, account: accountId, allowed: [...allowedAccountIds ?? []] }];
  const sources = (await Promise.all(targets.map(async target => {
    const canonical = usesCanonicalFinance(client.db.app.options.projectId);
    const foreign = target.scope.kind === 'personal' && target.scope.id !== target.scope.uid;
    requireBankReadEnvironment(client, target.scope);
    if (requestingCash && !canonical && !local) throw Error('movements/cash-history-unavailable');
    const candidates = target.account ? [target.account] : target.allowed.sort();
    const ids = canonical || officialLegacy ? [] : (await Promise.all(candidates.map(async id =>
      /^[A-Za-z0-9]{20}$/.test(id) && (await getDocFromServer(accountRef(client, target.scope, id))).exists() ? id : null
    ))).filter((id): id is string => id !== null);
    requireBankReadEnvironment(client, target.scope);
    const grouped: { source: TimelineSource; accountIds?: string[] }[] = [];
    for (let i = 0; i < ids.length; i += 2) grouped.push({ source: 'new', accountIds: ids.slice(i, i + 2) });
    const sources: { source: TimelineSource; accountIds?: string[] }[] = canonical || requestingCash
      ? [{ source: 'new', accountIds: target.account ? [target.account] : [] }]
      : [
        ...(local && !target.account ? [{ source: 'new' as const, accountIds: [CASH_HISTORY_ID] }] : []),
        ...grouped,
        ...(foreign ? [] : target.scope.kind === 'personal' ? (['legacy-gain', 'legacy-expense', 'legacy-cash'] as const) : ['group-legacy'] as const).map(source => ({ source })),
      ];
    return sources.map(source => ({ ...source, ownerId: target.owner?.id }));
  }))).flat();
  const streams: TimelineStream[] = cursor ? cursor.streams.map(stream => ({ ...stream, pending: [...stream.pending] }))
    : sources.map(source => ({ ...source, after: null, exhausted: false, pending: [] }));
  if (streams.length !== sources.length || streams.some((stream, i) => stream.ownerId !== sources[i].ownerId ||
    stream.source !== sources[i].source || JSON.stringify(stream.accountIds) !== JSON.stringify(sources[i].accountIds))) throw Error('movements/invalid-cursor');
  let issues = 0, cashIncomplete = false;
  const categories = new Map<string, Promise<Awaited<ReturnType<typeof readCategory>> | null>>();
  const categoryFor = (scope: BankScope, id: string, source: import('../domain/categories').CategorySource) => {
    const key = `${scope.id}:${source}:${id}`;
    if (!categories.has(key)) categories.set(key, readCategory(client, scope, { id, source }).catch(error => {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : error instanceof Error ? error.message : '';
      if (['permission-denied', 'categories/not-found', 'categories/incompatible', 'categories/ambiguous-owner', 'categories/invalid-id'].includes(code)) return null;
      throw error;
    }));
    return categories.get(key)!;
  };
  const uniqueHistoricalCategory = (scope: BankScope, id: string) => {
    const key = `resolve:${scope.id}:${id}`;
    if (!categories.has(key)) categories.set(key, resolveHistoricalCategory(client, scope, id).catch(error => {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : error instanceof Error ? error.message : '';
      if (['permission-denied', 'categories/not-found', 'categories/incompatible', 'categories/ambiguous', 'categories/ambiguous-owner', 'categories/invalid-id'].includes(code)) return null;
      throw error;
    }));
    return categories.get(key)!;
  };
  const fetchPage = async (stream: TimelineStream) => {
    const target = targets.find(target => target.owner?.id === stream.ownerId)!;
    const { scope, account: accountId, owner } = target;
    const canonical = usesCanonicalRead(client, scope);
    const allowedAccounts = new Set(target.allowed);
    const isNew = stream.source === 'new', isGroup = stream.source === 'group-legacy', isCash = stream.source === 'legacy-cash';
    const officialPersonalLegacy = !isNew && !isGroup && officialLegacy;
    if (isNew && officialLegacy) { stream.exhausted = true; issues++; return; }
    const base = isNew ? movements(client, scope) : isGroup ? collection(client.db, 'financialGroups', scope.id, 'movements') : collection(client.db, isCash ? 'cashRescues' : stream.source === 'legacy-gain' ? 'gains' : 'expenses');
    const filters: QueryConstraint[] = isNew ? [where('status', '==', 'posted'), ...(stream.accountIds!.length ?
      [where('accountId', stream.accountIds!.length === 1 ? '==' : 'in',
        stream.accountIds![0] === CASH_HISTORY_ID ? null : stream.accountIds!.length === 1 ? stream.accountIds![0] : stream.accountIds!)] : [])] : isGroup ? (accountId ? [where('bankId', '==', accountId)] : []) : [
      where('personId', '==', scope.uid),
      ...(officialPersonalLegacy ? [] : [...(accountId && !isCash ? [where('bankId', '==', accountId)] : []), where('groupId', '==', null), where('financialGroupId', '==', null), where('ledgerGroupId', '==', null)]),
    ];
    filters.push(where('date', '>=', Timestamp.fromDate(isNew ? from : legacyFrom)), where('date', '<', Timestamp.fromDate(isNew && !canonical ? to : legacyTo)));
    const readPage = (ascending: boolean) => {
      const constraints = [...filters, orderBy('date', ascending ? 'asc' : 'desc'), orderBy(documentId(), ascending ? 'asc' : officialPersonalLegacy || isCash ? 'desc' : 'asc'), limit(20)];
      if (stream.after) constraints.push(startAfter(stream.after.date, stream.after.id));
      return measureRead('movements.page.' + stream.source, () => getDocsFromServer(query(base, ...constraints)), value => value.size);
    };
    let cashFallback = false;
    let snap;
    try { snap = await readPage(false); }
    catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
      if (!isCash || !officialPersonalLegacy || code !== 'failed-precondition' || stream.after) throw error;
      cashFallback = true;
      snap = await readPage(true);
    }
    requireBankReadEnvironment(client, scope);
    // The published cash index is ascending only. A full page cannot prove we
    // have the most recent results, so a narrower period is required.
    if (cashFallback && snap.size === 20) { stream.exhausted = true; issues++; cashIncomplete = true; return; }
    const final = snap.docs.at(-1);
    stream.exhausted = snap.size < 20;
    stream.after = final ? { date: final.data().date, id: final.id } : null;
    // The official index is per owner/date, so a bounded page can contain
    // movements from another account of the same authenticated user.
    const records = (cashFallback ? [...snap.docs].reverse() : snap.docs).map(item => ({ item, effectiveSource: stream.source as PresentationSource }));
    const candidates = records.filter(({ item }) => {
      const id = item.data()[isNew ? 'accountId' : 'bankId'];
      if (canonical) {
        const data = item.data();
        const migrated = typeof data.historicalSourcePath === 'string';
        const instant = data.date.toMillis();
        return instant >= (migrated ? legacyFrom : from).getTime() && instant < (migrated ? legacyTo : to).getTime();
      }
      if (isNew && stream.accountIds?.[0] === CASH_HISTORY_ID) return id === null;
      return accountId ? id === accountId : typeof id === 'string' && allowedAccounts.has(id);
    });
    const mandatoryIds = new Set<string>();
    if (officialPersonalLegacy && !isCash && candidates.length) {
      const mandatoryCollection = stream.source === 'legacy-gain' ? 'mandatoryGains' : 'mandatoryExpenses';
      const referenceField = stream.source === 'legacy-gain' ? 'lastReceiptGainId' : 'lastPaymentExpenseId';
      try {
        const mandatory = await measureRead('movements.mandatory.' + mandatoryCollection,
          () => getDocsFromServer(query(collection(client.db, mandatoryCollection), where('personId', '==', scope.uid), limit(20))), value => value.size);
        requireBankReadEnvironment(client, scope);
        for (const item of mandatory.docs) {
          const data = item.data();
          if (data.personId === scope.uid && data.groupId == null && data.financialGroupId == null && data.ledgerGroupId == null && typeof data[referenceField] === 'string') mandatoryIds.add(data[referenceField]);
        }
        if (mandatory.size === 20) issues++;
      } catch { issues++; }
      requireBankReadEnvironment(client, scope);
    }
    const items = await Promise.all(candidates.map(async ({ item, effectiveSource }) => {
      const data = item.data();
      let record: import('../types/bankMovements').MovementRecord;
      if (isNew) {
        const migrated = typeof data.historicalSourcePath === 'string';
        const noAccount = data.accountId === null;
        const value = parseLedgerEntry(item.id, data, scope);
        const [year, month, day] = value.date.split('-').map(Number);
        record = { id: item.id, storageSource: 'new', name: value.name, type: value.type, valueInCents: value.amountCents,
          date: migrated ? toFinancialCivilDate(data.date.toDate()) : value.time
            ? toFinancialCivilDate(data.occurredAt.toDate()) : new Date(year, month - 1, day), bankId: noAccount ? null : value.accountId,
          occurrenceTime: migrated ? financialTime(data.date.toDate()) : value.time,
          historical: migrated, moneyFormat: noAccount && (!migrated || data.moneyFormat === true),
          ...(scope.kind === 'group' && validId(data.createdBy) ? { personId: data.createdBy } : {}),
          explanation: value.explanation, paymentFormats: value.paymentFormats };
        if ('operation' in value) {
          if (value.operation === 'cash-withdrawal') record.isCashRescue = true;
          else if (value.operation === 'credit-card-payment') Object.assign(record, { isCreditCardPayment: true, creditPurchaseId: value.creditPurchaseId });
          else if (value.operation === 'balance-adjustment') Object.assign(record, {
            isBalanceAdjustment: true, adjustmentStatus: value.status === 'posted' ? 'active' : 'reversed',
            adjustmentPreviousBalanceInCents: value.adjustmentPreviousBalanceCents,
            adjustmentTargetBalanceInCents: value.adjustmentTargetBalanceCents,
            ...(validId(data.createdBy) ? { createdBy: data.createdBy } : {}),
            ...(validId(data.createdBy) ? { personId: data.createdBy } : {}),
          });
          else if ('investmentId' in value) Object.assign(record, {
            isInvestmentDeposit: value.operation === 'investment-deposit',
            isInvestmentRedemption: value.operation !== 'investment-deposit', investmentNameSnapshot: value.name,
            isInvestmentDistribution: value.operation === 'investment-distribution',
          });
          else Object.assign(record, { isBankTransfer: true, isCashDeposit: value.name === CASH_DEPOSIT_MOVEMENT_NAME,
            bankTransferPairId: value.operation === 'transfer-in' && value.counterpartyOwnerId
              ? scopedRecordId(value.counterpartyOwnerId, value.transferId) : value.transferId,
            bankTransferDirection: value.operation === 'transfer-out' ? 'outgoing' : 'incoming' });
        } else {
          const category = includeCategories ? await categoryFor(scope, value.categoryId, value.categorySource) : null;
          Object.assign(record, { tagId: `${value.categorySource}:${value.categoryId}`, tagName: category?.name ?? 'Categoria indisponível', tagUsageType: category?.usageType,
            tagIsMandatoryExpense: category?.isMandatoryExpense, tagIsMandatoryGain: category?.isMandatoryGain, tagIconFamily: category?.iconFamily, tagIconName: category?.iconName, tagIconStyle: category?.iconStyle, isFromMandatory: value.isFromMandatory, paymentMethod: value.paymentMethod, creditPaymentMovementId: value.creditPaymentMovementId ?? null,
            creditPaymentStatus: value.paymentMethod === 'credit' ? value.creditPaymentMovementId ? 'paid' : 'pending' : undefined,
            plannedInstallmentCents: data.plannedInstallmentCents, recurringTemplateId: typeof data.recurringTemplateId === 'string' ? data.recurringTemplateId : undefined });
        }
      } else if (effectiveSource === 'legacy-cash') {
        if (data.personId !== scope.uid || data.groupId != null || data.financialGroupId != null || data.ledgerGroupId != null ||
          !validCents(data.valueInCents) || data.valueInCents <= 0 || data.deleted === true ||
          (data.status != null && !['active', 'posted'].includes(data.status))) return null;
        record = { id: item.id, storageSource: 'legacy-cash', name: 'Saque em dinheiro', type: 'expense', valueInCents: data.valueInCents,
          date: toFinancialCivilDate(data.date.toDate()), occurrenceTime: financialTime(data.date.toDate()), bankId: data.bankId, isCashRescue: true,
          cashRescueSourceBankName: typeof data.bankNameSnapshot === 'string' ? data.bankNameSnapshot : null,
          explanation: typeof data.description === 'string' ? data.description : null };
      } else {
        const type = isGroup ? data.type : effectiveSource === 'legacy-gain' ? 'gain' : 'expense';
        const categorySource = isGroup ? data.categorySource ?? null : 'legacy';
        if (!['gain', 'expense'].includes(type) || (isGroup ? ((data.groupId != null && data.groupId !== scope.id) || (data.financialGroupId != null && data.financialGroupId !== scope.id) || (data.ledgerGroupId != null && data.ledgerGroupId !== scope.id) || (categorySource !== null && !['group-legacy', 'group-root', 'new'].includes(categorySource))) :
          (data.personId !== scope.uid || data.groupId != null || data.financialGroupId != null || data.ledgerGroupId != null || (data.type != null && data.type !== type))) ||
          typeof data.name !== 'string' || !data.name.trim() ||
          !validCents(data.valueInCents) || data.valueInCents <= 0 ||
          data.deleted === true || (data.status != null && !['active', 'posted', 'paid', 'received'].includes(data.status)) ||
          data.isPaid === false || data.paid === false || data.isReceived === false || data.received === false || data.isPending === true || data.pending === true ||
          data.moneyFormat === true || data.isBalanceAdjustment === true || data.isFinanceInvestment === true || data.isCashRescue === true ||
          data.isFinanceInvestmentSync === true || data.isReclaimedRecurring === true) return null;
        if (['isBankTransfer', 'isCashRescue', 'isFromMandatory', 'isFinanceInvestment', 'isInvestmentDeposit', 'isInvestmentRedemption', 'moneyFormat']
          .some(field => data[field] != null && typeof data[field] !== 'boolean')) return null;
        const isTransfer = data.isBankTransfer === true;
        const isDeposit = data.isInvestmentDeposit === true, isRedemption = data.isInvestmentRedemption === true;
        if ((isDeposit && type !== 'expense') || (isRedemption && type !== 'gain') || Number(isTransfer) + Number(isDeposit) + Number(isRedemption) > 1) return null;
        if (!isTransfer && (data.bankTransferDirection != null || data.bankTransferPairId != null)) return null;
        if (isTransfer && data.bankTransferDirection !== (type === 'gain' ? 'incoming' : 'outgoing')) return null;
        const tagValid = typeof data.tagId === 'string' && !!data.tagId && !data.tagId.includes('/') && data.tagId !== '.' && data.tagId !== '..';
        const category = tagValid ? (categorySource ? await categoryFor(scope, data.tagId, categorySource) : await uniqueHistoricalCategory(scope, data.tagId)) : null;
        const usableCategory = category && !category.blocked && (category.usageType === type || category.usageType === 'both' || category.usageType === null) ? category : null;
        const isMandatory = data.isFromMandatory === true || mandatoryIds.has(item.id);
        if (isMandatory && category?.usageType && !usableCategory) return null;
        if (!isTransfer && !isDeposit && !isRedemption && !usableCategory && !officialPersonalLegacy) return null;
        if (!isTransfer && !isDeposit && !isRedemption && !usableCategory && tagValid) issues++;
        record = { id: item.id, storageSource: effectiveSource, name: data.name, type, valueInCents: data.valueInCents,
          date: toFinancialCivilDate(data.date.toDate()), occurrenceTime: financialTime(data.date.toDate()), bankId: data.bankId, tagId: usableCategory ? `${usableCategory.source}:${data.tagId}` : null, tagName: usableCategory?.name ?? null,
          tagUsageType: usableCategory?.usageType, tagIsMandatoryExpense: usableCategory?.isMandatoryExpense, tagIsMandatoryGain: usableCategory?.isMandatoryGain,
          tagIconFamily: usableCategory?.iconFamily, tagIconName: usableCategory?.iconName, tagIconStyle: usableCategory?.iconStyle,
          isBankTransfer: isTransfer, bankTransferDirection: isTransfer ? data.bankTransferDirection : null,
          isInvestmentDeposit: isDeposit, isInvestmentRedemption: isRedemption,
          investmentNameSnapshot: typeof data.investmentNameSnapshot === 'string' ? data.investmentNameSnapshot : null,
          bankTransferSourceBankNameSnapshot: typeof data.bankTransferSourceBankNameSnapshot === 'string' ? data.bankTransferSourceBankNameSnapshot : null,
          bankTransferTargetBankNameSnapshot: typeof data.bankTransferTargetBankNameSnapshot === 'string' ? data.bankTransferTargetBankNameSnapshot : null,
          isFromMandatory: isMandatory,
          explanation: typeof data.explanation === 'string' ? data.explanation : null };
      }
      if (owner) {
        record.ownerName = owner.name;
        record.personId = owner.id;
        record.id = scopedRecordId(owner.id, record.id);
        if (record.bankId) record.bankId = scopedRecordId(owner.id, record.bankId);
        if (record.bankTransferPairId && !record.bankTransferPairId.includes(':')) record.bankTransferPairId = scopedRecordId(owner.id, record.bankTransferPairId);
        if (record.tagId) record.tagId = scopedRecordId(owner.id, record.tagId);
      }
      return { day: civilDateKey(record.date!), createdAt: data.createdAt, source: stream.source, id: record.id, record };
    }));
    const present = items.filter((item): item is NonNullable<typeof item> => item !== null);
    stream.pending.push(...present);
    issues += items.length - present.length;
  };
  const frontier = () => Math.max(...streams.map(stream => unreadDay(stream.after, stream.exhausted)));
  let boundary = frontier();
  for (let reads = 0; reads < MAX_PAGE_READS && boundary !== -Infinity &&
    streams.reduce((count, stream) => count + stream.pending.filter(item => item.day > boundary).length, 0) < MAX_PAGE_SIZE; reads++) {
    await Promise.all(streams.filter(stream => unreadDay(stream.after, stream.exhausted) === boundary).map(fetchPage));
    boundary = frontier();
  }
  const page = streams.flatMap(stream => stream.pending.filter(item => item.day > boundary)).sort((a, b) => compareMovementOrder(a, b, officialLegacy)).slice(0, MAX_PAGE_SIZE);
  const delivered = new Set(page);
  for (const stream of streams) stream.pending = stream.pending.filter(item => !delivered.has(item));
  const items = page.map(item => item.record);
  return { items, issues, cashIncomplete, cursor: streams.some(stream => stream.pending.length || !stream.exhausted) ? { streams } : null };
}
