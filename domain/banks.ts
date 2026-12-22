import { SELF_ACCOUNT_PERMISSION_KEYS, type LinkedPermission } from './linkedPermissions';
import { validCents } from './money';

export type BankScope = {
	kind: 'personal' | 'group';
	id: string;
	uid: string;
	canManageLinkedOwner?: boolean;
	linkedPermissions?: readonly LinkedPermission[];
	owners?: readonly { id: string; name: string; permissions?: readonly LinkedPermission[] }[];
};

export function canManagePersonalScope(scope: BankScope) {
	return scope.kind === 'personal' && (Boolean(scope.owners) || scope.id === scope.uid || scope.canManageLinkedOwner === true);
}

export const scopedRecordId = (owner: string, id: string) => `${owner}:${id}`;
export function ownerBankScope(scope: BankScope, id: string): BankScope {
	const owner = scope.owners?.find(person => person.id === id);
	if (!owner) throw Error('banks/invalid-context');
	return { kind: 'personal', id, uid: scope.uid, canManageLinkedOwner: id !== scope.uid, linkedPermissions: owner.permissions };
}

export function canUseLinkedPermission(scope: BankScope, permission: LinkedPermission) {
	if (scope.kind !== 'personal') return true;
	if (scope.id === scope.uid && !SELF_ACCOUNT_PERMISSION_KEYS.includes(permission as typeof SELF_ACCOUNT_PERMISSION_KEYS[number])) return true;
	return scope.linkedPermissions?.includes(permission) === true;
}

export function requireLinkedPermission(scope: BankScope, permission: LinkedPermission) {
	const requiresExplicitSelfPermission = scope.kind === 'personal' && scope.id === scope.uid &&
		SELF_ACCOUNT_PERMISSION_KEYS.includes(permission as typeof SELF_ACCOUNT_PERMISSION_KEYS[number]);
	if ((scope.linkedPermissions || requiresExplicitSelfPermission) && !canUseLinkedPermission(scope, permission))
		throw Error('relationships/operation-denied');
}

export function ownBankScope(scope: BankScope): BankScope {
	if (!scope.owners) return scope;
	// The linked workspace includes the signed-in owner's own explicit grants.
	// Never substitute another member's permissions when resolving an unqualified ID.
	return { kind: 'personal', id: scope.uid, uid: scope.uid,
		linkedPermissions: scope.owners.find(owner => owner.id === scope.uid)?.permissions };
}

export function resolveScopedRecord(scope: BankScope, id: string) {
	if (!scope.owners) return { scope, id };
	const separator = id.indexOf(':');
	if (separator === -1) return { scope: ownBankScope(scope), id };
	if (separator === 0) throw Error('banks/invalid-context');
	return { scope: ownerBankScope(scope, id.slice(0, separator)), id: id.slice(separator + 1) };
}
export function canUseRecordPermission(scope: BankScope, id: string, permission: LinkedPermission) {
	if (!scope.owners && scope.kind === 'personal' && id.includes(':')) return false;
	try {
		return canUseLinkedPermission(resolveScopedRecord(scope, id).scope, permission);
	} catch {
		return false;
	}
}
export function recordIdForOwner(workspace: BankScope, owner: BankScope, id: string) {
	const target = resolveScopedRecord(workspace, id);
	if (target.scope.id !== owner.id) throw Error('context/record-owner-mismatch');
	return target.id;
}

