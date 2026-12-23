import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRememberedLoginEmail } from '@/hooks/useRememberedLoginEmail';
import { persistRememberedLoginEmail, readRememberedLoginEmail } from '@/utils/rememberedLogin';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let latest: ReturnType<typeof useRememberedLoginEmail>;
function Consumer() {
	latest = useRememberedLoginEmail();
	return null;
}
const tree = () => React.createElement(Consumer);
beforeEach(async () => {
	await AsyncStorage.clear();
	jest.clearAllMocks();
});
test('stores only the explicit email choice after successful login and restores it on remount', async () => {
	const first = createRoot();
	await act(async () => first.render(tree()));
	expect(latest.email).toBe('');
	expect(latest.rememberEmail).toBe(false);
	await act(async () => latest.changeEmail('  Person@lumus.test  '));
	await act(async () => latest.changeRememberEmail(true));
	expect(AsyncStorage.setItem).not.toHaveBeenCalled();
	await act(async () => latest.onLoginSuccess(latest.email));
	expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
	expect(AsyncStorage.setItem).toHaveBeenCalledWith('@lumus/remembered-login-email', 'person@lumus.test');
	await act(async () => first.unmount());
	const second = createRoot();
	await act(async () => second.render(tree()));
	expect(latest.email).toBe('person@lumus.test');
	expect(latest.rememberEmail).toBe(true);
	await act(async () => latest.changeRememberEmail(false));
	expect(await readRememberedLoginEmail()).toBe('');
	await act(async () => second.unmount());
});
test('non-opted-in login never stores its email', async () => {
	const root = createRoot();
	await act(async () => root.render(tree()));
	await act(async () => latest.changeEmail('private@lumus.test'));
	await act(async () => latest.onLoginSuccess(latest.email));
	expect(AsyncStorage.setItem).not.toHaveBeenCalled();
	expect(await readRememberedLoginEmail()).toBe('');
	await act(async () => root.unmount());
});
test('late storage response never overwrites a typed email', async () => {
	let resolve!: (value: string) => void;
	(AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise<string>(resolveValue => { resolve = resolveValue; }));
	const root = createRoot();
	await act(async () => root.render(tree()));
	await act(async () => latest.changeEmail('new@lumus.test'));
	await act(async () => resolve('old@lumus.test'));
	expect(latest.email).toBe('new@lumus.test');
	expect(latest.rememberEmail).toBe(false);
	await act(async () => root.unmount());
});
test('local storage unavailable is nonfatal and invalid data is never restored', async () => {
	(AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('unavailable'));
	await expect(readRememberedLoginEmail()).resolves.toBe('');
	(AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('unavailable'));
	await expect(persistRememberedLoginEmail('person@lumus.test', true)).resolves.toBeUndefined();
	(AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('invalid-value');
	await expect(readRememberedLoginEmail()).resolves.toBe('');
});
