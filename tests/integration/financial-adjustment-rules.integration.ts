import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
	connectFirestoreEmulator,
	doc,
	getDocFromServer,
	getFirestore,
	runTransaction,
	serverTimestamp,
	Timestamp,
	terminate,
	setLogLevel,
} from 'firebase/firestore';
import { initializeTestEnvironment, assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { register } from '../../application/account';
import { createBank, readBank } from '../../firebase/banks';
import { cancelBankOperation, createBankBalanceAdjustment, newMovementId } from '../../firebase/movements';
import { setSelfAccountPermissions } from '../../firebase/selfAccountPermissions';
import type { BankScope } from '../../domain/banks';
import { DEMO_PASSWORD, LOCAL_PROJECT } from '../../script/emulator-fixtures';

const date = Timestamp.fromDate(new Date('2025-02-01T12:00:00.000Z'));
const operationId = (name: string) => name.padEnd(20, '0').slice(0, 20);
let environment: RulesTestEnvironment;
let client: ReturnType<typeof createClient>;
let scope: BankScope;
let bankId: string;

function createClient() {
	const firebaseApp = initializeApp({ apiKey: 'demo-api-key', projectId: LOCAL_PROJECT }, 'financial-adjustment-rules');
	const auth = getAuth(firebaseApp);
	connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
	const db = getFirestore(firebaseApp);
	connectFirestoreEmulator(db, '127.0.0.1', 8089);
	return { auth, db };
}

async function bankRevision() {
	const snapshot = await getDocFromServer(doc(client.db, 'financialContexts', `personal:${scope.id}`, 'bankAccounts', bankId));
	assert(snapshot.exists());
	return snapshot.data().balanceRevision ?? 0;
}

async function forgeAdjustment(input: {
	previous: number;
	target: number;
	actualBalance: number;
	explanation: string;
}) {
	const id = newMovementId(client, scope);
	const bankRef = doc(client.db, 'financialContexts', `personal:${scope.id}`, 'bankAccounts', bankId);
	const movementRef = doc(client.db, 'financialContexts', `personal:${scope.id}`, 'movements', id);
	await runTransaction(client.db, async (transaction) => {
		const account = await transaction.get(bankRef);
		assert(account.exists());
		const amountCents = Math.abs(input.target - input.previous);
		transaction.update(bankRef, {
			balanceCents: input.actualBalance,
			balanceRevision: (account.data().balanceRevision ?? 0) + 1,
			lastMovementId: id,
		});
		transaction.set(movementRef, {
			schemaVersion: 1,
			scopeKind: 'personal',
			scopeId: scope.id,
			name: 'Ajuste de saldo',
			type: input.target > input.previous ? 'gain' : 'expense',
			amountCents,
			accountId: bankId,
			date,
			explanation: input.explanation,
			paymentFormats: [],
			status: 'posted',
			revision: 0,
			createdBy: scope.uid,
			updatedBy: scope.uid,
			createdAt: serverTimestamp(),
			updatedAt: serverTimestamp(),
			operation: 'balance-adjustment',
			adjustmentPreviousBalanceCents: input.previous,
			adjustmentTargetBalanceCents: input.target,
		});
	});
}

before(async () => {
	assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8089');
	assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9098');
	setLogLevel('silent');
	environment = await initializeTestEnvironment({
		projectId: LOCAL_PROJECT,
		firestore: {
			host: '127.0.0.1',
			port: 8089,
			rules: readFileSync('security/financial-canonical.rules', 'utf8'),
		},
	});
	client = createClient();
	await register(client, 'Titular de teste', 'balance-adjustment-owner@lumus.test', DEMO_PASSWORD);
	scope = { kind: 'personal', id: client.auth.currentUser!.uid, uid: client.auth.currentUser!.uid };
	bankId = operationId('adjustmentbank');
	await createBank(client, scope, bankId, {
		name: 'Conta de teste',
		institutionKey: 'nubank',
		institutionName: 'Nubank',
		accountType: 'checking',
		colorHex: null,
		initialBalanceCents: 150000,
		openingDate: '2025-01-01',
		reason: '',
	});
});

after(async () => {
	await terminate(client.db);
	await deleteApp(client.auth.app);
	await environment.cleanup();
});

test('canonical rules require explicit self permission for balance-consistent personal adjustments', async () => {
	const bank = await readBank(client, scope, { id: bankId, source: 'new' });
	const firstId = newMovementId(client, scope);
	await assert.rejects(createBankBalanceAdjustment(client, scope, firstId, {
		accountId: bankId,
		date: '2025-02-01',
		previousBalanceCents: bank.balanceInCents!,
		targetBalanceCents: 200000,
		expectedBalanceRevision: await bankRevision(),
		explanation: '',
	}), /relationships\/operation-denied/);
	await setSelfAccountPermissions(client, scope.uid, [], ['balance-adjustment']);
	scope = { ...scope, linkedPermissions: ['balance-adjustment'] };
	await createBankBalanceAdjustment(client, scope, firstId, {
		accountId: bankId,
		date: '2025-02-01',
		previousBalanceCents: bank.balanceInCents!,
		targetBalanceCents: 200000,
		expectedBalanceRevision: await bankRevision(),
		explanation: '',
	});
	assert.equal((await readBank(client, scope, { id: bankId, source: 'new' })).balanceInCents, 200000);

	await cancelBankOperation(client, scope, firstId);
	assert.equal((await readBank(client, scope, { id: bankId, source: 'new' })).balanceInCents, 150000);

	const negativeId = newMovementId(client, scope);
	await createBankBalanceAdjustment(client, scope, negativeId, {
		accountId: bankId,
		date: '2025-02-01',
		previousBalanceCents: 150000,
		targetBalanceCents: -5000,
		expectedBalanceRevision: await bankRevision(),
		explanation: 'Limite utilizado',
	});
	assert.equal((await readBank(client, scope, { id: bankId, source: 'new' })).balanceInCents, -5000);

	await assertFails(forgeAdjustment({ previous: 150000, target: 5000, actualBalance: 145000, explanation: '' }));
	await assertFails(forgeAdjustment({ previous: -5000, target: 5000, actualBalance: 10000, explanation: '' }));
	await assertFails(forgeAdjustment({ previous: -5000, target: -10000, actualBalance: -10000, explanation: '' }));

	const outsider = environment.authenticatedContext('balance-adjustment-outsider').firestore();
	const outsiderBank = outsider.doc(`financialContexts/personal:${scope.id}/bankAccounts/${bankId}`);
	await assertFails(outsiderBank.get());
	assert.equal((await readBank(client, scope, { id: bankId, source: 'new' })).balanceInCents, -5000);
	await setSelfAccountPermissions(client, scope.uid, ['balance-adjustment'], []);
	scope = { ...scope, linkedPermissions: [] };
	await assert.rejects(createBankBalanceAdjustment(client, scope, newMovementId(client, scope), {
		accountId: bankId,
		date: '2025-02-01',
		previousBalanceCents: -5000,
		targetBalanceCents: 5000,
		expectedBalanceRevision: await bankRevision(),
		explanation: '',
	}), /relationships\/operation-denied/);
});