export type AccountType = 'checking' | 'savings' | 'payment' | 'cash';
export type BankSource = 'new' | 'legacy' | 'group-legacy';
export type BankRef = { id: string; source: BankSource };
export type BankMetadata = {
	name: string;
	institutionKey: string;
	institutionName: string;
	accountType: AccountType;
	colorHex: string | null;
};
export type BankCreation = BankMetadata & {
	initialBalanceCents: number;
	openingDate: string;
	reason: string;
};
export type BankAccount = BankRef & {
	scope: BankScope;
	name: string;
	institutionKey: string;
	institutionName: string;
	accountType: AccountType | 'unknown';
	colorHex: string | null;
	balanceInCents: number | null;
	openingDate: string | null;
	status: 'active' | 'archived';
	revision: number;
	issue: string | null;
	blocked?: boolean;
	legacyBankId?: string;
	migrated?: boolean;
	referenceAt?: Date;
	referenceNotBefore?: Date;
};
export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
	{ value: 'checking', label: 'Conta corrente' },
	{ value: 'savings', label: 'Poupança' },
	{ value: 'payment', label: 'Conta de pagamento' },
	{ value: 'cash', label: 'Carteira em dinheiro' },
];
export function validId(value: unknown): value is string {
	return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}
export function validateMetadata(input: BankMetadata): BankMetadata {
	if (
		typeof input.name !== 'string' ||
		!input.name.trim() ||
		input.name.trim().length > 100 ||
		/[\x00-\x1f\x7f]/.test(input.name)
	)
		throw Error('banks/invalid-name');
	if (typeof input.institutionKey !== 'string' || !/^[a-z0-9-]{1,64}$/.test(input.institutionKey))
		throw Error('banks/invalid-institution');
	if (
		typeof input.institutionName !== 'string' ||
		!input.institutionName.trim() ||
		input.institutionName.trim().length > 100 ||
		/[\x00-\x1f\x7f]/.test(input.institutionName)
	)
		throw Error('banks/invalid-institution');
	if (!ACCOUNT_TYPES.some((type) => type.value === input.accountType)) throw Error('banks/invalid-type');
	if (input.colorHex !== null && !/^#[a-fA-F0-9]{6}$/.test(input.colorHex))
		throw Error('banks/invalid-color');
	return {
		name: input.name.trim(),
		institutionKey: input.institutionKey,
		institutionName: input.institutionName.trim(),
		accountType: input.accountType,
		colorHex: input.colorHex,
	};
}
export function openingTimestamp(text: string): Date {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw Error('banks/invalid-date');
	const date = new Date(text + 'T00:00:00.000Z');
	if (
		!Number.isFinite(date.getTime()) ||
		date.toISOString().slice(0, 10) !== text ||
		date.getUTCFullYear() < 1900 ||
		date.getTime() > Date.now()
	)
		throw Error('banks/invalid-date');
	return date;
}
export function validateCreation(input: BankCreation): BankCreation {
	const metadata = validateMetadata(input);
	if (!validCents(input.initialBalanceCents)) throw Error('banks/invalid-money');
	openingTimestamp(input.openingDate);
	if (
		typeof input.reason !== 'string' ||
		input.reason.length > 500 ||
		/[\x00-\x1f\x7f]/.test(input.reason) ||
		(input.initialBalanceCents < 0 && input.reason.trim().length < 3)
	)
		throw Error('banks/invalid-reason');
	return {
		...metadata,
		initialBalanceCents: input.initialBalanceCents,
		openingDate: input.openingDate,
		reason: input.initialBalanceCents < 0 ? input.reason.trim() : '',
	};
}
export function parseBank(
	id: string,
	source: BankSource,
	data: Record<string, any>,
	scope: BankScope,
): BankAccount {
	if (!validId(id) || !validId(scope.id) || !validId(scope.uid)) throw Error('banks/incompatible');
	if (source === 'new') {
		const migrated = typeof data.historicalSourcePath === 'string' && data.historicalSourcePath.length > 0;
		const pending = migrated && data.initialBalanceCents === undefined && data.openingDate === undefined &&
			data.balanceCents === undefined && data.balanceRevision === undefined && data.lastMovementId === undefined;
		const unknownType = pending && data.accountType === 'unknown';
		const metadata = validateMetadata({ ...data, accountType: unknownType ? 'checking' : data.accountType } as BankMetadata);
		if (
			data.schemaVersion !== 1 ||
			(data.legacyBankId !== undefined && (data.legacyBankId !== id || scope.kind !== 'personal')) ||
			data.scopeKind !== scope.kind ||
			data.scopeId !== scope.id ||
			(!pending && !validCents(data.initialBalanceCents)) ||
			(data.balanceCents !== undefined && !validCents(data.balanceCents)) ||
			!['active', 'archived'].includes(data.status) ||
			!Number.isSafeInteger(data.revision) ||
			data.revision < 0 ||
			!validId(data.createdBy) ||
			!validId(data.updatedBy) ||
			typeof data.createdAt?.toDate !== 'function' ||
			typeof data.updatedAt?.toDate !== 'function' ||
			(data.referenceNotBefore !== undefined && (!migrated || typeof data.referenceNotBefore?.toDate !== 'function')) ||
			(!pending && typeof data.openingDate?.toDate !== 'function')
		)
			throw Error('banks/incompatible');
		return {
			id,
			source,
			scope,
			...metadata,
			accountType: unknownType ? 'unknown' : metadata.accountType,
			balanceInCents: pending ? null : data.balanceCents ?? data.initialBalanceCents,
			openingDate: pending ? null : data.openingDate.toDate().toISOString().slice(0, 10),
			status: data.status,
			revision: data.revision,
			...(data.legacyBankId === id ? { legacyBankId: id } : {}),
			...(migrated ? { migrated: true } : {}),
			...(!pending && (migrated || data.legacyBankId === id) ? { referenceAt: data.openingDate.toDate() } : {}),
			...(data.referenceNotBefore ? { referenceNotBefore: data.referenceNotBefore.toDate() } : {}),
			issue: pending ? 'Defina o saldo de referência para registrar movimentações.' : null,
		};
	}
	if (
		(source === 'legacy' && (scope.kind !== 'personal' || data.personId !== scope.id || data.groupId != null || data.financialGroupId != null || data.ledgerGroupId != null)) ||
		(source === 'group-legacy' && (scope.kind !== 'group' || (data.groupId != null && data.groupId !== scope.id) || (data.financialGroupId != null && data.financialGroupId !== scope.id) || (data.ledgerGroupId != null && data.ledgerGroupId !== scope.id))) ||
		typeof data.name !== 'string' ||
		!data.name.trim() ||
		data.name.length > 100
	)
		throw Error('banks/incompatible');
	const invalidState = (data.isActive != null && typeof data.isActive !== 'boolean') ||
		(data.archived != null && typeof data.archived !== 'boolean') ||
		(data.status != null && !['active', 'archived'].includes(data.status));
	const archived = data.archived === true || data.status === 'archived';
	const inactive = data.isActive === false;
	return {
		id,
		source,
		scope,
		name: data.name,
		institutionName:
			typeof data.institutionName === 'string' &&
			data.institutionName.trim() &&
			data.institutionName.length <= 100
				? data.institutionName
				: data.name,
		institutionKey:
			typeof data.bankIconKey === 'string' && /^[a-z0-9-]{1,64}$/.test(data.bankIconKey)
				? data.bankIconKey
				: 'outro-banco',
		accountType: ACCOUNT_TYPES.some((type) => type.value === data.accountType) ? data.accountType : 'unknown',
		colorHex:
			typeof data.colorHex === 'string' && /^#[a-fA-F0-9]{6}$/.test(data.colorHex) ? data.colorHex : null,
		balanceInCents: null,
		openingDate: null,
		status: archived ? 'archived' : 'active',
		revision: Number.isSafeInteger(data.metadataRevision) ? data.metadataRevision : 0,
		blocked: invalidState || inactive,
		issue: invalidState ? 'A situação desta conta antiga precisa de revisão.' : inactive ? 'Conta antiga inativa; saldo e origem aguardam conciliação.' : 'Conta antiga: saldo e origem aguardam conciliação. O histórico foi preservado.',
	};
}
