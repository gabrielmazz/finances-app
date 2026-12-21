import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, limit, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore';
import { archiveBank, createBank, readBank, readBankPage, updateBank } from '../../firebase/banks';
import { archiveCategory, createCategory, readCategory, readCategorySlice } from '../../firebase/categories';
import { archiveMandatoryTemplate, readMandatoryPage, readMandatoryTemplate, saveMandatoryTemplate } from '../../firebase/mandatory';
import { cancelBankOperation, cancelMandatoryCycle, confirmMandatoryCycle, createBankBalanceAdjustment, createBankTransfer, createCashWithdrawal, createMovement, readBankBalanceAtDate, readMovement, readMovementTimeline, readTransferCounterpartyName, updateMovement, type TimelineCursor } from '../../firebase/movements';
import type { AccountClient } from '../../firebase/profiles';
import { setSelfAccountPermissions } from '../../firebase/selfAccountPermissions';
import { commitRelationship, relationshipRef, reviewRelationship, setLinkedPermissions, setRelationshipDisplayName, watchRelationships, type RelationshipAction, type RelationshipOverview } from '../../firebase/relationships';
import { investmentPortfolio, readInvestmentHoldings } from '../../firebase/investments';
import { LINKED_PERMISSIONS, type LinkedPermission } from '../../domain/linkedPermissions';
import { summarizeCategoryAnalysis } from '../../domain/categoryAnalysis';
import { summarizeHomeHistory } from '../../domain/homeHistory';
import { prepareRecoveredRelationship } from '../../script/relationship-recovery';
import { planMigration } from '../../script/financial-migration/plan';
import { i, s, type MigrationDocument } from '../../script/financial-migration/records';
import { financialReleaseRules } from '../../script/financial-release-rules.cjs';

const bankId = 'relationshipBank0001', tagId = 'relationshipTag00001', templateId = 'relationshipTem00001';
const secondBankId = 'otherBank00000000001';
const transferId = 'relationshipTra00001';
const gainId = 'relationshipGain0001';
const investmentId = 'investmentSource001A';
const date = Timestamp.fromDate(new Date('2026-01-06T00:00:00Z'));
const now = Timestamp.fromMillis(Date.now() - 60_000), old = Timestamp.fromMillis(now.toMillis() - 3_600_000);
const account = (id: string, amount: number) => ({ schemaVersion: 1, scopeKind: 'personal', scopeId: id,
  name: 'Banco', institutionName: 'Banco', accountType: 'checking', institutionKey: 'outro-banco', colorHex: null,
  initialBalanceCents: amount, openingDate: date, createdAt: date, createdBy: id, updatedAt: date, updatedBy: id, status: 'active', revision: 0 });
const root = (id: string) => 'financialContexts/personal:' + id;
const scope = (actor: string, owner: string) => ({ uid: actor, id: owner, kind: 'personal' as const });
const config = { host: '127.0.0.1', port: 8089 };

test('projeção de investimento preserva origem, comprova titular e reduz os campos compartilhados', () => {
  const uid = 'investment-owner';
  const time = { timestampValue: date.toDate().toISOString() };
  const bank: MigrationDocument = { path: 'banks/' + bankId, fields: { name: s('Banco'), personId: s(uid) } };
  const account: MigrationDocument = { path: root(uid) + '/bankAccounts/' + bankId, fields: {
    schemaVersion: i(1), scopeKind: s('personal'), scopeId: s(uid), name: s('Banco'), status: s('active'),
    historicalSourcePath: s(bank.path),
  } };
  const holding: MigrationDocument = { path: 'financeInvestments/' + investmentId, fields: {
    name: s('Carteira'), personId: s(uid), bankId: s(bankId), initialValueInCents: i(1500),
    currentValueInCents: i(1800), date: time, description: s('Nota privada'),
  } };
  const identities = [{ uid, disabled: false }];
  const expected = { path: root(uid) + '/investments/' + investmentId, fields: {
    schemaVersion: i(1), scopeKind: s('personal'), scopeId: s(uid), name: s('Carteira'), bankId: s(bankId),
    initialValueInCents: i(1500), currentValueInCents: i(1800), valuationAt: time, status: s('active'),
    historicalSourcePath: s(holding.path),
  } };
  const values = [bank, account, holding];
  const projected = planMigration(values, identities);
  assert.deepEqual(projected.steps.find(step => step.sources.includes(holding.path)), {
    sources: [holding.path, bank.path, account.path], destinations: [expected],
  });
  assert.equal(holding.fields.description.stringValue, 'Nota privada');
  assert.equal(planMigration([...values, expected], identities).entries.find(item => item.path === holding.path)?.classification, 'ALREADY_MIGRATED');
  const tracked = { ...expected, fields: { ...expected.fields, schemaVersion: i(2), assetType: s('etf'),
    redemptionTerm: s('anytime'), description: s(''), cdiPercentageInBasisPoints: i(0),
    contributionsCents: i(1500), redemptionsCents: i(0), currentValueInCents: i(2000), revision: i(0), lastEventId: s(bankId),
  } };
  const event: MigrationDocument = { path: root(uid) + '/investmentEvents/' + bankId, fields: {
    investmentId: s(investmentId), sequence: i(0), kind: s('valuation'), date: time, createdAt: time, bankId: s(bankId),
    value: i(2000), contributions: i(1500), redemptions: i(0), amount: i(2000), fees: i(0), previousDate: time,
    previousValue: i(1800), previousContributions: i(1500), previousRedemptions: i(0),
  } };
  const evolved = planMigration([...values, tracked, event], identities);
  assert.ok([holding.path, tracked.path, event.path].every(path =>
    evolved.entries.find(item => item.path === path)?.classification === 'ALREADY_MIGRATED'));
  assert.equal(evolved.steps.flatMap(step => step.destinations).some(item => item.path === tracked.path), false);
  const unverified = planMigration([bank, holding], identities);
  assert.equal(unverified.entries.find(item => item.path === holding.path)?.classification, 'REQUIRES_REVIEW');
});

