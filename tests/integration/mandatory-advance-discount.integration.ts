import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';
import type { BankScope } from '../../domain/banks';
import { mandatoryAmount } from '../../domain/mandatory';
import { createBank, readBank } from '../../firebase/banks';
import { createCategory } from '../../firebase/categories';
import { saveMandatoryTemplate, readMandatoryTemplate } from '../../firebase/mandatory';
import { cancelMandatoryCycle, confirmMandatoryCycle } from '../../firebase/movements';
import { setSelfAccountPermissions } from '../../firebase/selfAccountPermissions';
import type { AccountClient } from '../../firebase/profiles';

const ruleFiles = ['firestore.rules', 'security/financial-canonical.rules'];
if (process.env.LUMUS_TEST_PUBLISHED_RULES_CANDIDATE) ruleFiles.push(process.env.LUMUS_TEST_PUBLISHED_RULES_CANDIDATE);

for (const rules of ruleFiles) {
  test(`${rules}: discounted multi-installment confirmation and separate advance are atomic and permission-checked`, async () => {
    const env = await initializeTestEnvironment({ projectId: 'demo-lumus-foundation', firestore: {
      host: '127.0.0.1', port: 8089, rules: readFileSync(rules, 'utf8'),
    } });
    try {
      const uid = 'advance-discount-' + Date.now();
      const db = env.authenticatedContext(uid).firestore();
      const client = { db, auth: { currentUser: { uid } } } as unknown as AccountClient;
      const plain: BankScope = { kind: 'personal', id: uid, uid };
      const granted: BankScope = { ...plain, linkedPermissions: ['expense-cycle-adjust'] };
      const bank = 'discountBank00000001', category = 'discountTag000000001', template = 'discountPlan00000001';
      const balance = async () => (await readBank(client, plain, { id: bank, source: 'new' })).balanceInCents;
      const plan = () => readMandatoryTemplate(client, plain, template);
      await createBank(client, plain, bank, { accountType: 'checking', name: 'Conta', institutionName: 'Banco', institutionKey: 'outro-banco', colorHex: null, initialBalanceCents: 200000, openingDate: '2025-01-01', reason: '' });
      await createCategory(client, plain, category, { name: 'Categoria obrigatória', showInBothLists: false, iconFamily: null, iconName: null, iconStyle: null, usageType: 'expense', isMandatoryExpense: true, isMandatoryGain: false });
      await saveMandatoryTemplate(client, plain, template, { type: 'expense', name: 'Seguro de teste', valueInCents: 36000, categoryId: category, categorySource: 'new', description: '', dueDay: 15, usesBusinessDays: false, installmentTotal: 4, installmentTotalValueInCents: 144000, installmentStartDate: '2025-05-15' }, null);
      const input = { type: 'expense' as const, name: 'Seguro de teste', amountCents: 69000, categoryId: category, categorySource: 'new' as const, date: '2025-05-20', accountId: bank, explanation: '', paymentFormats: [] };
      await assert.rejects(confirmMandatoryCycle(client, plain, template, input, 2, 72000), /relationships\/operation-denied/);
      // A claimed client grant is not a grant in Firestore.
      await assert.rejects(confirmMandatoryCycle(client, granted, template, input, 2, 72000));
      assert.equal(await balance(), 200000);
      assert.equal((await plan()).installmentsCompleted, 0);
      await setSelfAccountPermissions(client, uid, [], ['expense-cycle-adjust']);
      await assert.rejects(confirmMandatoryCycle(client, granted, template, input, 2, 70000), /mandatory\/conflict/);
      await assert.rejects(confirmMandatoryCycle(client, granted, template, input, 2), /mandatory\/conflict/);
      await assert.rejects(confirmMandatoryCycle(client, granted, template, input, 5, 72000), /mandatory\/invalid-installments/);
      const first = await confirmMandatoryCycle(client, granted, template, input, 2, 72000);
      assert.equal((await confirmMandatoryCycle(client, granted, template, input, 2, 72000)).id, first.id);
      assert.equal(await balance(), 131000);
      const firstPlan = await plan();
      assert.equal(firstPlan.installmentsCompleted, 2);
      assert.equal(firstPlan.lastAmountCents, 69000);
      assert.equal(mandatoryAmount(firstPlan, 2), 72000);
      const ledger = (await getDoc(doc(db, 'financialContexts', `personal:${uid}`, 'movements', first.id))).data()!;
      assert.equal(ledger.amountCents, 69000);
      assert.equal(ledger.plannedInstallmentCents, 72000);
      assert.equal(ledger.installmentCount, 2);
      // Same paid cycle: a separate discounted advance settles all remaining installments.
      const advance = { advanceAfterPaid: true, expectedRevision: firstPlan.revision };
      await assert.rejects(confirmMandatoryCycle(client, granted, template, input, 2, 72000, { ...advance, expectedRevision: firstPlan.revision - 1 }), /mandatory\/conflict/);
      const second = await confirmMandatoryCycle(client, granted, template, input, 2, 72000, advance);
      assert.notEqual(second.id, first.id);
      assert.equal((await confirmMandatoryCycle(client, granted, template, input, 2, 72000, advance)).id, second.id);
      assert.equal(await balance(), 62000);
      const closed = await plan();
      assert.equal(closed.installmentsCompleted, 4);
      assert.equal(closed.lastCycleAmountCents, 138000);
      assert.equal(closed.lastCycleInstallments, 4);
      assert.equal(closed.installmentTotalValueInCents, 144000);
      await assert.rejects(cancelMandatoryCycle(client, granted, template, '2025-05', closed.revision, first.id), /mandatory\/conflict/);
      await assert.rejects(cancelMandatoryCycle(client, granted, template, '2025-05', firstPlan.revision, second.id), /mandatory\/conflict/);
      assert.equal(await balance(), 62000);
      await cancelMandatoryCycle(client, granted, template, '2025-05', closed.revision, second.id);
      assert.equal(await balance(), 131000);
      const restored = await plan();
      assert.equal(restored.installmentsCompleted, 2);
      assert.equal(restored.lastMovementId, first.id);
      // Re-register with the correct discount after undoing the earlier advance.
      const corrected = await confirmMandatoryCycle(client, granted, template, { ...input, amountCents: 66000 }, 2, 72000,
        { advanceAfterPaid: true, expectedRevision: restored.revision });
      assert.notEqual(corrected.id, second.id);
      assert.equal(await balance(), 65000);
      const correctedPlan = await plan();
      assert.equal(correctedPlan.installmentsCompleted, 4);
      await cancelMandatoryCycle(client, granted, template, '2025-05', correctedPlan.revision, corrected.id);
      assert.equal(await balance(), 131000);
      const restoredAgain = await plan();
      assert.equal(restoredAgain.lastMovementId, first.id);
      await cancelMandatoryCycle(client, granted, template, '2025-05', restoredAgain.revision, first.id);
      assert.equal(await balance(), 200000);
      assert.equal((await plan()).installmentsCompleted, 0);
    } finally { await env.cleanup(); }
  });
}
