import React from 'react';
import { getFirebaseClient } from '../firebase/client';
import { readBank, readBankPage, readBoundLegacyBankPage } from '../firebase/banks';
import { financialLedgerAllowsWrites, LOCAL_PROJECT_ID, selectedFinancialProject, usesCanonicalFinance } from '../firebase/config';
import { watchMovementChanges } from '../firebase/movements';
import { canManagePersonalScope, ownerBankScope, scopedRecordId, type BankAccount, type BankScope } from '../domain/banks';
import { sumCents } from '../domain/money';
import { errorMessage } from '../application/errors';
import { useCategoryScope } from '../hooks/useCategoryScope';
import { useSession } from '../hooks/useSession';

type PageCursors = { nextNew: string | null; nextLegacy: string | null; nextBound: string | null };
type PageState = PageCursors & {
	items: BankAccount[];
	loading: boolean;
	error: string | null;
	loaded: boolean;
	issues: number;
	unavailable: boolean;
	contextUnverified: boolean;
	owners?: Record<string, PageCursors>;
	complete: boolean;
};
const empty = (): PageState => ({
	items: [],
	loading: false,
	error: null,
	loaded: false,
	issues: 0,
	unavailable: false,
	contextUnverified: false,
	nextNew: null,
	nextLegacy: null,
	nextBound: null,
	complete: false,
});
async function readAccountPage(scope: BankScope, status: 'active' | 'archived', cursor?: PageCursors) {
	const client = getFirebaseClient(),
		legacySource = scope.kind === 'personal' ? 'legacy' : 'group-legacy';
	const [fresh, legacy, bound] = await Promise.all([
		!cursor || cursor.nextNew
			? readBankPage(client, scope, 'new', status, cursor?.nextNew ?? null)
			: Promise.resolve({ banks: [], nextCursor: null, issues: 0, unavailable: false, contextUnverified: false }),
		!cursor || cursor.nextLegacy
			? readBankPage(client, scope, legacySource, status, cursor?.nextLegacy ?? null)
			: Promise.resolve({ banks: [], nextCursor: null, issues: 0, unavailable: false, contextUnverified: false }),
		!cursor || cursor.nextBound
			? readBoundLegacyBankPage(client, scope, status, cursor?.nextBound ?? null)
			: Promise.resolve({ banks: [], nextCursor: null, issues: 0, unavailable: false }),
	]);
	// Reference accounts keep their legacy IDs. Resolve them individually
	// from the already-authorized legacy/binding pages.
	const candidates = [...new Map([...legacy.banks, ...bound.banks].map(bank => [bank.id, bank])).values()];
	const references = (scope.kind === 'group' || scope.id === scope.uid) && client.db.app.options.projectId === LOCAL_PROJECT_ID && status === 'active'
		? await Promise.all(candidates.map(async bank => {
			try { return await readBank(client, scope, { source: 'new', id: bank.id }); }
			catch (error) {
				const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : error instanceof Error ? error.message : '';
				if (['permission-denied', 'banks/not-found', 'banks/incompatible'].includes(code)) return null;
				throw error;
			}
		})) : [];
	const items = [...fresh.banks, ...references.filter((bank): bank is BankAccount => bank !== null), ...legacy.banks, ...bound.banks];
	return {
		items, issues: fresh.issues + legacy.issues + bound.issues,
		unavailable: fresh.unavailable || legacy.unavailable || bound.unavailable,
		contextUnverified: fresh.contextUnverified || legacy.contextUnverified,
		nextNew: fresh.nextCursor, nextLegacy: legacy.nextCursor, nextBound: bound.nextCursor,
	};
}

