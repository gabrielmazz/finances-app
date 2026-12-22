import { doc, onSnapshot, onSnapshotsInSync, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import type { AccountClient } from './profiles';
import { financialLedgerAllowsWrites } from './config';
import { validId } from '../domain/banks';
import { SELF_ACCOUNT_PERMISSION_KEYS, type SelfAccountPermission } from '../domain/linkedPermissions';

export type SelfAccountPermissions = readonly SelfAccountPermission[];

const balanceKeys = ['balance-adjustment'] as const;
const cycleKeys = ['expense-cycle-adjust', 'gain-cycle-adjust'] as const;
const allowed = [balanceKeys, cycleKeys] as const;

// Preserve the document format recognized by NS66.
const refs = (client: AccountClient, uid: string) => [
	doc(client.db, 'financialUserSelfPermissions', uid),
	doc(client.db, 'financialUserSelfCyclePermissions', uid),
] as const;

function assertOwner(client: AccountClient, uid: string) {
	if (!validId(uid) || client.auth.currentUser?.uid !== uid) throw Error('session/changed');
}

function parsePermissions(value: unknown, keys: readonly SelfAccountPermission[] = SELF_ACCOUNT_PERMISSION_KEYS): SelfAccountPermissions {
	if (!Array.isArray(value) || value.some(permission => !keys.includes(permission as SelfAccountPermission)))
		throw Error('permissions/incompatible');
	if (new Set(value).size !== value.length) throw Error('permissions/incompatible');
	return keys.filter(permission => value.includes(permission));
}

function parsePermissionDocument(data: Record<string, unknown> | undefined, keys: readonly SelfAccountPermission[]): SelfAccountPermissions {
	if (!data) return [];
	if (Object.keys(data).some(key => !['permissions', 'updatedAt'].includes(key)) || !(data.updatedAt instanceof Timestamp))
		throw Error('permissions/incompatible');
	return parsePermissions(data.permissions, keys);
}

export function watchSelfAccountPermissions(
	client: AccountClient,
	uid: string,
	onValue: (permissions: SelfAccountPermissions) => void,
	onError: (error: unknown) => void,
) {
	if (!validId(uid) || client.auth.currentUser?.uid !== uid) {
		onError(Error('session/changed'));
		return () => {};
	}
	const values: [SelfAccountPermissions | undefined, SelfAccountPermissions | undefined] = [undefined, undefined];
	let active = true;
	const report = (error: unknown) => {
		if (active && client.auth.currentUser?.uid === uid) onError(error);
	};
	let last: string | undefined;
	const subscriptions = refs(client, uid).map((ref, i) => onSnapshot(ref, { includeMetadataChanges: true }, snapshot => {
		if (!active || client.auth.currentUser?.uid !== uid || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
		try {
			values[i] = parsePermissionDocument(snapshot.data(), allowed[i]);
		} catch (error) {
			values[i] = undefined;
			report(error);
		}
	}, error => {
		values[i] = undefined;
		report(error);
	}));
	const unsubscribeSync = onSnapshotsInSync(client.db, () => {
		if (!active || client.auth.currentUser?.uid !== uid || !values[0] || !values[1]) return;
		const combined = [...values[0], ...values[1]];
		const signature = combined.join();
		if (signature !== last) {
			last = signature;
			onValue(combined);
		}
	});
	return () => {
		active = false;
		unsubscribeSync();
		subscriptions.forEach(unsubscribe => unsubscribe());
	};
}

export async function setSelfAccountPermissions(
	client: AccountClient,
	uid: string,
	expected: SelfAccountPermissions,
	permissions: SelfAccountPermissions,
) {
	if (!financialLedgerAllowsWrites(client.db.app.options.projectId)) throw Error('read-only/operation');
	assertOwner(client, uid);
	const baseline = parsePermissions(expected);
	const selected = parsePermissions(permissions);
	const documents = refs(client, uid);
	await runTransaction(client.db, async transaction => {
		const snapshots = await Promise.all(documents.map(ref => transaction.get(ref)));
		assertOwner(client, uid);
		const current = snapshots.map((snapshot, i) => parsePermissionDocument(snapshot.data(), allowed[i]));
		if (current.flat().join() !== baseline.join()) throw Error('permissions/changed');
		documents.forEach((ref, i) => {
			const next = selected.filter(permission => (allowed[i] as readonly SelfAccountPermission[]).includes(permission));
			if (next.join() === current[i].join()) return;
			if (next.length) transaction.set(ref, { permissions: next, updatedAt: serverTimestamp() });
			else if (snapshots[i].exists()) transaction.delete(ref);
		});
	});
	assertOwner(client, uid);
}
