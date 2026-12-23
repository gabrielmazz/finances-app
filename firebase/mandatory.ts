import { parseMandatoryReminder } from '../utils/mandatoryReminderConfig';
import { collection, deleteField, doc, documentId, getDocFromServer, getDocsFromServer, limit, orderBy, query, runTransaction, serverTimestamp, startAfter, Timestamp, where, type DocumentData } from 'firebase/firestore';
import { bankContextKey, requireBankEnvironment, requireBankReadEnvironment } from './banks';
import { readCategory } from './categories';
import type { AccountClient } from './profiles';
import { ownerBankScope, requireLinkedPermission, resolveScopedRecord, scopedRecordId, type BankScope } from '../domain/banks';
import { validateMandatory, type MandatoryInput, type MandatoryTemplate } from '../domain/mandatory';
import type { MovementType } from '../domain/movements';
import { isTagVisibleInMandatoryUsageList } from '../utils/tagUsage';

function templates(client: AccountClient, scope: BankScope) {
  requireBankReadEnvironment(client, scope);
  return collection(client.db, 'financialContexts', bankContextKey(scope), 'mandatoryTemplates');
}

export function mandatoryRef(client: AccountClient, scope: BankScope, id: string) {
  if (!/^[A-Za-z0-9]{20}$/.test(id)) throw Error('mandatory/invalid-id');
  return doc(templates(client, scope), id);
}

export function parseMandatory(id: string, data: DocumentData): MandatoryTemplate {
  if (data.paymentMethod !== undefined && data.paymentMethod !== 'credit') throw Error('mandatory/invalid-payment-method');
  const start = data.installmentStartDate?.toDate();
  const last = data.lastMovementDate?.toDate();
  return {
    ...validateMandatory({
      ...parseMandatoryReminder(data), type: data.type, paymentMethod: data.paymentMethod === 'credit' ? 'credit' : undefined,
      name: data.name, valueInCents: data.valueInCents, categoryId: data.categoryId,
      categorySource: data.categorySource, description: data.description, dueDay: data.dueDay,
      usesBusinessDays: data.usesBusinessDays, installmentTotal: data.installmentTotal,
      installmentTotalValueInCents: data.installmentTotalValueInCents,
      installmentStartDate: start ? start.toISOString().slice(0, 10) : null,
    }),
    id, revision: data.revision, isActive: data.isActive, installmentsCompleted: data.installmentsCompleted,
    lastCycle: data.lastCycle, lastMovementDate: last ? last.toISOString().slice(0, 10) : null,
    lastMovementId: typeof data.lastMovementId === 'string' ? data.lastMovementId : null,
    lastAmountCents: data.lastAmountCents, lastInstallments: data.lastInstallments,
    lastCycleAmountCents: typeof data.lastCycleAmountCents === 'number' ? data.lastCycleAmountCents : data.lastAmountCents,
    lastCycleInstallments: typeof data.lastCycleInstallments === 'number' ? data.lastCycleInstallments : data.lastInstallments,
  };
}

export async function readMandatoryTemplate(client: AccountClient, scope: BankScope, id: string): Promise<MandatoryTemplate> {
  if (scope.owners) {
    const target = resolveScopedRecord(scope, id);
    const template = await readMandatoryTemplate(client, target.scope, target.id);
    return { ...template, id, categoryId: scopedRecordId(target.scope.id, template.categoryId) };
  }
  const result = await getDocFromServer(mandatoryRef(client, scope, id));
  requireBankReadEnvironment(client, scope);
  if (!result.exists()) throw Error('mandatory/not-found');
  return parseMandatory(result.id, result.data());
}

export async function readMandatoryPage(client: AccountClient, scope: BankScope, type: MovementType, after?: string | null): Promise<{ items: MandatoryTemplate[]; next: string | null }> {
  if (scope.owners) {
    const target = resolveScopedRecord(scope, after ?? scopedRecordId(scope.owners[0].id, ''));
    const index = scope.owners.findIndex(owner => owner.id === target.scope.id);
    const owner = scope.owners[index], nextOwner = scope.owners[index + 1];
    const page = await readMandatoryPage(client, target.scope, type, target.id);
    if (!page.items.length && !page.next && nextOwner) return readMandatoryPage(client, scope, type, scopedRecordId(nextOwner.id, ''));
    return {
      items: page.items.map(item => ({ ...item, id: scopedRecordId(owner.id, item.id), categoryId: scopedRecordId(owner.id, item.categoryId), name: `${item.name} · ${owner.name}` })),
      next: page.next ? scopedRecordId(owner.id, page.next) : nextOwner ? scopedRecordId(nextOwner.id, '') : null,
    };
  }
  const result = await getDocsFromServer(query(templates(client, scope), where('type', '==', type), where('isActive', '==', true), orderBy(documentId()), ...(after ? [startAfter(after)] : []), limit(20)));
  requireBankReadEnvironment(client, scope);
  return { items: result.docs.map(item => parseMandatory(item.id, item.data())), next: result.size === 20 ? result.docs.at(-1)!.id : null };
}