type Store = {
	scope: BankScope | null;
	scopeError: string | null;
	canWrite: boolean;
	ledgerRevision: number;
	mandatoryRevision: number;
	invalidateMandatoryTemplates(scope: BankScope): void;
	refreshAfterMovement(scope: BankScope, forceServerRefresh?: boolean): Promise<void>;
	active: PageState;
	archived: PageState;
	load(status: 'active' | 'archived', more?: boolean): Promise<void>;
	reload(): Promise<void>;
	total: number | null;
	sharedReadStatus: 'authorized' | 'group-listed' | 'unverified' | null;
};
const Context = React.createContext<Store | null>(null);
export function BankAccountsProvider({ children }: React.PropsWithChildren) {
	const session = useSession();
	const scope = useCategoryScope();
	const [state, setState] = React.useState({ active: empty(), archived: empty() });
	const [stateIdentity, setStateIdentity] = React.useState<string | null>(null);
	const watcherReady = React.useRef<string | null>(null);
	const [mandatoryRevision, advanceMandatoryRevision] = React.useReducer(value => value + 1, 0);
	const [ledgerRevision, invalidateLedger] = React.useReducer(value => value + 1, 0);
	const current = React.useRef(state);
	current.current = state;
	const generation = React.useRef(0),
		running = React.useRef(new Map<string, Promise<void>>());
	const identity = scope ? `${scope.uid}:${scope.kind}:${scope.id}` : null;
	const identityRef = React.useRef(identity);
	identityRef.current = identity;
	const load = React.useCallback(
		async (status: 'active' | 'archived', more = false) => {
			if (!scope) return;
			const requestKey = identity + ':' + status;
			if (running.current.has(requestKey)) return running.current.get(requestKey)!;
			const version = generation.current,
				owner = identity;
			const promise = (async () => {
				const before = current.current[status];
				if (more && before.complete) return;
				setState((value) => ({ ...value, [status]: { ...value[status], loading: true, error: null } }));
				try {
					const owners = scope.owners;
					const pages = owners ? await Promise.all(owners.flatMap(owner => {
						const cursor = more ? before.owners?.[owner.id] : undefined;
						if (more && (!cursor || !(cursor.nextNew || cursor.nextLegacy || cursor.nextBound))) return [];
						return [readAccountPage(ownerBankScope(scope, owner.id), status, cursor).then(page => ({
							...page, ownerId: owner.id, items: page.items.map(bank => ({
								...bank, id: scopedRecordId(owner.id, bank.id),
								...(bank.legacyBankId ? { legacyBankId: scopedRecordId(owner.id, bank.legacyBankId) } : {}),
								name: `${bank.name} · ${owner.name}`,
							})),
						}))];
					})) : [{ ...await readAccountPage(scope, status, more ? before : undefined), ownerId: scope.id }];
					if (generation.current !== version || identityRef.current !== owner) return;
					const items = [...(more ? before.items : []), ...pages.flatMap(page => page.items)];
					const linked = new Set(items.filter(item => item.source === 'new' && item.legacyBankId === item.id).map(item => item.id));
					setState((value) => ({
						...value,
						[status]: {
							items: [...new Map(items.filter(item => item.source !== 'legacy' || !linked.has(item.id)).map((item) => [item.source + ':' + item.id, item])).values()],
							loading: false,
							error: null,
							loaded: true,
							issues: (more ? before.issues : 0) + pages.reduce((count, page) => count + page.issues, 0),
							unavailable: (more && before.unavailable) || pages.some(page => page.unavailable),
							contextUnverified: (more && before.contextUnverified) || pages.some(page => page.contextUnverified),
							nextNew: owners ? null : pages[0].nextNew,
							nextLegacy: owners ? null : pages[0].nextLegacy,
							nextBound: owners ? null : pages[0].nextBound,
							owners: owners ? Object.fromEntries(pages.map(({ ownerId, nextNew, nextLegacy, nextBound }) => [ownerId, { nextNew, nextLegacy, nextBound }])) : undefined,
							complete: pages.every(page => !page.nextNew && !page.nextLegacy && !page.nextBound),
						},
					}));
				} catch (error) {
					if (generation.current === version && identityRef.current === owner)
						setState((value) => ({
							...value,
							[status]: { ...empty(), loading: false, error: errorMessage(error) },
						}));
				}
			})();
			running.current.set(requestKey, promise);
			try {
				await promise;
			} finally {
				if (running.current.get(requestKey) === promise) running.current.delete(requestKey);
			}
		},
		[identity],
	);
	React.useEffect(() => {
		generation.current++;
		running.current.clear();
		const initial = { active: empty(), archived: empty() };
		current.current = initial;
		setState(initial);
		setStateIdentity(identity);
		if (scope) void load('active');
	}, [identity]);
	const reload = React.useCallback(async () => {
		// A pre-commit page in flight cannot satisfy a post-commit refresh.
		const pending = running.current.get(identity + ':active');
		if (pending) await pending;
		await load('active');
		if (current.current.archived.loaded) {
			const archived = running.current.get(identity + ':archived');
			if (archived) await archived;
			await load('archived');
		}
	}, [load, identity]);
	const project = selectedFinancialProject();
	const ledgerOpen = financialLedgerAllowsWrites(project);
	const invalidateMandatoryTemplates = React.useCallback((origin: BankScope) => {
		if (scope === origin || (origin.uid === scope?.uid && origin.kind === scope.kind && origin.id === scope.id)) advanceMandatoryRevision();
	}, [scope]);
	const refreshAfterMovement = React.useCallback(async (origin: BankScope, forceServerRefresh = false) => {
		if (origin.uid !== scope?.uid || origin.kind !== scope.kind || origin.id !== scope.id) return;
		const owner = identity;
		// Investment confirmation must not depend on delivery of a listener event.
		if (identityRef.current !== owner || (!forceServerRefresh && watcherReady.current === owner)) return;
		await reload();
		if (identityRef.current === owner) invalidateLedger();
	}, [scope, identity, reload]);
	const canWrite = Boolean(scope && ledgerOpen && (canManagePersonalScope(scope) ||
		(session.context?.kind === 'group' && session.context.role === 'admin')));
	React.useEffect(() => {
		if (!scope || !usesCanonicalFinance(project)) return;
		let active = true;
		const client = getFirebaseClient();
		const watched = scope.owners?.map(owner => ownerBankScope(scope, owner.id)) ?? [scope];
		const stops = watched.map(target => watchMovementChanges(client, target, initial => {
			if (initial) {
				if (!scope.owners) watcherReady.current = identity;
				return;
			}
			void reload().then(() => { if (active) invalidateLedger(); });
		}));
		return () => { active = false; watcherReady.current = null; stops.forEach(stop => stop()); };
	}, [scope, project, identity, reload]);
	const visible = stateIdentity === identity ? state : { active: empty(), archived: empty() };
	let total: number | null = null;
	if (
		visible.active.loaded &&
		!visible.active.loading &&
		!visible.active.error &&
		visible.active.complete &&
		!visible.active.issues &&
		!visible.active.unavailable &&
		visible.active.items.every((item) => item.balanceInCents !== null)
	) {
		try {
			total = sumCents(visible.active.items.map((item) => item.balanceInCents!));
		} catch {
			total = null;
		}
	}
	return (
		<Context.Provider
			value={{
				scope,
				canWrite,
				ledgerRevision,
				mandatoryRevision, invalidateMandatoryTemplates, refreshAfterMovement,
				scopeError:
					session.contextError ||
					session.error ||
					(!session.user
						? 'Entre para acessar suas contas.'
						: !scope
							? 'Aguardando o contexto financeiro.'
							: null),
				...visible,
				load,
				reload,
				total,
				sharedReadStatus: session.context?.kind === 'personal' ? session.context.sharedReadStatus ?? null : null,
			}}
		>
			{children}
		</Context.Provider>
	);
}
export function useBankAccounts() {
	const value = React.useContext(Context);
	if (!value) throw Error('BankAccountsProvider missing');
	return value;
}
