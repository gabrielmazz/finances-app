import { initializeApp, deleteApp } from 'firebase/app';
import {
	connectAuthEmulator,
	getAuth,
	signInWithEmailAndPassword,
	createUserWithEmailAndPassword,
	signOut,
} from 'firebase/auth';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, Timestamp } from 'firebase/firestore';
import { seedDemoFinancialFixtures } from './demo-financial-fixtures';

export const LOCAL_PROJECT = 'demo-lumus-foundation';
export const DEMO_PASSWORD = 'Lumus-local-2026!';
export const FIXTURE_AUTHORIZATION_GENERATION = 'synthetic-authority-stage03';

async function assertEmulatorsAreRunning() {
	for (const [name, port] of [['Auth', 9098], ['Firestore', 8089]] as const) {
		try {
			await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD', signal: AbortSignal.timeout(1000) });
		} catch {
			throw new Error(
				`${name} Emulator is not reachable at 127.0.0.1:${port}. Run "npm run emulators:start" and wait until the emulators are ready before seeding.`,
			);
		}
	}
}

export async function setEmulatorClaims(uid: string, claims: Record<string, unknown>, project = LOCAL_PROJECT) {
	if (!project.startsWith('demo-') || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) throw Error('Synthetic emulator identity required');
	const response = await fetch(`http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`, {
		method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
		body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify(claims) }),
	});
	if (!response.ok) throw Error('Emulator claim setup failed');
}
export async function seedEmulatorFixtures() {
	if (process.env.FIRESTORE_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8089')
		throw Error('Local emulator required');
	await assertEmulatorsAreRunning();
	const app = initializeApp({ apiKey: 'demo-api-key', projectId: LOCAL_PROJECT }, 'seed-' + Date.now());
	const auth = getAuth(app);
	connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
	const users: Record<string, string> = {};
	const environment = await initializeTestEnvironment({
		projectId: LOCAL_PROJECT,
		firestore: { host: '127.0.0.1', port: 8089 },
	});
	try {
		for (const key of ['demo', 'legacy', 'incomplete', 'outsider', 'missing', 'demo-mae']) {
			const email = `${key}@lumus.test`;
			const user = await createUserWithEmailAndPassword(auth, email, DEMO_PASSWORD).catch(async (error) => {
				if (error.code !== 'auth/email-already-in-use') throw error;
				return signInWithEmailAndPassword(auth, email, DEMO_PASSWORD);
			});
			users[key] = user.user.uid;
		}
		await setEmulatorClaims(users.incomplete, { lumusAccess: FIXTURE_AUTHORIZATION_GENERATION });
		await setEmulatorClaims(users.legacy, { lumusAccess: FIXTURE_AUTHORIZATION_GENERATION });
		await setEmulatorClaims(users.demo, { lumusAccess: FIXTURE_AUTHORIZATION_GENERATION });
		await setEmulatorClaims(users['demo-mae'], { lumusAccess: FIXTURE_AUTHORIZATION_GENERATION });
		await environment.withSecurityRulesDisabled(async (context) => {
			const db = context.firestore();
			const create = async (collection: string, id: string, data: Record<string, unknown>) => {
				const reference = doc(db, collection, id);
				if (!(await getDoc(reference)).exists()) await setDoc(reference, data);
			};
			await create('users', users.legacy, {
				name: 'Pessoa Legada',
				email: 'legacy@lumus.test',
				adminUser: true,
				relatedIdUsers: [users.outsider],
				createdAt: Timestamp.fromDate(new Date('2025-01-01')),
				untouchedLegacyField: 'preserve',
			});
			await create('users', users.demo, {
				name: 'Pessoa de demonstração',
				email: 'demo@lumus.test',
				adminUser: false,
				relatedIdUsers: [],
				createdAt: Timestamp.fromDate(new Date('2026-01-01')),
			});
			const selfPermissionsRef = doc(db, 'financialUserSelfPermissions', users.demo);
			const adjustmentFixtureRef = doc(
				db,
				`financialContexts/personal:${users.demo}/movements/DemoAdjust0000000001`,
			);
			const [selfPermissions, adjustmentFixture] = await Promise.all([
				getDoc(selfPermissionsRef),
				getDoc(adjustmentFixtureRef),
			]);
			if (!selfPermissions.exists() && !adjustmentFixture.exists()) {
				await setDoc(selfPermissionsRef, {
					permissions: ['balance-adjustment'],
					updatedAt: Timestamp.now(),
				});
			}
			await create('users', users['demo-mae'], {
				name: 'Mãe da demonstração',
				email: 'demo-mae@lumus.test',
				adminUser: false,
				createdAt: Timestamp.now(),
			});
			await create('users', users.incomplete, {
				relatedIdUsers: [],
				financialGroupId: 'fixture-group',
				createdAt: '2024-01-01T00:00:00Z',
			});
			await create('users', users.outsider, {
				name: 'Outra Pessoa',
				email: 'outsider@lumus.test',
				adminUser: false,
				createdAt: Timestamp.now(),
			});
			await create('financialGroups', 'fixture-group', {
				status: 'active',
				members: { [users.incomplete]: 'member', [users.legacy]: 'admin' },
			});
			await create('_authorizations', users.legacy, { generation: FIXTURE_AUTHORIZATION_GENERATION, enabled: true, readOwners: [], groups: { 'fixture-group': 'admin' } });
			await create('_authorizations', users.incomplete, { generation: FIXTURE_AUTHORIZATION_GENERATION, enabled: true, readOwners: [], groups: { 'fixture-group': 'member' } });
			await create('_authorizations', users.demo, { generation: FIXTURE_AUTHORIZATION_GENERATION, enabled: true, readOwners: [], groups: {} });
			await create('_authorizations', users['demo-mae'], { generation: FIXTURE_AUTHORIZATION_GENERATION, enabled: true, readOwners: [], groups: {} });
			const participants = [users.demo, users['demo-mae']].sort();
			const relationshipId = participants.join(':');
			const acceptedAt = Timestamp.now();
			await create('financialUserLinks', relationshipId, {
				schemaVersion: 1,
				participants,
				status: 'linked',
				revision: 2,
				senderId: users.demo,
				senderName: 'Pessoa de demonstração',
				recipientName: 'Mãe da demonstração',
				inviteId: 'demo-mae-relationship',
				createdAt: Timestamp.fromMillis(acceptedAt.toMillis() - 60_000),
				updatedAt: acceptedAt,
				acceptedAt,
				lastActorId: users['demo-mae'],
				lastOperationId: 'demo-mae-acceptance',
				permissionsFromFirst: [],
				permissionsFromSecond: [],
			});
			await create('banks', 'fixture-legacy-bank', {
				personId: users.legacy, groupId: null, financialGroupId: null, ledgerGroupId: null,
				name: 'Banco legado',
				createdAt: Timestamp.now(),
			});
			await create('banks', 'fixture-other-bank', {
				personId: users.outsider, groupId: null, financialGroupId: null, ledgerGroupId: null,
				name: 'Banco de outra pessoa',
			});
			await create('expenses', 'fixture-expense', {
				personId: users.legacy,
				name: 'Histórico sintético',
				valueInCents: 1234,
				date: Timestamp.now(),
				bankId: null,
			});
		});
		await signOut(auth);
		await signInWithEmailAndPassword(auth, 'demo@lumus.test', DEMO_PASSWORD);
		const db = getFirestore(app);
		connectFirestoreEmulator(db, '127.0.0.1', 8089);
		await seedDemoFinancialFixtures({ auth, db }, users.demo);
		await signOut(auth);
		return users;
	} finally {
		await environment.cleanup();
		await deleteApp(app);
	}
}
if (process.argv[1]?.endsWith('emulator-fixtures.ts')) {
	seedEmulatorFixtures()
		.then(() =>
			console.log(
				'Synthetic fixtures ready: demo@lumus.test is linked to demo-mae@lumus.test; legacy/incomplete/outsider/missing@lumus.test remain available for compatibility scenarios.',
			),
		)
		.catch((error) => {
			console.error(error.code || error.message);
			process.exitCode = 1;
		});
}
