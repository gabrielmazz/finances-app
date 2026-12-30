import { type BankAccount, type BankScope } from '../domain/banks';
import { type QuickOptions, type QuickRow, newQuickFields, previewQuickEntries, summarizeQuickEntries } from '../domain/quickEntries';

const owner: BankScope = { uid: 'owner', id: 'owner', kind: 'personal', linkedPermissions: ['balance-adjustment'] };
const bank = (id: string, scope = owner, accountType: BankAccount['accountType'] = 'checking'): BankAccount => ({
  id, scope, accountType, source: 'new', name: id, institutionKey: 'test', institutionName: 'Test',
  colorHex: null, balanceInCents: 10_000, openingDate: '2025-01-01', status: 'active', revision: 0, issue: null,
});
const row = (id: string, fields: Partial<QuickRow>): QuickRow => ({
  ...newQuickFields(), id, date: '2025-06-10', accountId: 'bank', category: 'new:tag', name: 'Descrição', amount: '10,00', ...fields,
});
const options: QuickOptions = {
  workspace: owner, banks: [bank('bank'), bank('cash', owner, 'cash')],
  categories: {
    expense: [{ id: 'new:tag', categoryId: 'tag', categorySource: 'new', name: 'Gastos' }],
    gain: [{ id: 'new:gain', categoryId: 'gain', categorySource: 'new', name: 'Ganhos' }],
  },
  types: ['expense', 'gain', 'transfer', 'deposit', 'withdrawal', 'adjustment', 'expense-cycle', 'credit-payment'],
  templates: [], investments: [], creditPurchases: [], adjustments: {}, extensions: true,
};

test('previews deposits, purchases on credit and adjustments without inflating totals', () => {
  const rows = [
    row('gain', { type: 'gain', category: 'new:gain', amount: '20,50' }),
    row('expense', { payment: 'credit' }),
    row('deposit', { type: 'deposit', accountId: 'cash', destinationId: 'bank' }),
    row('withdrawal', { type: 'withdrawal', amount: '5,50' }),
    row('adjustment', { type: 'adjustment', amount: '130,00' }),
  ];
  const check = previewQuickEntries(rows, { ...options, adjustments: {
    '["bank","2025-06-10"]': { balanceCents: 10_000 },
  } });
  expect([...check.values()].map(item => item.issue)).toEqual(Array(rows.length).fill(undefined));
  expect(check.get('adjustment')?.preview?.command).toMatchObject({
    kind: 'adjustment', input: { previousBalanceCents: 12_500, targetBalanceCents: 13_000 },
  });
  expect(summarizeQuickEntries(check.values())).toEqual({
    expenses: 1000, gains: 2050, transfers: 1000, impact: 2000, accounts: new Set(['bank', 'cash']),
  });
});

test('validates bank ownership permissions and both reference choices on a linked transfer', () => {
  const other: BankScope = { ...owner, id: 'linked', linkedPermissions: ['transfers'] };
  const workspace = { ...owner, owners: [{ id: 'owner', name: 'Eu' }, { id: 'linked', name: 'Vínculo', permissions: other.linkedPermissions }] };
  const linked = { ...bank('linked:bank', other), referenceAt: new Date('2025-06-10T18:00:00Z') };
  const linkedOptions = { ...options, workspace, banks: [bank('bank'), linked] };
  const transfer = row('transfer', { type: 'transfer', destinationId: linked.id, destinationReference: 'included' });
  const check = previewQuickEntries([transfer, row('denied', { accountId: linked.id })], linkedOptions);
  expect(check.get('transfer')?.preview?.command).toMatchObject({ kind: 'transfer', destinationRecord: linked.id });
  expect(check.get('denied')?.issue).toBe('movements/invalid-account');
  expect(summarizeQuickEntries(check.values())).toMatchObject({ expenses: 0, gains: 0, transfers: 1000, impact: -1000 });
  expect(previewQuickEntries([{ ...transfer, destinationReference: '' }], linkedOptions).get('transfer')?.issue).toBe('movements/reference-confirmation-required');
});

test('simulates successive installments, puts the rounding remainder in the last one and blocks accidental duplicate cycles', () => {
  const template: QuickOptions['templates'][number] = {
    id: 'plan', type: 'expense', name: 'Curso', label: 'Curso', categoryId: 'tag', categorySource: 'new',
    valueInCents: 3333, dueDay: 10, description: '', usesBusinessDays: false, installmentTotal: 3,
    installmentTotalValueInCents: 10000, installmentStartDate: '2025-04-10', revision: 7, isActive: true,
    installmentsCompleted: 0, lastCycle: null, lastMovementDate: null, lastAmountCents: null, lastInstallments: 0,
  };
  const cycle = (id: string, date: string) => row(id, { type: 'expense-cycle', itemId: template.id, amount: '', date });
  const check = previewQuickEntries([
    cycle('april', '2025-04-10'), cycle('repeat', '2025-04-10'), cycle('may', '2025-05-10'), cycle('june', '2025-06-10'),
  ], { ...options, templates: [template] });
  expect(check.get('repeat')?.issue).toBe('mandatory/cycle-already-confirmed');
  expect(check.get('june')?.preview?.command).toMatchObject({ kind: 'cycle', revision: 9, planned: 3334, input: { amountCents: 3334 } });
});

test('credit settlement affects the bank once and stays out of expense totals', () => {
  const rows = [
    row('first', { type: 'credit-payment', itemId: 'credit-entry' }),
    row('repeat', { type: 'credit-payment', itemId: 'credit-entry' }),
  ];
  const check = previewQuickEntries(rows, { ...options, creditPurchases: [
    { id: 'credit-entry', name: 'Loja', accountId: 'bank', amountCents: 250, date: '2025-06-01' },
  ] });
  expect(check.get('repeat')?.issue).toBe('movements/invalid-credit-purchase');
  expect(summarizeQuickEntries(check.values())).toMatchObject({ expenses: 0, gains: 0, impact: -250 });
});

test('allows an authorized discount for multiple mandatory installments and previews only the effective payment', () => {
  const template: QuickOptions['templates'][number] = {
    id: 'discountPlan', type: 'expense', name: 'Seguro', label: 'Seguro', categoryId: 'tag', categorySource: 'new',
    valueInCents: 3528, dueDay: 10, description: '', usesBusinessDays: false, installmentTotal: 3,
    installmentTotalValueInCents: 10586, installmentStartDate: '2025-04-10', revision: 7, isActive: true,
    installmentsCompleted: 1, lastCycle: '2025-06', lastMovementDate: '2025-06-01', lastAmountCents: 3528, lastInstallments: 1,
  };
  const draft = row('discount', { type: 'expense-cycle', itemId: template.id, installments: '2', amount: '67,97', advance: 'yes' });
  const allowed = { ...options, templates: [template], workspace: { ...owner, linkedPermissions: ['expense-cycle-adjust'] as const } };
  const preview = previewQuickEntries([draft], allowed);
  expect(preview.get(draft.id)?.preview?.command).toMatchObject({ kind: 'cycle', planned: 7058, installments: 2, revision: 7, advance: true, input: { amountCents: 6797 } });
  expect(summarizeQuickEntries(preview.values())).toMatchObject({ expenses: 6797, impact: -6797 });
  expect(previewQuickEntries([draft], { ...allowed, workspace: owner }).get(draft.id)?.issue).toBe('relationships/operation-denied');
  expect(previewQuickEntries([{ ...draft, installments: '3' }], allowed).get(draft.id)?.issue).toBe('mandatory/invalid-installments');
});
