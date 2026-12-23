import {
  collection, deleteDoc, doc, getDocFromServer, getDocsFromServer, limit, onSnapshot, query,
  runTransaction, serverTimestamp, setDoc, startAfter, Timestamp, where, type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { validId } from '../domain/banks';
import { parseLinkedPermissions, type LinkedPermission } from '../domain/linkedPermissions';
import type { AccountClient } from './profiles';

export type LinkedPerson = { id: string; name: string };
export type LinkedRelationship = LinkedPerson & {
  inviteId: string;
  permissions: readonly LinkedPermission[];
  grantedPermissions: readonly LinkedPermission[];
};
export type RelationshipAction = 'invite' | 'accept' | 'decline' | 'cancel' | 'unlink';
export type RelationshipReview = { person: LinkedPerson; action: RelationshipAction; fingerprint: string; operationId: string };
export type RelationshipOverview = { linked: LinkedRelationship[]; incoming: LinkedPerson[]; outgoing: LinkedPerson[] };
type Pair = {
  status: 'invited' | 'linked' | 'revoked'; revision: number; senderId: string; senderName: string;
  recipientName?: string; acceptedBy?: string; lastActorId: string; inviteId: string; createdAt: Timestamp; acceptedAt: Timestamp | null;
};
const lifetime = 7 * 24 * 60 * 60 * 1000;
const pageSize = 100;
const profileRef = (client: AccountClient, uid: string) => doc(client.db, 'users', uid);

const permissionDenied = (error: unknown) => (error as { code?: string })?.code === 'permission-denied';

function assertSession(client: AccountClient, uid: string) {
  if (!validId(uid) || client.auth.currentUser?.uid !== uid) throw Error('session/changed');
}

export function relationshipRef(client: AccountClient, uid: string, other: string) {
  if (!validId(other) || other === uid) throw Error('relationships/invalid-target');
  const [first, second] = [uid, other].sort();
  return doc(client.db, 'financialUserLinks', first + ':' + second);
}

function parsePair(data: DocumentData, uid: string, other: string): Pair {
  const ids = [uid, other].sort();
  if (data.schemaVersion !== 1 || JSON.stringify(data.participants) !== JSON.stringify(ids) ||
      !ids.includes(data.senderId) || !['invited', 'linked', 'revoked'].includes(data.status) ||
      !Number.isSafeInteger(data.revision) || data.revision < 1 || !(data.createdAt instanceof Timestamp) ||
      typeof data.senderName !== 'string' || typeof data.inviteId !== 'string' ||
      (data.status === 'linked' && (!(data.acceptedAt instanceof Timestamp) || data.revision < 2 ||
        !ids.includes(data.acceptedBy ?? data.lastActorId) || (data.acceptedBy ?? data.lastActorId) === data.senderId ||
        data.acceptedAt.toMillis() < data.createdAt.toMillis() || data.acceptedAt.toMillis() >= data.createdAt.toMillis() + lifetime)))
    throw Error('relationships/incompatible');
  return data as Pair;
}

function actionFor(pair: Pair | null, uid: string, requested: RelationshipAction) {
  const fresh = pair?.status === 'invited' && pair.createdAt.toMillis() + lifetime > Date.now();
  const linked = pair?.status === 'linked';
  if (requested === 'invite' && !fresh && !linked) return;
  if (requested === 'unlink' && linked) return;
  if (fresh && (pair.senderId === uid ? requested === 'cancel' : requested === 'accept' || requested === 'decline')) return;
  throw Error('relationships/changed');
}

const fingerprint = (pair: Pair | null) =>
  JSON.stringify([pair?.revision ?? 0, pair?.inviteId ?? null, pair?.status ?? null]);

export async function readRelationshipDisplayName(client: AccountClient, uid: string) {
  const snapshot = await getDocFromServer(doc(client.db, 'relationshipLookup', uid));
  const name = snapshot.data()?.name;
  return typeof name === 'string' ? name : null;
}

export async function setRelationshipDisplayName(client: AccountClient, uid: string, name: string | null) {
  assertSession(client, uid);
  const ref = doc(client.db, 'relationshipLookup', uid);
  await (name === null ? deleteDoc(ref) : setDoc(ref, { name }));
  assertSession(client, uid);
}

export async function reviewRelationship(client: AccountClient, uid: string, target: string, action: RelationshipAction): Promise<RelationshipReview> {
  assertSession(client, uid);
  const other = target.trim(), ref = relationshipRef(client, uid, other);
  const snapshot = await getDocFromServer(ref);
  const pair = snapshot.exists() ? parsePair(snapshot.data(), uid, other) : null;
  let visibleName: string | null = null;
  if (action === 'invite') {
    try { visibleName = await readRelationshipDisplayName(client, other); }
    catch (error) { if (permissionDenied(error)) throw Error('relationships/not-found'); throw error; }
  }
  assertSession(client, uid);
  actionFor(pair, uid, action);
  const name = pair?.senderId === other ? pair.senderName : pair?.recipientName;
  return {
    person: { id: other, name: visibleName || name || other }, action, fingerprint: fingerprint(pair),
    operationId: doc(collection(client.db, 'users')).id,
  };
}

export async function commitRelationship(client: AccountClient, uid: string, review: RelationshipReview) {
  assertSession(client, uid);
  const { action, operationId, person: { id: other } } = review;
  const ref = relationshipRef(client, uid, other);
  const receiptRef = doc(client.db, 'financialUserLinkOperations', uid, 'receipts', operationId);
  const quotaRef = doc(client.db, 'financialUserLinkQuotas', uid);
  const inviting = action === 'invite', accepting = action === 'accept';
  const status = inviting ? 'invited' : accepting ? 'linked' : 'revoked';
  const receiptAction = status === 'revoked' ? 'unlink' : 'link';
  const receiptStatus = status === 'revoked' ? 'unlinked' : status;
  let quotaPlan: { saturated: boolean } | undefined;
  const attempt = (alternate = false) => runTransaction(client.db, async transaction => {
    quotaPlan = undefined;
    assertSession(client, uid);
    const [receipt, snapshot, profile, quota] = await Promise.all([
      transaction.get(receiptRef), transaction.get(ref), transaction.get(profileRef(client, uid)),
      receiptAction === 'link' ? transaction.get(quotaRef) : null,
    ]);
    assertSession(client, uid);
    if (receipt.exists()) {
      const data = receipt.data();
      if (data.relatedUserId === other && data.expectedFingerprint === review.fingerprint && data.status === receiptStatus) return;
      throw Error('relationships/changed');
    }
    const pair = snapshot.exists() ? parsePair(snapshot.data(), uid, other) : null;
    if (fingerprint(pair) !== review.fingerprint) throw Error('relationships/changed');
    actionFor(pair, uid, action);
    const profileName = profile.data()?.name;
    const name = typeof profileName === 'string' && profileName.length > 0 && profileName.length <= 100 ? profileName : 'Conta sem nome';
    const now = serverTimestamp();
    const previous = inviting ? null : pair;
    const revision = (pair?.revision ?? 0) + 1;
    if (quota) {
      const data = quota.data();
      const previous = data?.windowStartedAt ?? data?.updatedAt;
      const saturated = (data?.count ?? 0) >= 10;
      const preferReset = !previous || saturated || Date.now() >= previous.toMillis() + 60_000;
      const reset = !previous || saturated || (alternate ? !preferReset : preferReset);
      if (previous) quotaPlan = { saturated };
      transaction.set(quotaRef, {
        windowStartedAt: reset ? now : previous, count: reset ? 1 : data!.count + 1,
        lastOperationId: operationId, updatedAt: now,
      });
    }
    transaction.set(ref, {
      schemaVersion: 1, participants: [uid, other].sort(), status, revision,
      senderId: previous?.senderId ?? uid, senderName: previous?.senderName ?? name,
      inviteId: previous?.inviteId ?? operationId, createdAt: previous?.createdAt ?? now, updatedAt: now,
      acceptedAt: accepting ? now : previous?.acceptedAt ?? null,
      ...(accepting ? { recipientName: name } : previous?.recipientName ? { recipientName: previous.recipientName } : {}),
      lastActorId: uid, lastOperationId: operationId,
    });
    transaction.set(receiptRef, { relatedUserId: other, action: receiptAction, expectedFingerprint: review.fingerprint,
      revision, status: receiptStatus, createdAt: now });
  });
  try {
    await attempt();
  } catch (error) {
    if (!permissionDenied(error) || !quotaPlan) throw error;
    if (quotaPlan.saturated) throw Error('relationships/quota');
    // A different clock or a commit at the minute boundary can change which
    // transition is valid. The server verifies the alternate transition.
    await attempt(true);
  }
}

function permissionField(owner: string, linked: string) {
  return owner < linked ? 'permissionsFromFirst' : 'permissionsFromSecond';
}

export async function setLinkedPermissions(client: AccountClient, uid: string, linked: LinkedRelationship, permissions: readonly LinkedPermission[]) {
  assertSession(client, uid);
  const ref = relationshipRef(client, uid, linked.id);
  const field = permissionField(uid, linked.id);
  const selected = parseLinkedPermissions(permissions);
  await runTransaction(client.db, async transaction => {
    const snapshot = await transaction.get(ref);
    assertSession(client, uid);
    if (!snapshot.exists()) throw Error('relationships/changed');
    const data = snapshot.data();
    const pair = parsePair(data, uid, linked.id);
    if (pair.status !== 'linked' || pair.inviteId !== linked.inviteId) throw Error('relationships/changed');
    const current = parseLinkedPermissions(data[field]);
    if (current.join() === selected.join()) return;
    if (current.join() !== linked.grantedPermissions.join()) throw Error('relationships/permissions-changed');
    transaction.update(ref, { [field]: selected });
  });
  assertSession(client, uid);
}

export function watchRelationships(client: AccountClient, uid: string, onValue: (value: RelationshipOverview | null) => void, onError: (error: unknown) => void) {
  const subscriptions: { stop: () => void; rows?: QueryDocumentSnapshot[]; tail?: string }[] = [];
  let active = true;
  let expiration: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    active = false;
    clearTimeout(expiration);
    subscriptions.forEach(page => page.stop());
  };
  const fail = (error: unknown) => {
    if (!active) return;
    stop();
    onError(error);
  };
  const emit = () => {
    if (!active || client.auth.currentUser?.uid !== uid) return;
    clearTimeout(expiration);
    if (subscriptions.some(page => !page.rows)) { onValue(null); return; }
    let nextExpiration = Infinity;
    const result: RelationshipOverview = { linked: [], incoming: [], outgoing: [] };
    for (const item of subscriptions.flatMap(page => page.rows ?? [])) {
      const [first, second] = item.id.split(':');
      const other = first === uid ? second : first;
      if (!other || !validId(other) || other === uid || item.ref.path !== relationshipRef(client, uid, other).path) continue;
      try {
        const pair = parsePair(item.data(), uid, other);
        const person = { id: other, name: (pair.senderId === other ? pair.senderName : pair.recipientName) || other };
        if (pair.status === 'linked') result.linked.push({
          ...person, inviteId: pair.inviteId,
          permissions: parseLinkedPermissions(item.data()[permissionField(other, uid)]),
          grantedPermissions: parseLinkedPermissions(item.data()[permissionField(uid, other)]),
        });
        const expiresAt = pair.createdAt.toMillis() + lifetime;
        if (pair.status === 'invited' && expiresAt > Date.now()) {
          nextExpiration = Math.min(nextExpiration, expiresAt);
          (pair.senderId === uid ? result.outgoing : result.incoming).push(person);
        }
      } catch { /* An inconsistent historical pair cannot authorize a relationship. */ }
    }
    if (Number.isFinite(nextExpiration)) expiration = setTimeout(emit, Math.max(0, nextExpiration - Date.now()));
    onValue(result);
  };
  function subscribe(index: number, after?: QueryDocumentSnapshot) {
    const page: (typeof subscriptions)[number] = { stop: () => {} };
    subscriptions[index] = page;
    const pairs = query(collection(client.db, 'financialUserLinks'), where('participants', 'array-contains', uid),
      ...(after ? [startAfter(after)] : []), limit(pageSize));
    page.stop = onSnapshot(pairs, { includeMetadataChanges: true }, snapshot => {
      if (!active || subscriptions[index] !== page) return;
      if (snapshot.metadata.hasPendingWrites) return;
      if (snapshot.metadata.fromCache) { page.rows = undefined; emit(); return; }
      page.rows = snapshot.docs;
      const last = snapshot.size === pageSize ? snapshot.docs.at(-1) : undefined;
      if (page.tail !== last?.ref.path) {
        subscriptions.splice(index + 1).forEach(subscription => subscription.stop());
        page.tail = last?.ref.path;
        if (last) subscribe(index + 1, last);
      }
      emit();
    }, fail);
  }
  subscribe(0);
  return stop;
}