export async function readMandatoryList(client: AccountClient, scope: BankScope, type: MovementType, isCurrent: () => boolean) {
  const items: MandatoryTemplate[] = [];
  let cursor: string | null = null;
  do {
    if (!isCurrent()) return null;
    const page = await readMandatoryPage(client, scope, type, cursor);
    items.push(...page.items);
    cursor = page.next;
  } while (cursor);
  return isCurrent() ? items : null;
}

export function newMandatoryId(client: AccountClient, scope: BankScope) {
  requireBankEnvironment(client, scope);
  return doc(templates(client, scope)).id;
}

export async function saveMandatoryTemplate(client: AccountClient, scope: BankScope, id: string, input: MandatoryInput, expectedRevision: number | null) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, `${input.type}-template-${expectedRevision === null ? 'create' : 'manage'}`);
  const value = validateMandatory(input), ref = mandatoryRef(client, scope, id);
  await runTransaction(client.db, async tx => {
    const snap = await tx.get(ref);
    requireBankEnvironment(client, scope);
    const { paymentMethod, ...templateValue } = value;
    const fields = { ...templateValue, ...(paymentMethod ? { paymentMethod } : {}), installmentStartDate: value.installmentStartDate ? Timestamp.fromDate(new Date(value.installmentStartDate + 'T00:00:00Z')) : null };
    const previous = snap.exists() ? parseMandatory(id, snap.data()) : null;
    if (!previous || previous.categoryId !== value.categoryId || previous.categorySource !== value.categorySource) {
      const category = await readCategory(client, scope, { id: value.categoryId, source: value.categorySource });
      if (category.status !== 'active' || category.blocked || !isTagVisibleInMandatoryUsageList(category, value.type)) throw Error('movements/invalid-category');
    }
    if (!previous && expectedRevision === null) {
      tx.set(ref, { ...fields, revision: 0, isActive: true, installmentsCompleted: 0, lastCycle: null, lastMovementDate: null,
        lastAmountCents: null, lastInstallments: 0,
        updatedBy: scope.uid, updatedAt: serverTimestamp() });
      return;
    }
    if (!previous) throw Error('mandatory/not-found');
    const current = previous;
    if (current.type !== value.type || !current.isActive) throw Error('mandatory/conflict');
    if (expectedRevision === null) {
      if (Object.entries(value).every(([key, field]) => Reflect.get(current, key) === field)) return;
      throw Error('mandatory/conflict');
    }
    if (current.revision !== expectedRevision) throw Error('mandatory/conflict');
    if (current.installmentsCompleted > 0 && (current.installmentTotal !== value.installmentTotal ||
      current.installmentTotalValueInCents !== value.installmentTotalValueInCents || current.installmentStartDate !== value.installmentStartDate)) throw Error('mandatory/installments-started');
    tx.update(ref, { ...fields, ...(paymentMethod ? {} : { paymentMethod: deleteField() }), revision: expectedRevision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
  });
  return readMandatoryTemplate(client, scope, id);
}

export async function archiveMandatoryTemplate(client: AccountClient, scope: BankScope, expected: MandatoryTemplate) {
  requireBankEnvironment(client, scope);
  requireLinkedPermission(scope, `${expected.type}-template-manage`);
  const ref = mandatoryRef(client, scope, expected.id);
  await runTransaction(client.db, async tx => {
    const snap = await tx.get(ref);
    requireBankEnvironment(client, scope);
    if (!snap.exists()) throw Error('mandatory/not-found');
    const current = parseMandatory(expected.id, snap.data());
    if (!current.isActive) return;
    if (current.revision !== expected.revision) throw Error('mandatory/conflict');
    tx.update(ref, { isActive: false, revision: current.revision + 1, updatedBy: scope.uid, updatedAt: serverTimestamp() });
  });
}
