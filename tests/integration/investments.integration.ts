import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, Timestamp, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { createBank, readBank } from '../../firebase/banks';
import { LOCAL_PROJECT_ID } from '../../firebase/config';
import { readInvestmentEvents, readInvestmentHoldings } from '../../firebase/investments';
import { newInvestmentOperationId, readMovementTimeline, recordInvestment } from '../../firebase/movements';
import { isIncomeOrExpenseTotal } from '../../domain/movements';
import type { AccountClient } from '../../firebase/profiles';

for (const rules of process.env.LUMUS_RULES_PATH ? [process.env.LUMUS_RULES_PATH] : ['firestore.rules', 'security/financial-canonical.rules']) {
  test(`${rules}: investments post once with cash, keep history and leave income/expense totals alone`, async () => {
    const env = await initializeTestEnvironment({ projectId: LOCAL_PROJECT_ID, firestore: {
      host: '127.0.0.1', port: 8089, rules: readFileSync(rules, 'utf8'),
    } });
    try {
      const uid = 'investment-owner-' + Date.now();
      const scope = { uid, id: uid, kind: 'personal' as const };
      const db = env.authenticatedContext(uid).firestore();
      const client = { db, auth: { currentUser: { uid } } } as unknown as AccountClient;
      const bankId = newInvestmentOperationId(client, scope);
      const investment = newInvestmentOperationId(client, scope);
      const balance = async () => (await readBank(client, scope, { source: 'new', id: bankId })).balanceInCents;
      await createBank(client, scope, bankId, { name: 'Conta', institutionKey: 'outro-banco',
        institutionName: 'Banco', accountType: 'checking', colorHex: null, initialBalanceCents: 20_000,
        openingDate: '2025-01-01', reason: '' });
      const opening = { kind: 'initial-deposit', bankId, amount: 10_000, date: '2025-01-02',
        details: { name: 'Posição', assetType: 'etf', redemptionTerm: 'anytime', cdiPercentageInBasisPoints: 0, description: '' },
      } as const;
      const next = () => newInvestmentOperationId(client, scope);
      // An unaffordable opening or a write to someone else's context must not
      // leave behind a position, event, or bank debit.
      const rejected = next();
      await assert.rejects(recordInvestment(client, scope, rejected, rejected, { ...opening, amount: 20_001 }, null), /insufficient-balance/);
      assert.equal(await balance(), 20_000);
      for (const collection of ['investments', 'investmentEvents', 'movements'])
        assert.equal((await getDoc(doc(db, 'financialContexts', 'personal:' + uid, collection, rejected))).exists(), false);
      const linkedDb = env.authenticatedContext('unrelated').firestore();
      const linked = { db: linkedDb, auth: { currentUser: { uid: 'unrelated' } } } as unknown as AccountClient;
      const linkedScope = { ...scope, uid: 'unrelated', canManageLinkedOwner: true };
      await assert.rejects(recordInvestment(linked, linkedScope, rejected, rejected, opening, null), /read-only/);
      assert.equal(await balance(), 20_000);

      await recordInvestment(client, scope, investment, investment, opening, null);
      await recordInvestment(client, scope, investment, investment, opening, null);
      assert.equal(await balance(), 10_000);
      const deposit = { kind: 'deposit', amount: 2_000, date: '2025-01-03' } as const;
      const race = await Promise.allSettled([recordInvestment(client, scope, next(), investment, deposit, 0),
        recordInvestment(client, scope, next(), investment, deposit, 0)]);
      assert.equal(race.filter(result => result.status === 'fulfilled').length, 1);
      assert.equal(await balance(), 8_000);
      await recordInvestment(client, scope, next(), investment, { kind: 'valuation', amount: 13_250, date: '2025-01-04' }, 1);
      await assert.rejects(recordInvestment(client, scope, next(), investment, { kind: 'redemption', amount: 14_000, fees: 50, date: '2025-01-05' }, 2), /insufficient-value/);
      await recordInvestment(client, scope, next(), investment, { kind: 'redemption', amount: 13_000, fees: 250, date: '2025-01-05' }, 2);
      await recordInvestment(client, scope, next(), investment, { kind: 'distribution', amount: 200, fees: 0, date: '2025-01-06' }, 3);
      await recordInvestment(client, scope, next(), investment, { kind: 'archive' }, 4);
      assert.equal(await balance(), 21_200);
      const [position] = await readInvestmentHoldings(client, scope, () => true);
      assert.equal(position.estimatedGainInCents, 1_200);
      assert.equal(position.currentBaseValueInCents, 0);
      assert.equal(position.archived, true);
      const events = await readInvestmentEvents(client, scope, () => true);
      assert.equal(events.length, 6);
      const recent = await readInvestmentEvents(client, scope, () => true, { from: '2025-01-05' });
      assert.deepEqual(recent.map(event => event.kind).sort(), ['archive', 'distribution', 'redemption']);
      assert.equal((await readInvestmentEvents(client, scope, () => true, { investmentId: investment })).length, 6);
      if (rules === 'firestore.rules') {
        const { items } = await readMovementTimeline(client, scope, bankId, new Date(2025, 0, 1), new Date(2025, 0, 31));
        assert.equal(items.length, 4);
        assert.equal(items.filter(item => item.isInvestmentDistribution).length, 1);
        assert.ok(items.every(item => !isIncomeOrExpenseTotal(item)));
      } else {
        const ledger = await getDoc(doc(db, 'financialContexts', 'personal:' + uid, 'movements', investment));
        assert.equal(ledger.data()?.operation, 'investment-deposit');
      }
      const target = doc(db, 'financialContexts', 'personal:' + uid, 'investments', investment);
      await assertFails(updateDoc(target, { currentValueInCents: 900 }));
      await recordInvestment(client, scope, next(), investment, { kind: 'restore' }, 5);
      assert.equal((await readInvestmentHoldings(client, scope, () => true))[0].archived, false);
      await assertFails(getDoc(doc(env.authenticatedContext('unrelated').firestore(), target.path)));

      const existingId = next();
      await recordInvestment(client, scope, existingId, existingId, {
        ...opening, kind: 'opening', currentValue: 11_500,
      }, null);
      assert.equal(await balance(), 21_200);
      assert.equal((await readInvestmentHoldings(client, scope, () => true)).find(item => item.id === existingId)?.estimatedGainInCents, 1_500);

      if (rules === 'security/financial-canonical.rules') {
        const migrated = next();
        const refDate = Timestamp.fromDate(new Date('2025-01-02T12:00:00Z'));
        await env.withSecurityRulesDisabled(async context => {
          const admin = context.firestore();
          const root = 'personal:' + uid;
          const seedBank = (await getDoc(doc(admin, 'financialContexts', root, 'bankAccounts', bankId))).data()!;
          const { balanceCents, balanceRevision, lastMovementId, ...metadata } = seedBank;
          await setDoc(doc(admin, 'financialContexts', root, 'bankAccounts', migrated), {
            ...metadata, historicalSourcePath: 'banks/' + migrated, initialBalanceCents: 20_000, openingDate: refDate,
          });
          await setDoc(doc(admin, 'financialContexts', root, 'accountOpenings', migrated), {
            schemaVersion: 1, accountId: migrated, scopeKind: 'personal', scopeId: uid,
            type: 'reference', amountCents: 20_000, date: refDate, reason: '', confirmed: true,
            pendingReviewed: true, createdBy: uid, createdAt: refDate,
          });
        });
        const migratedBalance = async () => (await readBank(client, scope, { source: 'new', id: migrated })).balanceInCents;
        const sameDay = next();
        await assert.rejects(recordInvestment(client, scope, sameDay, sameDay, { ...opening, bankId: migrated }, null), /reference-confirmation-required/);
        await recordInvestment(client, scope, sameDay, sameDay, { ...opening, bankId: migrated }, null, 'included');
        assert.equal(await migratedBalance(), 20_000);
        const historicalUndo = await recordInvestment(client, scope, next(), sameDay, { kind: 'reverse', eventId: sameDay }, 0);
        assert.deepEqual(historicalUndo, { beforeCents: 20_000, afterCents: 20_000, effectCents: 0 });
        const later = next();
        await recordInvestment(client, scope, later, later, { ...opening, bankId: migrated, date: '2025-01-03' }, null);
        assert.equal(await migratedBalance(), 10_000);
      }

      // Regressão: aporte com centavos não pode deduzir taxas, arredondar ou
      // reaplicar o débito. O recibo usa o saldo real da transação, não o cache.
      const receiptBank = next(), receiptPosition = next(), receiptEvent = next();
      await createBank(client, scope, receiptBank, { name: 'Conta de conferência', institutionKey: 'outro-banco',
        institutionName: 'Banco', accountType: 'checking', colorHex: null, initialBalanceCents: 300_000,
        openingDate: '2025-01-01', reason: '' });
      await recordInvestment(client, scope, receiptPosition, receiptPosition,
        { ...opening, bankId: receiptBank, kind: 'opening', currentValue: 12_345 }, null);
      const preciseDeposit = { kind: 'deposit', amount: 41_501, date: '2025-01-03' } as const;
      const receipt = await recordInvestment(client, scope, receiptEvent, receiptPosition, preciseDeposit, 0);
      assert.deepEqual(receipt, { beforeCents: 300_000, afterCents: 258_499, effectCents: -41_501 });
      assert.equal(await recordInvestment(client, scope, receiptEvent, receiptPosition, preciseDeposit, 0), null);
      const receiptRoot = 'personal:' + uid;
      const receiptBankData = (await getDoc(doc(db, 'financialContexts', receiptRoot, 'bankAccounts', receiptBank))).data()!;
      assert.equal(receiptBankData.balanceCents, 258_499);
      const eventData = (await getDoc(doc(db, 'financialContexts', receiptRoot, 'investmentEvents', receiptEvent))).data()!;
      const ledgerData = (await getDoc(doc(db, 'financialContexts', receiptRoot, 'movements', receiptEvent))).data()!;
      assert.equal(eventData.fees, 0);
      assert.equal(ledgerData.amountCents, 41_501);
      assert.equal(eventData.value - eventData.previousValue, 41_501);
      assert.equal(eventData.contributions - eventData.previousContributions, 41_501);

      // Cancel only the latest operation, with the exact original bank delta.
      const reverse = next();
      const reverseCommand = { kind: 'reverse', eventId: receiptEvent } as const;
      const receiptBalance = async () => (await readBank(client, scope, { source: 'new', id: receiptBank })).balanceInCents;
      const receiptHolding = async () => (await readInvestmentHoldings(client, scope, () => true)).find(item => item.id === receiptPosition)!;
      const originalMovement = doc(db, 'financialContexts', receiptRoot, 'movements', receiptEvent);
      // Even a matching bank credit + ledger cancellation cannot bypass the linked reversal event.
      const forged = writeBatch(db);
      forged.update(originalMovement, { status: 'cancelled', revision: 1, updatedBy: uid, updatedAt: serverTimestamp() });
      forged.update(doc(db, 'financialContexts', receiptRoot, 'bankAccounts', receiptBank), {
        balanceCents: 300_000, balanceRevision: receiptBankData.balanceRevision + 1, lastMovementId: receiptEvent,
      });
      await assertFails(forged.commit());
      assert.equal(await receiptBalance(), 258_499);
      await assert.rejects(recordInvestment(client, scope, next(), receiptPosition, { kind: 'reverse', eventId: receiptPosition }, 1), /reversal-unavailable/);
      const reversalRace = await Promise.allSettled([
        recordInvestment(client, scope, reverse, receiptPosition, reverseCommand, 1),
        recordInvestment(client, scope, next(), receiptPosition, reverseCommand, 1),
      ]);
      assert.equal(reversalRace.filter(result => result.status === 'fulfilled').length, 1);
      assert.equal(await receiptBalance(), 300_000);
      assert.equal((await receiptHolding()).position.currentValueInCents, 12_345);
      assert.equal((await receiptHolding()).position.contributionsCents, 10_000);
      assert.equal((await getDoc(originalMovement)).data()?.status, 'cancelled');
      const reversals = await readInvestmentEvents(client, scope, () => true, { investmentId: receiptPosition });
      assert.equal(reversals.filter(event => event.reversalOf === receiptEvent).length, 1);
      const reversalEvent = reversals.find(event => event.reversalOf === receiptEvent)!;
      assert.equal(await recordInvestment(client, scope, reversalEvent.id!, receiptPosition, reverseCommand, 1), null);
      await assert.rejects(recordInvestment(client, scope, next(), receiptPosition, { kind: 'reverse', eventId: reversalEvent.id! }, 2), /reversal-unavailable/);
      assert.equal(await receiptBalance(), 300_000);
      // Resgates credit net, and reversal restores net plus paid fees to position.
      const withdrawal = next();
      await recordInvestment(client, scope, withdrawal, receiptPosition, { kind: 'redemption', amount: 1000, fees: 75, date: '2025-01-04' }, 2);
      assert.equal(await receiptBalance(), 301_000);
      await recordInvestment(client, scope, next(), receiptPosition, { kind: 'reverse', eventId: withdrawal }, 3);
      assert.equal(await receiptBalance(), 300_000);
      assert.equal((await receiptHolding()).position.currentValueInCents, 12_345);
      assert.equal((await receiptHolding()).position.redemptionsCents, 0);
      const distribution = next();
      await recordInvestment(client, scope, distribution, receiptPosition, { kind: 'distribution', amount: 500, fees: 0, date: '2025-01-05' }, 4);
      await recordInvestment(client, scope, next(), receiptPosition, { kind: 'reverse', eventId: distribution }, 5);
      assert.equal(await receiptBalance(), 300_000);
      assert.equal((await receiptHolding()).position.redemptionsCents, 0);
      const valuation = next();
      await recordInvestment(client, scope, valuation, receiptPosition, { kind: 'valuation', amount: 14_500, date: '2025-01-06' }, 6);
      await recordInvestment(client, scope, next(), receiptPosition, { kind: 'reverse', eventId: valuation }, 7);
      assert.equal((await receiptHolding()).position.currentValueInCents, 12_345);
      assert.equal(await receiptBalance(), 300_000);
      const initial = next();
      await recordInvestment(client, scope, initial, initial, { ...opening, bankId: receiptBank }, null);
      await recordInvestment(client, scope, next(), initial, { kind: 'reverse', eventId: initial }, 0);
      assert.equal(await receiptBalance(), 300_000);
      const initialHolding = (await readInvestmentHoldings(client, scope, () => true)).find(item => item.id === initial)!;
      assert.equal(initialHolding.position.initialValueInCents, 0);
      assert.equal(initialHolding.position.contributionsCents, 0);
      assert.equal(initialHolding.position.currentValueInCents, 0);

      // A redemption already spent in the bank cannot be reversed into a negative balance.
      const smallBank = next(), smallPosition = next(), smallWithdrawal = next(), otherPosition = next();
      await createBank(client, scope, smallBank, { name: 'Conta pequena', institutionKey: 'outro-banco',
        institutionName: 'Banco', accountType: 'checking', colorHex: null, initialBalanceCents: 100,
        openingDate: '2025-01-01', reason: '' });
      await recordInvestment(client, scope, smallPosition, smallPosition, { ...opening, bankId: smallBank, kind: 'opening', currentValue: 10000 }, null);
      await recordInvestment(client, scope, smallWithdrawal, smallPosition, { kind: 'redemption', amount: 1000, fees: 50, date: '2025-01-03' }, 0);
      await recordInvestment(client, scope, otherPosition, otherPosition, { ...opening, amount: 1100, bankId: smallBank, date: '2025-01-04' }, null);
      const blockedId = next();
      await assert.rejects(recordInvestment(client, scope, blockedId, smallPosition, { kind: 'reverse', eventId: smallWithdrawal }, 1), /insufficient-balance/);
      assert.equal((await readBank(client, scope, { source: 'new', id: smallBank })).balanceInCents, 0);
      assert.equal((await getDoc(doc(db, 'financialContexts', receiptRoot, 'movements', smallWithdrawal))).data()?.status, 'posted');
      assert.equal((await getDoc(doc(db, 'financialContexts', receiptRoot, 'investmentEvents', blockedId))).exists(), false);

      const legacy = next();
      await env.withSecurityRulesDisabled(async context => {
        const legacyRef = doc(context.firestore(), 'financialContexts', 'personal:' + uid, 'investments', legacy);
        await setDoc(legacyRef, { schemaVersion: 1, scopeKind: 'personal', scopeId: uid, name: 'Legado',
          historicalSourcePath: 'financeInvestments/' + legacy, bankId, initialValueInCents: 1000, currentValueInCents: 1500,
          status: 'active', valuationAt: Timestamp.fromDate(new Date('2025-01-04T01:00:00Z')) });
      });
      const loadLegacy = async () => (await readInvestmentHoldings(client, scope, () => true)).find(item => item.id === legacy);
      assert.equal((await loadLegacy())?.position.date, '2025-01-03');
      await recordInvestment(client, scope, next(), legacy, { kind: 'valuation', amount: 1600, date: '2025-01-03' }, -1);
      const updated = await loadLegacy();
      assert.equal(updated?.legacy, true);
      assert.equal(updated?.position.currentValueInCents, 1600);
    } finally {
      await env.cleanup();
      if (rules !== 'firestore.rules') {
        const local = await initializeTestEnvironment({ projectId: LOCAL_PROJECT_ID, firestore: {
          host: '127.0.0.1', port: 8089, rules: readFileSync('firestore.rules', 'utf8'),
        } });
        await local.cleanup();
      }
    }
  });
}
