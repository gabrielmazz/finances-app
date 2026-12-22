import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { createBank, readBank } from '../../firebase/banks';
import { createCategory } from '../../firebase/categories';
import { saveMandatoryTemplate, readMandatoryTemplate } from '../../firebase/mandatory';
import { cancelMandatoryCycle, confirmMandatoryCycle } from '../../firebase/movements';
import { setSelfAccountPermissions, watchSelfAccountPermissions } from '../../firebase/selfAccountPermissions';
import type { AccountClient } from '../../firebase/profiles';

test('NS67 grants, adjusted installments, advances and reversal preserve atomic balances', async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-lumus-foundation', firestore: { host: '127.0.0.1', port: 8089, rules: readFileSync('security/financial-canonical.rules', 'utf8') } });
  try {
    const uid = 'ns67-owner-' + Date.now();
    const db = env.authenticatedContext(uid).firestore();
    const client = { db, auth: { currentUser: { uid } } } as unknown as AccountClient;
    const scope = { kind: 'personal' as const, id: uid, uid, linkedPermissions: ['balance-adjustment','expense-cycle-adjust'] as const };
    const bank = 'mandatoryBank0000001', category = 'mandatoryTagE0000001', template = 'mandatoryExp00000001';
    const balance = async () => (await readBank(client, scope, { id: bank, source: 'new' })).balanceInCents;
    await createBank(client, scope, bank, { accountType: 'checking', name: 'Conta', institutionName: 'Banco', institutionKey: 'outro-banco', colorHex: null, initialBalanceCents: 100000, openingDate: '2025-01-01', reason: '' });
    await createCategory(client, scope, category, { name: 'Categoria obrigatória', showInBothLists: false, iconFamily: null, iconName: null, iconStyle: null, usageType: 'expense', isMandatoryExpense: true, isMandatoryGain: false });
    await saveMandatoryTemplate(client, scope, template, { type: 'expense', name: 'Curso', valueInCents: 100, categoryId: category, categorySource: 'new', description: '', dueDay: 15, usesBusinessDays: false, installmentTotal: 4, installmentTotalValueInCents: 400, installmentStartDate: '2025-05-15' }, null);
    const input = { type: 'expense' as const, name: 'Curso', amountCents: 110, categoryId: category, categorySource: 'new' as const, date: '2025-05-20', accountId: bank, explanation: '', paymentFormats: [] };
    await assert.rejects(confirmMandatoryCycle(client, scope, template, input, 1, 100));
    assert.equal(await balance(), 100000);
    await setSelfAccountPermissions(client, uid, [], ['balance-adjustment','expense-cycle-adjust']);
    assert.deepEqual((await getDoc(doc(db, 'financialUserSelfPermissions', uid))).data()?.permissions, ['balance-adjustment']);
    assert.deepEqual((await getDoc(doc(db, 'financialUserSelfCyclePermissions', uid))).data()?.permissions, ['expense-cycle-adjust']);
    const combined = await new Promise<readonly string[]>((resolve, reject) => {
      const timeout = setTimeout(() => { stop(); reject(Error('permissions/watch-timeout')); }, 10000);
      const stop = watchSelfAccountPermissions(client, uid, value => { clearTimeout(timeout); stop(); resolve(value); }, error => { clearTimeout(timeout); stop(); reject(error); });
    });
    assert.deepEqual(combined, ['balance-adjustment','expense-cycle-adjust']);
    const outsider = env.authenticatedContext('outsider').firestore();
    await assertFails(setDoc(doc(outsider, 'financialUserSelfCyclePermissions', uid), { permissions: ['gain-cycle-adjust'], updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(db, 'financialUserSelfPermissions', uid), { permissions: ['expense-cycle-adjust'], updatedAt: serverTimestamp() }));
    const first = await confirmMandatoryCycle(client, scope, template, input, 1, 100);
    assert.equal(await balance(), 99890);
    const plan = await readMandatoryTemplate(client, scope, template);
    const second = await confirmMandatoryCycle(client, scope, template, { ...input, amountCents: 100 }, 1, 100, { advanceAfterPaid: true, expectedRevision: plan.revision });
    assert.notEqual(first.id, second.id);
    assert.equal(await balance(), 99790);
    const advanced = await readMandatoryTemplate(client, scope, template);
    assert.equal(advanced.installmentsCompleted, 2);
    await assertFails(updateDoc(doc(db, 'financialContexts', `personal:${uid}`, 'mandatoryTemplates', template), { lastCycleAmountCents: 1, revision: advanced.revision + 1, updatedBy: uid, updatedAt: serverTimestamp() }));
    await cancelMandatoryCycle(client, scope, template, '2025-05', advanced.revision, second.id);
    assert.equal(await balance(), 99890);
    const restored = await readMandatoryTemplate(client, scope, template);
    assert.equal(restored.lastMovementId, first.id);
    assert.equal(restored.installmentsCompleted, 1);
    await cancelMandatoryCycle(client, scope, template, '2025-05', restored.revision, first.id);
    assert.equal(await balance(), 100000);
  } finally { await env.cleanup(); }
});