for (const rules of ['local', 'canonical', 'canary'] as const) {
  test(`${rules}: consentimento mútuo, isolamento, concorrência, consulta consolidada e revogação`, async t => {
    const prefix = 'relationship-' + rules + '-';
    const uid = { a: prefix + 'z', b: prefix + 'a', c: prefix + 'b', d: prefix + 'd', e: prefix + 'e' };
    const candidate = rules === 'canonical' ? process.env.LUMUS_RELATIONSHIP_RELEASE_RULES : undefined;
    const source = candidate ? readFileSync(candidate, 'utf8')
      : rules === 'local' ? readFileSync('firestore.rules', 'utf8') : financialReleaseRules()[rules];
    const projectId = rules === 'local' ? 'demo-lumus-foundation' : 'finances-app-e8685';
    const env = await initializeTestEnvironment({ projectId, firestore: { ...config, rules: source } });
    t.after(() => env.cleanup());
    const client = (owner: string) => ({ auth: { currentUser: { uid: owner } }, db: env.authenticatedContext(owner).firestore() }) as unknown as AccountClient;
    const a = client(uid.a), b = client(uid.b), c = client(uid.c), d = client(uid.d);
    const path = (client: AccountClient, owner: string, module: string, id: string) => doc(client.db, root(owner), module, id);
    const commit = async (from: AccountClient, to: string, action: RelationshipAction) => {
      const fromId = from.auth.currentUser!.uid;
      const review = await reviewRelationship(from, fromId, to, action);
      await commitRelationship(from, fromId, review);
    };
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore(), batch = db.batch();
      for (const [person, id] of Object.entries(uid)) {
        const relatedIdUsers = person === 'd' ? [uid.a, uid.e] : person === 'a' ? [uid.d, uid.e] : person === 'e' ? [uid.a, uid.d] : [];
        batch.set(db.doc('users/' + id), { name: person.toUpperCase(), email: 'private@example.invalid', relatedIdUsers });
        batch.set(db.doc('banks/' + bankId + id), { personId: id, financialGroupId: 'inaccessible-group' });
        batch.set(db.doc(root(id) + '/bankAccounts/' + bankId), account(id, person === 'b' ? 4000 : 7000));
        batch.set(db.doc(root(id) + '/accountOpenings/' + bankId), { schemaVersion: 1, type: 'opening',
          accountId: bankId, scopeKind: 'personal', scopeId: id, date, amountCents: person === 'b' ? 4000 : 7000, createdBy: id, createdAt: date });
        batch.set(db.doc(root(id) + '/bankAccounts/' + secondBankId), account(id, 0));
        batch.set(db.doc(root(id) + '/accountOpenings/' + secondBankId), { schemaVersion: 1, type: 'opening',
          accountId: secondBankId, scopeKind: 'personal', scopeId: id, date, amountCents: 0, createdBy: id, createdAt: date });
        batch.set(db.doc(root(id) + '/categories/' + tagId), { schemaVersion: 1, scopeKind: 'personal', scopeId: id,
          name: 'Categoria', usageType: 'both', status: 'active', revision: 0, iconFamily: null, iconName: null, iconStyle: null });
        batch.set(db.doc(root(id) + '/investments/' + investmentId), { schemaVersion: 1, scopeKind: 'personal',
          scopeId: id, name: 'Investimento', bankId, initialValueInCents: 500, currentValueInCents: person === 'b' ? 700 : 900,
          historicalSourcePath: 'financeInvestments/' + investmentId, status: 'active', valuationAt: date });
        batch.set(db.doc(root(id) + '/mandatoryTemplates/' + templateId), { schemaVersion: 1, scopeKind: 'personal', scopeId: id,
          type: 'gain', name: 'Salário', valueInCents: 2000, categoryId: tagId, categorySource: 'new', description: '',
          dueDay: 10, usesBusinessDays: false, installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
          revision: 0, isActive: true, installmentsCompleted: 0, lastCycle: null, lastMovementDate: null, lastAmountCents: null, lastInstallments: null });
        const movement = { schemaVersion: 1, scopeKind: 'personal', scopeId: id, status: 'posted', revision: 0,
          name: 'Receita', date, amountCents: person === 'b' ? 250 : 500, accountId: bankId, explanation: '', paymentFormats: [],
          createdBy: id, createdAt: date, updatedAt: date };
        batch.set(db.doc(root(id) + '/movements/' + gainId), { ...movement, type: 'gain', categoryId: tagId, categorySource: 'new', isFromMandatory: false });
        for (const [kind, type, suffix, bank] of [['transfer-out', 'expense', '', bankId], ['transfer-in', 'gain', '-credit', 'otherBank00000000001']]) {
          batch.set(db.doc(root(id) + '/movements/' + transferId + suffix), { ...movement, name: 'Transferência',
            type, amountCents: 999, accountId: bank, operation: kind, transferId });
        }
      }
      batch.set(db.doc(`userRelationshipGrants/${uid.a}/related/${uid.d}`), { acceptedAt: old });
      batch.set(db.doc(`userRelationshipGrants/${uid.d}/related/${uid.a}`), { acceptedAt: old });
      batch.set(db.doc(`userRelationshipGrants/${uid.a}/related/${uid.e}`), { acceptedAt: old });
      const legacyPair = db.doc(`sparkUserRelationships/${uid.d}/sparkRelationshipPairs/${uid.e}`);
      batch.set(legacyPair, { schemaVersion: 1, participants: [uid.d, uid.e].sort(), status: 'linked', revision: 2,
        createdAt: old, updatedAt: now, acceptedAt: now, senderId: uid.d, senderName: 'D', inviteId: 'legacyReceipt',
        lastActorId: uid.e, lastOperationId: 'legacyReceipt2' });
      batch.set(db.doc(`financialUserLinks/${uid.d}:${uid.e}`), {
        schemaVersion: 1, participants: [uid.d, uid.e], status: 'invited', revision: 1,
        createdAt: old, updatedAt: old, acceptedAt: null, senderId: uid.d, senderName: 'D',
        inviteId: 'oldInvite01', lastActorId: uid.d, lastOperationId: 'oldInvite01',
      });
      await batch.commit();
    });
    const grant = async (owner: AccountClient, other: string, permissions: readonly LinkedPermission[]) => {
      const ownerId = owner.auth.currentUser!.uid;
      const snapshot = await getDocFromServer(relationshipRef(owner, ownerId, other));
      const data = snapshot.data()!;
      const field = ownerId < other ? 'permissionsFromFirst' : 'permissionsFromSecond';
      await setLinkedPermissions(owner, ownerId, { id: other, name: other, inviteId: data.inviteId,
        permissions: [], grantedPermissions: data[field] ?? [] }, permissions);
    };
    const managed = (actor: string, owner: string) => ({ ...scope(actor, owner), canManageLinkedOwner: true });
    const bankCreation = { name: 'Conta criada pela pessoa vinculada', institutionKey: 'outro-banco', institutionName: 'Banco Teste',
      accountType: 'checking' as const, colorHex: null, initialBalanceCents: 0, openingDate: '2026-01-06', reason: 'Abertura' };
    const newBankId = 'managedBank000000001';
    const writeBank = (client: AccountClient, owner: string) => createBank(client, managed(client.auth.currentUser!.uid, owner), newBankId, bankCreation);
    const readBankOf = (viewer: AccountClient, owner: string) =>
      readBank(viewer, scope(viewer.auth.currentUser!.uid, owner), { id: bankId, source: 'new' });
    let overview: RelationshipOverview | null = null, watchError: unknown;
    const stop = watchRelationships(a, uid.a, value => { overview = value; }, error => { watchError = error; });
    t.after(stop);
    const waitFor = async (expectation: (result: RelationshipOverview) => boolean) => {
      for (let i = 0; i < 100; i++) {
        if (watchError) throw watchError;
        if (overview && expectation(overview)) return;
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      assert.fail('O estado confirmado do vínculo não chegou.');
    };
    await waitFor(value => !value.linked.length);
    await assertFails(readBankOf(a, uid.d));
    await assertFails(readBankOf(d, uid.e));
    const e = client(uid.e);
    const legacyReview = await reviewRelationship(e, uid.e, uid.d, 'accept');
    await commitRelationship(e, uid.e, legacyReview);
    assert.equal((await readBankOf(d, uid.e)).balanceInCents, 7000);
    await assertFails(writeBank(d, uid.e));
    await grant(e, uid.d, ['banks']);
    if (rules === 'canary') await assertFails(writeBank(d, uid.e));
    else await assertSucceeds(writeBank(d, uid.e));
    const sourceHash = 'a'.repeat(64);
    const approval = { sourceHash, parties: [
      { uid: uid.a, evidence: 'Confirmação independente de A', acceptedAt: old.toDate().toISOString() },
      { uid: uid.d, evidence: 'Confirmação independente de D', acceptedAt: now.toDate().toISOString() },
    ] } satisfies Parameters<typeof prepareRecoveredRelationship>[0];
    assert.throws(() => prepareRecoveredRelationship(approval, 'b'.repeat(64)));
    const recovery = prepareRecoveredRelationship(approval, sourceHash);
    await assertFails(setDoc(doc(a.db, recovery.path), recovery.record));
    await env.withSecurityRulesDisabled(async context => setDoc(doc(context.firestore(), recovery.path), recovery.record));
    await waitFor(value => value.linked.length === 1 && value.linked[0].id === uid.d);
    assert.equal((await readBankOf(a, uid.d)).balanceInCents, 7000);
    await assertFails(readBankOf(a, uid.e));
    await assertFails(writeBank(a, uid.e));
    await assertFails(createBankTransfer(a, scope(uid.a, uid.a), 'deniedTransfer000001',
      { accountId: bankId, destinationAccountId: bankId, amountCents: 100, date: '2026-01-08', explanation: '' },
      managed(uid.a, uid.e)));
    await assertFails(writeBank(d, uid.a));
    await grant(a, uid.d, ['banks']);
    if (rules === 'canary') await assertFails(writeBank(d, uid.a));
    else await assertSucceeds(writeBank(d, uid.a));
    await assertFails(readBankOf(a, uid.b));
    await assertFails(readInvestmentHoldings(a, scope(uid.a, uid.b), () => true));
    await assertFails(getDocFromServer(doc(a.db, 'users', uid.b)));
    await assertFails(getDocsFromServer(query(collection(a.db, 'financialUserLinks'), limit(100))));
    await assertFails(getDocsFromServer(query(collection(a.db, 'relationshipLookup'), limit(20))));
    await assert.rejects(reviewRelationship(a, uid.a, 'unknown-relationship', 'invite'), /relationships\/not-found/);
    await assert.rejects(reviewRelationship(a, uid.a, uid.a, 'invite'), /relationships\/invalid-target/);
    const discovery = doc(b.db, 'relationshipLookup', uid.b);
    await assertFails(setDoc(doc(a.db, discovery.path), { name: 'B' }));
    await assertFails(setDoc(discovery, { name: 'B', email: 'private@example.invalid' }));
    await assertFails(setRelationshipDisplayName(b, uid.b, 'Nome de outra pessoa'));
    await setRelationshipDisplayName(b, uid.b, 'B');
    assert.equal((await reviewRelationship(a, uid.a, uid.b, 'invite')).person.name, 'B');
    await assertFails(getDocFromServer(doc(env.unauthenticatedContext().firestore(), discovery.path)));
    await setRelationshipDisplayName(b, uid.b, null);
    assert.equal((await reviewRelationship(a, uid.a, uid.b, 'invite')).person.name, uid.b);
    const inviteA = await reviewRelationship(a, uid.a, uid.b, 'invite');
    const inviteB = await reviewRelationship(b, uid.b, uid.a, 'invite');
    const raced = await Promise.allSettled([commitRelationship(a, uid.a, inviteA), commitRelationship(b, uid.b, inviteB)]);
    assert.equal(raced.filter(item => item.status === 'fulfilled').length, 1);
    const sender = raced[0].status === 'fulfilled' ? a : b, receiver = sender === a ? b : a;
    const senderId = sender.auth.currentUser!.uid, receiverId = receiver.auth.currentUser!.uid;
    const ref = relationshipRef(sender, senderId, receiverId);
    await assertFails(updateDoc(ref, { status: 'linked', acceptedAt: serverTimestamp() }));
    await assertFails(updateDoc(ref, { [senderId < receiverId ? 'permissionsFromFirst' : 'permissionsFromSecond']: ['banks'] }));
    await assertFails(getDocFromServer(relationshipRef(c, uid.a, uid.b)));
    await assertFails(readBankOf(a, uid.b));
    await assert.rejects(reviewRelationship(sender, senderId, receiverId, 'accept'), /relationships\/changed/);
    const review = await reviewRelationship(receiver, receiverId, senderId, 'accept');
    await assertFails(writeBank(a, uid.b));
    await commitRelationship(receiver, receiverId, review);
    await waitFor(value => value.linked.some(person => person.id === uid.b));
    await assertFails(updateDoc(ref, { recipientName: 'x'.repeat(101) }));
    await assertFails(deleteDoc(ref));
    assert.equal((await readBankOf(a, uid.b)).balanceInCents, 4000);
    assert.equal((await readBankOf(b, uid.a)).balanceInCents, 7000);
    await assertFails(getDocFromServer(doc(a.db, 'users', uid.b)));
    await assertFails(getDocFromServer(doc(a.db, 'banks', bankId + uid.b)));
    await assertFails(getDocsFromServer(query(collection(a.db, root(uid.b) + '/bankAccounts'), limit(21))));
    await assertFails(updateDoc(path(a, uid.b, 'bankAccounts', bankId), { name: 'Outro' }));
    await assertFails(setDoc(path(a, uid.b, 'movements', 'unauthorized-record'), { amountCents: 1 }));
    await assertFails(updateDoc(path(a, uid.b, 'categories', tagId), { name: 'Outro' }));
    await assertFails(updateDoc(path(a, uid.b, 'mandatoryTemplates', templateId), { valueInCents: 1 }));
    await assertFails(updateDoc(doc(a.db, 'users', uid.a), { relatedIdUsers: [uid.b, uid.c] }));

    const clock = Date.now;
    t.mock.method(Date, 'now', () => clock() + 120_000);
    try { await commit(b, uid.c, 'invite'); }
    finally { t.mock.restoreAll(); }

    await commit(c, uid.b, 'decline');
    await commit(b, uid.c, 'invite');
    await commit(b, uid.c, 'cancel');
    await commit(b, uid.c, 'invite');
    await commit(c, uid.b, 'accept');
    await assertFails(readBankOf(a, uid.c));
    await assertFails(writeBank(a, uid.c));
    await commit(a, uid.c, 'invite');
    await commit(c, uid.a, 'accept');
    await waitFor(value => value.linked.length === 3);
    const owners = [{ id: uid.b, name: 'B' }, { id: uid.c, name: 'C' }];
    const combined = { ...scope(uid.a, 'combined'), owners };
    const banks = await Promise.all(owners.map(owner => readBankPage(a, scope(uid.a, owner.id), 'new', 'active')));
    assert.deepEqual(banks.map(page => page.banks.find(item => item.id === bankId)?.balanceInCents), [4000, 7000]);
    const category = await readCategorySlice(a, combined, null, 'all');
    assert.equal(category.items[0].name, 'Categoria · B');
    assert.equal((await readCategorySlice(a, combined, category.cursor, 'all')).items[0].name, 'Categoria · C');
    const templates = await readMandatoryPage(a, combined, 'gain');
    assert.equal(templates.items[0].name, 'Salário · B');
    assert.equal((await readMandatoryPage(a, combined, 'gain', templates.next)).items[0].name, 'Salário · C');
    const records = [], from = new Date('2026-01-01Z'), to = new Date('2026-02-01Z');
    let cursor: TimelineCursor | null = null;
    do {
      const page = await readMovementTimeline(a, combined, null, from, to, cursor, owners.flatMap(owner => [owner.id + ':' + bankId, owner.id + ':' + secondBankId]));
      records.push(...page.items);
      cursor = page.cursor;
    } while (cursor);
    assert.equal(new Set(records.map(item => item.id)).size, 6);
    const summary = summarizeHomeHistory(records, new Date(2026, 0, 31));
    assert.equal(summary.monthly.gains, 750);
    assert.equal(summary.monthly.expenses, 0);
    assert.equal(summary.activity.totalActions, 4);
    const analysis = summarizeCategoryAnalysis(records, banks.flatMap(page => page.banks),
      { startDate: new Date(2025, 10, 1), endDate: new Date(2025, 11, 31) }, new Date('2026-01-31T15:00:00Z'));
    assert.equal(analysis.tags.length, 2);
    assert.equal(analysis.tags.reduce((sum, tag) => sum + tag.currentGainInCents, 0), 750);
    const investments = await readInvestmentHoldings(a, combined, () => true);
    assert.deepEqual(investments.map(item => item.name), ['Investimento · B', 'Investimento · C']);
    assert.equal(investmentPortfolio(investments).totalCurrentBaseInCents, 1600);
    await assertFails(updateDoc(path(a, uid.b, 'investments', investmentId), { currentValueInCents: 1 }));
    await assertFails(updateDoc(path(b, uid.b, 'investments', investmentId), { currentValueInCents: 1 }));
    const delegated = managed(uid.a, uid.b);
    const gained = { name: 'Receita compartilhada', type: 'gain' as const, amountCents: 200, date: '2026-01-08',
      accountId: bankId, categoryId: tagId, categorySource: 'new' as const, explanation: '', paymentFormats: [] };
    const postedId = 'managedLedger0000001';
    await assertFails(createMovement(a, delegated, postedId, gained));
    const delegatedPair = relationshipRef(a, uid.a, uid.b);
    await assertFails(updateDoc(delegatedPair, { permissionsFromFirst: ['gain-create'] }));
    await assertFails(updateDoc(delegatedPair, { permissionsFromSecond: ['invalid-permission'] }));
    await grant(b, uid.a, LINKED_PERMISSIONS.filter(permission => !permission.startsWith('gain-template') && !permission.startsWith('gain-cycle')));
    await grant(a, uid.b, ['gain-create', 'gain-manage', 'transfers']);
    await waitFor(value => value.linked.some(person => person.id === uid.b && person.permissions.includes('gain-create')));
    if (rules === 'canary') await assertFails(createMovement(a, delegated, postedId, gained));
    else {
      await writeBank(a, uid.b);
      const bank = await readBank(a, delegated, { id: newBankId, source: 'new' });
      assert.equal(bank.scope.id, uid.b);
      await updateBank(a, delegated, bank, bank.revision, { ...bankCreation, name: 'Conta compartilhada editada' });
      const editedBank = await readBank(a, delegated, { id: newBankId, source: 'new' });
      await archiveBank(a, delegated, editedBank, editedBank.revision);
      const archived = await getDocFromServer(path(b, uid.b, 'bankAccounts', newBankId));
      assert.equal(archived.data()?.createdBy, uid.a);
      assert.equal(archived.data()?.scopeId, uid.b);
      assert.equal(archived.data()?.status, 'archived');
      const newTagId = 'managedTag0000000001';
      await createCategory(a, delegated, newTagId, { name: 'Categoria compartilhada', usageType: 'both',
        isMandatoryExpense: true, isMandatoryGain: true, showInBothLists: true, iconFamily: null, iconName: null, iconStyle: null });
      const reciprocal = managed(uid.b, uid.a);
      const reciprocalGain = await createMovement(b, reciprocal, 'reciprocalLedger0001', gained);
      assert.equal((await readBankOf(a, uid.a)).balanceInCents, 7200);
      await updateMovement(b, reciprocal, reciprocalGain, null);
      const posted = await createMovement(a, delegated, postedId, gained);
      const expenseId = 'managedExpense000001';
      const spent = await createMovement(a, delegated, expenseId, { ...gained, name: 'Despesa compartilhada', type: 'expense', amountCents: 450 });
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 3750);
      assert.equal((await readBankOf(a, uid.a)).balanceInCents, 7000);
      assert.equal((await getDocFromServer(path(b, uid.b, 'movements', expenseId))).data()?.createdBy, uid.a);
      assert.equal((await readMovement(a, combined, uid.b + ':' + expenseId)).accountId, uid.b + ':' + bankId);
      const edited = await updateMovement(a, delegated, spent, { ...spent, amountCents: 550 });
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 3650);
      await updateMovement(a, delegated, edited, null);
      await updateMovement(a, delegated, posted, null);
      const sharedWorkspace = { ...combined, owners: [{ id: uid.a, name: 'Você' }, ...owners] };
      const sharedFromB = { ...scope(uid.b, 'combined'), owners: [{ id: uid.b, name: 'Você' }, { id: uid.a, name: 'A' }] };
      const beforeTransfer = LINKED_PERMISSIONS.filter(permission => !permission.startsWith('gain-template') && !permission.startsWith('gain-cycle'));
      const withoutBalanceAdjustment = beforeTransfer.filter(permission => permission !== 'balance-adjustment');
      const delegatedBalance = { ...delegated, linkedPermissions: ['balance-adjustment'] as const };
      const adjustmentId = 'managedAdjust0000001';
      await grant(b, uid.a, withoutBalanceAdjustment);
      const deniedPreview = await readBankBalanceAtDate(a, delegatedBalance, bankId, '2026-01-09');
      await assertFails(createBankBalanceAdjustment(a, delegatedBalance, adjustmentId, {
        accountId: bankId, date: '2026-01-09', targetBalanceCents: deniedPreview.balanceCents + 100,
        previousBalanceCents: deniedPreview.balanceCents, expectedBalanceRevision: deniedPreview.balanceRevision, explanation: '',
      }));
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
      await grant(b, uid.a, beforeTransfer);
      const permittedPreview = await readBankBalanceAtDate(a, delegatedBalance, bankId, '2026-01-09');
      await createBankBalanceAdjustment(a, delegatedBalance, adjustmentId, {
        accountId: bankId, date: '2026-01-09', targetBalanceCents: permittedPreview.balanceCents + 100,
        previousBalanceCents: permittedPreview.balanceCents, expectedBalanceRevision: permittedPreview.balanceRevision, explanation: '',
      });
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4100);
      const adjustmentTimeline = await readMovementTimeline(a, sharedWorkspace, uid.b + ':' + bankId, from, to);
      const recordedAdjustment = adjustmentTimeline.items.find(item => item.id === uid.b + ':' + adjustmentId);
      assert.equal(recordedAdjustment?.isBalanceAdjustment, true);
      assert.equal(recordedAdjustment?.adjustmentPreviousBalanceInCents, 4000);
      assert.equal(recordedAdjustment?.adjustmentTargetBalanceInCents, 4100);
      assert.equal(recordedAdjustment?.createdBy, uid.a);
      await cancelBankOperation(a, delegatedBalance, adjustmentId);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
      const secondAdjustmentId = 'managedAdjust0000002';
      const secondPreview = await readBankBalanceAtDate(a, delegatedBalance, bankId, '2026-01-09');
      await createBankBalanceAdjustment(a, delegatedBalance, secondAdjustmentId, {
        accountId: bankId, date: '2026-01-09', targetBalanceCents: secondPreview.balanceCents + 100,
        previousBalanceCents: secondPreview.balanceCents, expectedBalanceRevision: secondPreview.balanceRevision, explanation: '',
      });
      await grant(b, uid.a, withoutBalanceAdjustment);
      await assertFails(cancelBankOperation(a, delegatedBalance, secondAdjustmentId));
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4100);
      await setSelfAccountPermissions(b, uid.b, [], ['balance-adjustment']);
      await cancelBankOperation(b, { ...scope(uid.b, uid.b), linkedPermissions: ['balance-adjustment'] }, secondAdjustmentId);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
      const revokedPreview = await readBankBalanceAtDate(a, delegatedBalance, bankId, '2026-01-09');
      await assertFails(createBankBalanceAdjustment(a, delegatedBalance, 'managedAdjust0000003', {
        accountId: bankId, date: '2026-01-09', targetBalanceCents: revokedPreview.balanceCents + 100,
        previousBalanceCents: revokedPreview.balanceCents, expectedBalanceRevision: revokedPreview.balanceRevision, explanation: '',
      }));
      await grant(b, uid.a, beforeTransfer);
      const crossId = 'linkedTransfer000001';
      const transferInput = { ...gained, destinationAccountId: bankId };
      await grant(b, uid.a, beforeTransfer.filter(permission => permission !== 'transfers'));
      await assertFails(createBankTransfer(a, scope(uid.a, uid.a), crossId, transferInput, delegated));
      assert.equal((await readBankOf(a, uid.a)).balanceInCents, 7000);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
      assert.equal((await getDocFromServer(path(a, uid.a, 'movements', crossId))).exists(), false);
      assert.equal((await getDocFromServer(path(b, uid.b, 'movements', crossId + '-credit'))).exists(), false);
      await grant(b, uid.a, beforeTransfer);
      await createBankTransfer(a, scope(uid.a, uid.a), crossId, transferInput, delegated);
      assert.equal((await readBankOf(a, uid.a)).balanceInCents, 6800);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4200);
      const outgoing = await readMovementTimeline(a, sharedWorkspace, uid.a + ':' + bankId, from, to);
      const incoming = await readMovementTimeline(a, sharedWorkspace, uid.b + ':' + bankId, from, to);
      const [outLeg] = outgoing.items.filter(item => item.id === uid.a + ':' + crossId);
      const [inLeg] = incoming.items.filter(item => item.id === uid.b + ':' + crossId + '-credit');
      assert.equal(outLeg?.bankTransferPairId, inLeg?.bankTransferPairId);
      assert.equal(summarizeHomeHistory([outLeg, inLeg], new Date(2026, 0, 31)).activity.totalActions, 1);
      assert.equal(await readTransferCounterpartyName(a, sharedWorkspace, outLeg.bankTransferPairId!, 'outgoing', outLeg.id), 'Banco');
      await cancelBankOperation(b, sharedFromB, uid.b + ':' + crossId + '-credit');
      assert.equal((await readBankOf(a, uid.a)).balanceInCents, 7000);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
      const newTransferId = 'managedTransfer00001';
      const withdrawalId = 'managedCash000000001';
      await createBankTransfer(a, delegated, newTransferId, { ...gained, destinationAccountId: secondBankId });
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 3800);
      const balance = await readBank(b, scope(uid.b, uid.b), { id: secondBankId, source: 'new' });
      assert.equal(balance.balanceInCents, 200);
      await cancelBankOperation(a, delegated, newTransferId);
      await createCashWithdrawal(a, delegated, withdrawalId, gained);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 3800);
      await cancelBankOperation(a, delegated, withdrawalId);
      const newTemplateId = 'managedTemplate00001';
      const gainTemplate = { type: 'gain' as const, name: 'Compromisso compartilhado',
        categoryId: newTagId, categorySource: 'new' as const, description: '', dueDay: 8, valueInCents: 200, usesBusinessDays: false,
        installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null };
      const flags = beforeTransfer;
      const confirmation = { ...gained, name: gainTemplate.name, categoryId: newTagId };
      await assertFails(saveMandatoryTemplate(a, delegated, newTemplateId, gainTemplate, null));
      await grant(b, uid.a, [...flags, 'gain-template-create']);
      await saveMandatoryTemplate(a, delegated, newTemplateId, gainTemplate, null);
      await assertFails(confirmMandatoryCycle(a, delegated, newTemplateId, confirmation));
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
      await grant(b, uid.a, [...flags, 'gain-cycle-confirm']);
      await confirmMandatoryCycle(a, delegated, newTemplateId, confirmation);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4200);
      const template = await readMandatoryTemplate(a, delegated, newTemplateId);
      await assertFails(cancelMandatoryCycle(a, delegated, template.id, '2026-01', template.revision));
      await assertFails(archiveMandatoryTemplate(a, delegated, template));
      await grant(b, uid.a, [...flags, 'gain-cycle-reverse', 'gain-template-manage']);
      await cancelMandatoryCycle(a, delegated, template.id, '2026-01', template.revision);
      await assertFails(confirmMandatoryCycle(a, delegated, newTemplateId, confirmation));
      await archiveMandatoryTemplate(a, delegated, await readMandatoryTemplate(a, delegated, newTemplateId));
      const expenseTemplate = { ...gainTemplate, type: 'expense' as const, name: 'Conta do titular' };
      const expenseConfirmation = { ...confirmation, type: 'expense' as const, name: expenseTemplate.name };
      const originalOwner = scope(uid.b, uid.b);
      const expenseTemplateId = 'ownerExpenseTem00001';
      const linkedExpenseId = 'linkedExpenseTe00001';
      await saveMandatoryTemplate(b, originalOwner, expenseTemplateId, expenseTemplate, null);
      await grant(b, uid.a, []);
      await assertFails(saveMandatoryTemplate(a, delegated, linkedExpenseId, expenseTemplate, null));
      await assertFails(confirmMandatoryCycle(a, delegated, expenseTemplateId, expenseConfirmation));
      await grant(b, uid.a, ['expense-template-create']);
      await saveMandatoryTemplate(a, delegated, linkedExpenseId, expenseTemplate, null);
      await assertFails(confirmMandatoryCycle(a, delegated, expenseTemplateId, expenseConfirmation));
      await grant(b, uid.a, ['expense-cycle-confirm', 'categories']);
      await confirmMandatoryCycle(a, delegated, expenseTemplateId, expenseConfirmation);
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 3800);
      const ownerTemplate = await readMandatoryTemplate(b, originalOwner, expenseTemplateId);
      await cancelMandatoryCycle(b, originalOwner, expenseTemplateId, '2026-01', ownerTemplate.revision);
      await archiveCategory(a, delegated, await readCategory(a, delegated, { id: newTagId, source: 'new' }));
      assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
    }
    const filtered = await readMovementTimeline(a, combined, `${uid.b}:${bankId}`, from, to);
    assert.deepEqual(filtered.items.map(item => item.ownerName), ['B', 'B']);
    await commit(a, uid.b, 'unlink');
    await assertFails(readBankOf(a, uid.b));
    await assertFails(readBankOf(b, uid.a));
    await assertFails(createMovement(a, delegated, 'managedAfterUnlink01', gained));
    await assertFails(updateDoc(path(a, uid.b, 'bankAccounts', bankId), {
      name: 'Conta alterada após revogação', revision: 1, updatedBy: uid.a, updatedAt: serverTimestamp(),
    }));
    await assertFails(readInvestmentHoldings(a, scope(uid.a, uid.b), () => true));
    await waitFor(value => value.linked.length === 2);
    await assertSucceeds(readBankOf(a, uid.c));
    await commit(d, uid.a, 'unlink');
    await assertFails(readBankOf(a, uid.d));
    await waitFor(value => value.linked.length === 1);
    assert.equal((await readBankOf(b, uid.b)).balanceInCents, 4000);
    assert.equal((await readBankOf(c, uid.c)).balanceInCents, 7000);
    const pairRows = await getDocsFromServer(query(collection(a.db, 'financialUserLinks'), where('participants', 'array-contains', uid.a), limit(100)));
    assert.equal(pairRows.docs.filter(row => row.data().status === 'linked').length, 1);
  });
}
