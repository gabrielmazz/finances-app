import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDocFromServer, updateDoc, Timestamp } from 'firebase/firestore';
import { createBank, readBank } from '../../firebase/banks';
import { createCategory } from '../../firebase/categories';
import { saveMandatoryTemplate, readMandatoryTemplate } from '../../firebase/mandatory';
import { createMovement, confirmMandatoryCycle, updateMovement, cancelMandatoryCycle } from '../../firebase/movements';
import { commitRelationship, reviewRelationship, relationshipRef, setLinkedPermissions, watchRelationships, type RelationshipOverview } from '../../firebase/relationships';
import { parseLinkedPermissions, LINKED_BANK_REGISTRATION_PERMISSIONS, type LinkedPermission } from '../../domain/linkedPermissions';
import type { BankScope } from '../../domain/banks';
import type { AccountClient } from '../../firebase/profiles';
import { financialReleaseRules } from '../../script/financial-release-rules.cjs';

const bankId = 'rev4PermissionBank01', categoryId = 'rev4PermissionTag001';
const date = '2026-01-09';
const opening = { name: 'Banco da titular', institutionName: 'Banco', institutionKey: 'outro-banco', accountType: 'checking' as const,
  colorHex: null, initialBalanceCents: 10000, openingDate: '2025-01-01', reason: '' };
const mandatoryName = { gain: 'Recebimento de teste', expense: 'Pagamento de teste' };
const mandatoryId = { gain: 'rev4PermissionGain01', expense: 'rev4PermissionExp001' };

