import { doc, onSnapshot, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import type { AccountClient } from './profiles';
import { financialLedgerAllowsWrites } from './config';
import { validId } from '../domain/banks';
import { SELF_ACCOUNT_PERMISSION_KEYS, type SelfAccountPermission } from '../domain/linkedPermissions';

export type SelfAccountPermissions = readonly SelfAccountPermission[];

const permissionRef = (client: AccountClient, uid: string) => doc(client.db, 'financialUserSelfPermissions', uid);

function assertOwner(client: AccountClient, uid: string) {
	if (!validId(uid) || client.auth.currentUser?.uid !== uid) throw Error('session/changed');
}

function parsePermissions(value: unknown): SelfAccountPermissions {
	if (!Array.isArray(value) || value.some(permission => !SELF_ACCOUNT_PERMISSION_KEYS.includes(permission as SelfAccountPermission)))
		throw Error('permissions/incompatible');
	if (new Set(value).size !== value.length) throw Error('permissions/incompatible');
	return SELF_ACCOUNT_PERMISSION_KEYS.filter(permission => value.includes(permission));
}

function parsePermissionDocument(data: Record<string, unknown> | undefined): SelfAccountPermissions {
	if (!data) return [];
	if (Object.keys(data).some(key => !['permissions', 'updatedAt'].includes(key)) || !(data.updatedAt instanceof Timestamp))
		throw Error('permissions/incompatible');
	return parsePermissions(data.permissions);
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
	return onSnapshot(permissionRef(client, uid), { includeMetadataChanges: true }, snapshot => {
		if (client.auth.currentUser?.uid !== uid || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
		try {
			onValue(parsePermissionDocument(snapshot.data()));
		} catch (error) {
			onError(error);
		}
	}, error => {
		if (client.auth.currentUser?.uid === uid) onError(error);
	});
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
	const ref = permissionRef(client, uid);
	await runTransaction(client.db, async transaction => {
		const snapshot = await transaction.get(ref);
		assertOwner(client, uid);
		const current = parsePermissionDocument(snapshot.data());
		if (current.join() !== baseline.join()) throw Error('permissions/changed');
		if (selected.length) transaction.set(ref, { permissions: selected, updatedAt: serverTimestamp() });
		else if (snapshot.exists()) transaction.delete(ref);
	});
	assertOwner(client, uid);
}