// Used by the Android reminder worker. Only server-confirmed, active relationships qualify.
export async function readReminderRelationshipPermissions(client: AccountClient, uid: string, other: string) {
  assertSession(client, uid);
  const snapshot = await getDocFromServer(relationshipRef(client, uid, other));
  assertSession(client, uid);
  if (!snapshot.exists() || parsePair(snapshot.data(), uid, other).status !== 'linked') return [];
  return parseLinkedPermissions(snapshot.data()[permissionField(other, uid)]);
}

export async function readReminderRelationships(client: AccountClient, uid: string) {
  assertSession(client, uid);
  const related: { id: string; permissions: readonly LinkedPermission[] }[] = [];
  let after: QueryDocumentSnapshot | undefined;
  for (;;) {
    const page = await getDocsFromServer(query(collection(client.db, 'financialUserLinks'),
      where('participants', 'array-contains', uid), ...(after ? [startAfter(after)] : []), limit(pageSize)));
    assertSession(client, uid);
    for (const snapshot of page.docs) {
      const [first, second] = snapshot.id.split(':');
      const other = first === uid ? second : first;
      if (!other || !validId(other) || other === uid || snapshot.ref.path !== relationshipRef(client, uid, other).path) continue;
      try {
        if (parsePair(snapshot.data(), uid, other).status !== 'linked') continue;
        const permissions = parseLinkedPermissions(snapshot.data()[permissionField(other, uid)]);
        if (permissions.some(permission => permission === 'expense-reminder' || permission === 'gain-reminder'))
          related.push({ id: other, permissions });
      } catch { /* Invalid or legacy links never authorize delivery. */ }
    }
    if (page.size < pageSize) return related;
    after = page.docs.at(-1);
  }
}