for (const mode of ['local', 'canonical'] as const) {
  test(`${mode}: titular concede um lançamento por vez no próprio banco e revoga sem permitir outras ações`, async t => {
    const env = await initializeTestEnvironment({
      projectId: mode === 'local' ? 'demo-lumus-foundation' : 'finances-app-e8685',
      firestore: { host: '127.0.0.1', port: 8089, rules: mode === 'local' ? readFileSync('firestore.rules','utf8') : financialReleaseRules().canonical },
    });
    t.after(() => env.cleanup());
    const prefix = 'rev4-' + mode;
    const owner = prefix + '-a', guest = prefix + '-z';
    const client = (uid: string) => ({ auth: { currentUser: { uid } }, db: env.authenticatedContext(uid).firestore() }) as unknown as AccountClient;
    const a = client(owner), b = client(guest);
    const own = (uid: string): BankScope => ({ uid, kind: 'personal', id: uid });
    const delegated = (permissions: readonly LinkedPermission[]): BankScope => ({ uid: guest, kind: 'personal', id: owner, canManageLinkedOwner: true, linkedPermissions: permissions });
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore(), batch = db.batch();
      for (const uid of [owner, guest]) batch.set(db.doc('users/' + uid), { name: uid, email: uid + '@test.invalid', createdAt: Timestamp.now(), adminUser: false });
      await batch.commit();
    });
    for (const [actor, uid] of [[a, owner], [b, guest]] as const) {
      await createBank(actor, own(uid), bankId, opening);
      await createCategory(actor, own(uid), categoryId, { name: 'Categoria', usageType: 'both', isMandatoryExpense: true, isMandatoryGain: true,
        showInBothLists: true, iconFamily: null, iconName: null, iconStyle: null });
    }
    for (const type of ['gain','expense'] as const) {
      await saveMandatoryTemplate(a, own(owner), mandatoryId[type], { type, name: mandatoryName[type], valueInCents: 100,
        categoryId, categorySource: 'new', description: '', dueDay: 9, usesBusinessDays: false,
        installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null }, null);
    }
    await commitRelationship(a, owner, await reviewRelationship(a, owner, guest, 'invite'));
    await commitRelationship(b, guest, await reviewRelationship(b, guest, owner, 'accept'));
    const pair = relationshipRef(a, owner, guest);
    const baseline = (await getDocFromServer(pair)).data()!;
    assert.deepEqual(parseLinkedPermissions(baseline.permissionsFromFirst), [], 'new relationships have no write permissions');
    await assertFails(updateDoc(relationshipRef(b, guest, owner), { permissionsFromFirst: [...LINKED_BANK_REGISTRATION_PERMISSIONS] }));

    let overview: RelationshipOverview | null = null;
    let watchError: unknown;
    t.after(watchRelationships(b, guest, value => { overview = value; }, error => { watchError = error; }));
    const grant = async (permissions: readonly LinkedPermission[]) => {
      const record = (await getDocFromServer(pair)).data()!;
      await setLinkedPermissions(a, owner, { id: guest, name: guest, inviteId: record.inviteId, permissions: [],
        grantedPermissions: parseLinkedPermissions(record.permissionsFromFirst) }, permissions);
      const expected = parseLinkedPermissions(permissions);
      for (let i = 0; i < 100; i++) {
        if (watchError) throw watchError;
        if (JSON.stringify(overview?.linked[0]?.permissions) === JSON.stringify(expected)) return;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      assert.fail('relationship update not observed by recipient');
    };
    const balance = async (actor: AccountClient, uid: string) => (await readBank(actor, own(uid), { id: bankId, source: 'new' })).balanceInCents;
    const movement = (type: 'gain' | 'expense', mandatory: boolean) => ({
      name: mandatory ? mandatoryName[type] : 'Avulso', date, type, amountCents: 100, accountId: bankId,
      categoryId, categorySource: 'new' as const, explanation: '', paymentFormats: [],
    });
    let sequence = 0;
    const run = (flag: typeof LINKED_BANK_REGISTRATION_PERMISSIONS[number], permissions: readonly LinkedPermission[]) => {
      const type = flag.startsWith('gain') ? 'gain' : 'expense';
      return flag.endsWith('cycle-confirm')
        ? confirmMandatoryCycle(b, delegated(permissions), mandatoryId[type], movement(type, true))
        : createMovement(b, delegated(permissions), String(++sequence).padStart(20, '0'), movement(type, false));
    };
    // Simulate a stale/permissive client: even if its local state shows the grant, the server must reject it.
    for (const key of LINKED_BANK_REGISTRATION_PERMISSIONS) await assertFails(run(key, [key]));
    assert.equal(await balance(a, owner), 10000);
    for (const allowed of LINKED_BANK_REGISTRATION_PERMISSIONS) {
      await grant([allowed]);
      for (const denied of LINKED_BANK_REGISTRATION_PERMISSIONS.filter(flag => flag !== allowed)) await assertFails(run(denied, [denied]));
      const before = (await balance(a, owner))!;
      const registered = await run(allowed, [allowed]);
      assert.equal((await getDocFromServer(doc(a.db, 'financialContexts', 'personal:' + owner, 'movements', registered.id))).data()?.createdBy, guest);
      assert.equal(registered.accountId, bankId);
      assert.equal(await balance(a, owner), before + (allowed.startsWith('gain') ? 100 : -100));
      assert.equal(await balance(b, guest), 10000);
      if (allowed.endsWith('cycle-confirm')) {
        const type = allowed.startsWith('gain') ? 'gain' : 'expense';
        const template = await readMandatoryTemplate(a, own(owner), mandatoryId[type]);
        await assertFails(cancelMandatoryCycle(b, delegated([`${type}-cycle-reverse`]), mandatoryId[type], '2026-01', template.revision));
        await cancelMandatoryCycle(a, own(owner), mandatoryId[type], '2026-01', template.revision);
      } else {
        await assertFails(updateMovement(b, delegated([`${registered.type}-manage`]), registered, null));
        await updateMovement(a, own(owner), registered, null);
      }
      assert.equal(await balance(a, owner), before);
      await grant([]);
      await assertFails(run(allowed, [allowed]));
      assert.equal(await balance(a, owner), before);
    }
    const planId = 'rev7LinkedAdv0000001';
    await saveMandatoryTemplate(a, own(owner), planId, { type: 'expense', name: 'Avanço de teste', valueInCents: 100,
      categoryId, categorySource: 'new', description: '', dueDay: 9, usesBusinessDays: false,
      installmentTotal: 3, installmentTotalValueInCents: 300, installmentStartDate: date }, null);
    const before = await balance(a, owner);
    const input = { ...movement('expense', true), name: 'Avanço de teste' };
    const first = await confirmMandatoryCycle(a, own(owner), planId, input, 1, 100);
    const firstPlan = await readMandatoryTemplate(a, own(owner), planId);
    const second = await confirmMandatoryCycle(a, own(owner), planId, { ...input, amountCents: 200 }, 2, 200,
      { advanceAfterPaid: true, expectedRevision: firstPlan.revision });
    const advanced = await readMandatoryTemplate(a, own(owner), planId);
    await assertFails(cancelMandatoryCycle(b, delegated(['expense-cycle-reverse']), planId, '2026-01', advanced.revision, second.id));
    await grant(['expense-cycle-reverse']);
    await cancelMandatoryCycle(b, delegated(['expense-cycle-reverse']), planId, '2026-01', advanced.revision, second.id);
    const restored = await readMandatoryTemplate(a, own(owner), planId);
    assert.equal(restored.lastMovementId, first.id);
    assert.equal(restored.installmentsCompleted, 1);
    assert.equal(await balance(a, owner), before! - 100);
    await grant([]);
    await assertFails(cancelMandatoryCycle(b, delegated(['expense-cycle-reverse']), planId, '2026-01', restored.revision, first.id));
    await cancelMandatoryCycle(a, own(owner), planId, '2026-01', restored.revision, first.id);
    assert.equal(await balance(a, owner), before);
  });
}
