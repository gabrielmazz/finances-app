import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { type BankScope } from '../../domain/banks';
import { type QuickOptions, type QuickRow, newQuickFields, previewQuickEntries } from '../../domain/quickEntries';
import { createBank, readBank } from '../../firebase/banks';
import { createCategory } from '../../firebase/categories';
import { LOCAL_PROJECT_ID } from '../../firebase/config';
import { readMandatoryTemplate, saveMandatoryTemplate } from '../../firebase/mandatory';
import { cancelMandatoryCycle, newMovementId, readOpenCreditPurchases } from '../../firebase/movements';
import type { AccountClient } from '../../firebase/profiles';
import { commitQuickEntry, prepareQuickCommit } from '../../firebase/quickEntries';

for (const rules of ['firestore.rules', 'security/financial-canonical.rules']) {
  test(`${rules}: mixed entries are atomic per row and recover idempotently`, async () => {
    const env = await initializeTestEnvironment({ projectId: LOCAL_PROJECT_ID, firestore: {
      host: '127.0.0.1', port: 8089, rules: readFileSync(rules, 'utf8'),
    } });
    try {
      const uid = `quick-${Date.now()}`, scope: BankScope = { uid, id: uid, kind: 'personal' };
      const db = env.authenticatedContext(uid).firestore();
      const client = { db, auth: { currentUser: { uid } } } as unknown as AccountClient;
      const nextId = () => newMovementId(client, scope);
      const account = nextId(), cash = nextId(), gain = nextId(), expense = nextId(), plan = nextId();
      const bank = { name: 'Conta', institutionKey: 'outro-banco', institutionName: 'Banco',
        accountType: 'checking' as const, colorHex: null, initialBalanceCents: 10_000, openingDate: '2025-01-01', reason: '' };
      const category = { name: 'Categoria', isMandatoryExpense: false, isMandatoryGain: false,
        showInBothLists: false, iconFamily: null, iconName: null, iconStyle: null };
      await createBank(client, scope, account, bank);
      await createBank(client, scope, cash, { ...bank, name: 'Carteira', accountType: 'cash' });
      await createCategory(client, scope, gain, { ...category, usageType: 'gain' });
      await createCategory(client, scope, expense, { ...category, usageType: 'expense', isMandatoryExpense: true, showInBothLists: true });
      await saveMandatoryTemplate(client, scope, plan, {
        type: 'expense', name: 'Curso', valueInCents: 500, categoryId: expense, categorySource: 'new', description: '',
        dueDay: 15, usesBusinessDays: false, installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
      }, null);
      const baseline = (id: string) => readBank(client, scope, { id, source: 'new' });
      const options: QuickOptions = {
        workspace: scope, banks: await Promise.all([baseline(account), baseline(cash)]), investments: [], creditPurchases: [],
        adjustments: {}, types: ['expense', 'gain', 'deposit', 'withdrawal', 'expense-cycle', 'credit-payment'], extensions: true,
        templates: [{ ...await readMandatoryTemplate(client, scope, plan), label: 'Curso' }],
        categories: {
          gain: [{ id: `new:${gain}`, categoryId: gain, categorySource: 'new', name: 'Ganhos' }],
          expense: [{ id: `new:${expense}`, categoryId: expense, categorySource: 'new', name: 'Despesas' }],
        },
      };
      const draft = (fields: Partial<QuickRow>): QuickRow => ({
        ...newQuickFields(), id: nextId(), name: 'Registro', date: '2025-06-10', accountId: account, amount: '10,00', ...fields,
      });
      const rows = [
        draft({ type: 'gain', category: `new:${gain}` }), draft({ payment: 'credit', category: `new:${expense}` }),
        draft({ type: 'deposit', accountId: cash, destinationId: account, amount: '8,00' }),
        draft({ type: 'expense-cycle', itemId: plan, amount: '' }),
      ];
      const pending = previewQuickEntries(rows, options);
      for (const row of rows) {
        const entry = pending.get(row.id);
        assert.ok(entry?.preview, entry?.issue);
        const command = await prepareQuickCommit(client, scope, entry.preview.command);
        await commitQuickEntry(client, scope, row.id, command);
        await commitQuickEntry(client, scope, row.id, command);
      }
      assert.equal((await baseline(account)).balanceInCents, 11_300);
      assert.equal((await baseline(cash)).balanceInCents, 9_200);
      const purchases = [];
      for await (const purchase of readOpenCreditPurchases(client, scope)) purchases.push(purchase);
      const credit = draft({ type: 'credit-payment', itemId: rows[1].id });
      const creditPreview = previewQuickEntries([credit], { ...options, banks: [await baseline(account)], creditPurchases: purchases }).get(credit.id)?.preview;
      assert.ok(creditPreview);
      await commitQuickEntry(client, scope, credit.id, creditPreview.command);
      await commitQuickEntry(client, scope, credit.id, creditPreview.command);
      assert.equal((await baseline(account)).balanceInCents, 10_300);
      assert.equal((await getDocs(query(collection(db, 'financialContexts', `personal:${uid}`, 'movements'), limit(20)))).size, 6);
      const cycle = rows[3], cycleCommand = pending.get(cycle.id)!.preview!.command;
      await cancelMandatoryCycle(client, scope, plan, '2025-06', 1);
      await assert.rejects(commitQuickEntry(client, scope, cycle.id, cycleCommand), /mandatory\/conflict/);
      assert.equal((await baseline(account)).balanceInCents, 10_800);
    } finally {
      await env.cleanup();
    }
  });
}
