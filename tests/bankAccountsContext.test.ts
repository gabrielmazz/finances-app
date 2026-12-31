jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'));
jest.mock('../hooks/useSession', () => ({ useSession: () => mockSession }));
jest.mock('../firebase/client', () => ({ getFirebaseClient: () => ({ db: { app: { options: { projectId: 'demo-lumus-foundation' } } } }) }));
jest.mock('../firebase/movements', () => ({ watchMovementChanges: jest.fn() }));
jest.mock('../firebase/banks', () => ({ readBank: jest.fn(), readBankPage: jest.fn(), readBoundLegacyBankPage: jest.fn() }));
import React, { act } from 'react';
import { createRoot } from 'test-renderer';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { BankAccountsProvider, useBankAccounts } from '../contexts/BankAccountsContext';
import { readBank, readBankPage, readBoundLegacyBankPage } from '../firebase/banks';
import { watchMovementChanges } from '../firebase/movements';
const mockSession = {
	user: { uid: 'owner' },
	context: { kind: 'personal' },
	contextError: null,
	error: null,
};
const empty = { banks: [], nextCursor: null, issues: 0 };
let latest: ReturnType<typeof useBankAccounts>;
function Consumer() {
	latest = useBankAccounts();
	return null;
}
const tree = () => React.createElement(BankAccountsProvider, null, React.createElement(Consumer));
const bank = (id: string, amount: number | null) => ({
	id,
	source: 'new',
	scope: { kind: 'personal', id: 'owner', uid: 'owner' },
	name: id,
	institutionKey: 'bank',
	institutionName: 'Bank',
	accountType: 'checking',
	colorHex: null,
	balanceInCents: amount,
	openingDate: '2025-01-01',
	status: 'active',
	revision: 0,
	issue: null,
});
beforeEach(() => {
	mockSession.user = { uid: 'owner' };
	(watchMovementChanges as jest.Mock).mockReset().mockImplementation(() => () => undefined);
	(readBankPage as jest.Mock).mockReset();
	(readBank as jest.Mock).mockReset().mockRejectedValue(Error('banks/not-found'));
	(readBoundLegacyBankPage as jest.Mock).mockReset().mockResolvedValue(empty);
});
test('post-commit refresh cannot reuse a page already in flight before the commit', async () => {
	let resolveOld!: (value: unknown) => void;
	const old = new Promise((resolve) => {
		resolveOld = resolve;
	});
	let calls = 0;
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) =>
		source !== 'new'
			? Promise.resolve(empty)
			: ++calls === 1
				? old
				: Promise.resolve({ ...empty, banks: [bank('persisted', 150000)] }),
	);
	const renderer = createRoot();
	await act(async () => {
		renderer.render(tree());
	});
	let refresh: Promise<void>;
	await act(async () => {
		refresh = latest.reload();
		resolveOld(empty);
		await refresh;
	});
	expect(calls).toBe(2);
	expect(latest.total).toBe(150000);
	expect(latest.active.items.map((item) => item.id)).toEqual(['persisted']);
	await act(() => renderer.unmount());
});
test('incomplete pages and unknown legacy balances never become a confirmed total', async () => {
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) =>
		Promise.resolve(
			source === 'new' ? { ...empty, banks: [bank('page1', 150000)], nextCursor: 'page1' } : empty,
		),
	);
	const renderer = createRoot();
	await act(() => renderer.render(tree()));
	expect(latest.total).toBeNull();
	(readBankPage as jest.Mock).mockResolvedValue({ ...empty, banks: [bank('legacy', null)] });
	await act(async () => {
		await latest.reload();
	});
	expect(latest.total).toBeNull();
	await act(() => renderer.unmount());
});
test('a verified reference replaces its legacy listing without merging unrelated equal IDs', async () => {
	const legacy = { ...bank('same-id', null), source: 'legacy' };
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) => Promise.resolve({ ...empty,
		banks: source === 'new' ? [{ ...bank('same-id', 100), legacyBankId: 'same-id' }] : [legacy] }));
	const renderer = createRoot();
	await act(() => renderer.render(tree()));
	expect(latest.active.items).toHaveLength(1);
	expect(latest.active.items[0].source).toBe('new');
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) => Promise.resolve({ ...empty,
		banks: source === 'new' ? [bank('same-id', 100)] : [legacy] }));
	await act(async () => latest.reload());
	expect(latest.active.items).toHaveLength(2);
	await act(() => renderer.unmount());
});
test('logout hides the previous context immediately and discards late page responses', async () => {
	let resolvePage!: (value: unknown) => void;
	const pending = new Promise((resolve) => {
		resolvePage = resolve;
	});
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) =>
		source === 'new' ? pending : Promise.resolve(empty),
	);
	const renderer = createRoot();
	await act(() => renderer.render(tree()));
	mockSession.user = null as any;
	await act(() => renderer.render(tree()));
	expect(latest.scope).toBeNull();
	expect(latest.active.items).toEqual([]);
	await act(async () => {
		resolvePage({ ...empty, banks: [bank('private', 150000)] });
		await pending;
	});
	expect(latest.active.items).toEqual([]);
	expect(latest.total).toBeNull();
	await act(() => renderer.unmount());
});
test('a denied refresh clears previously displayed accounts', async () => {
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) => Promise.resolve({ ...empty,
		banks: source === 'new' ? [bank('protected', 100)] : [] }));
	const renderer = createRoot();
	await act(async () => renderer.render(tree()));
	expect(latest.active.items).toHaveLength(1);
	(readBankPage as jest.Mock).mockRejectedValue(Object.assign(Error('denied'), { code: 'permission-denied' }));
	await act(async () => latest.reload());
	expect(latest.active.items).toEqual([]);
	expect(latest.total).toBeNull();
	await act(() => renderer.unmount());
});

test('investment refresh reads the committed balance even when the movement watcher is initialized but delayed', async () => {
	const previousMode = process.env.EXPO_PUBLIC_FIREBASE_MODE;
	process.env.EXPO_PUBLIC_FIREBASE_MODE = 'production';
	let committed = false;
	(watchMovementChanges as jest.Mock).mockImplementation((_client, _scope, onChange) => {
		onChange(true);
		return () => undefined;
	});
	(readBankPage as jest.Mock).mockImplementation((_client, _scope, source) => Promise.resolve({ ...empty,
		banks: source === 'new' ? [bank('bank', committed ? 258499 : 300000)] : [] }));
	const renderer = createRoot();
	try {
		await act(async () => renderer.render(tree()));
		expect(watchMovementChanges).toHaveBeenCalled();
		expect(latest.total).toBe(300000);
		committed = true;
		// The listener has not delivered the movement yet.
		await act(async () => latest.refreshAfterMovement(latest.scope!, true));
		expect(latest.total).toBe(258499);
		expect(latest.active.items[0].balanceInCents).toBe(258499);
	} finally {
		await act(() => renderer.unmount());
		if (previousMode === undefined) delete process.env.EXPO_PUBLIC_FIREBASE_MODE;
		else process.env.EXPO_PUBLIC_FIREBASE_MODE = previousMode;
	}
});
