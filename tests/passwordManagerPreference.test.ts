import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePasswordManagerPreference } from '@/hooks/usePasswordManagerPreference';
import { credentialAutofillHints, readPasswordManagerPreference, writePasswordManagerPreference } from '@/utils/passwordManagerPreference';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let latest: ReturnType<typeof usePasswordManagerPreference>;
function Consumer() {
	latest = usePasswordManagerPreference();
	return null;
}
const tree = () => React.createElement(Consumer);
beforeEach(async () => {
	await AsyncStorage.clear();
	jest.clearAllMocks();
});

test('password manager preference stores only a positive boolean marker and is opt-in', async () => {
	const root = createRoot();
	await act(async () => root.render(tree()));
	expect(latest.enabled).toBe(false);
	expect(AsyncStorage.setItem).not.toHaveBeenCalled();
	await act(async () => latest.changeEnabled(true));
	expect(AsyncStorage.setItem).toHaveBeenCalledTimes(1);
	expect(AsyncStorage.setItem).toHaveBeenCalledWith('@lumus/password-manager-enabled', 'enabled');
	await act(async () => root.unmount());

	const reopened = createRoot();
	await act(async () => reopened.render(tree()));
	expect(latest.enabled).toBe(true);
	await act(async () => latest.changeEnabled(false));
	expect(await readPasswordManagerPreference()).toBe(false);
	await act(async () => reopened.unmount());
});
test('late preference read cannot override user choice; storage failures are nonfatal', async () => {
	let resolve!: (value: string) => void;
	(AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => new Promise<string>(r => { resolve = r; }));
	const root = createRoot();
	await act(async () => root.render(tree()));
	await act(async () => latest.changeEnabled(false));
	await act(async () => resolve('enabled'));
	expect(latest.enabled).toBe(false);
	(AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(Error('unavailable'));
	await expect(writePasswordManagerPreference(true)).resolves.toBeUndefined();
	(AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(Error('unavailable'));
	await expect(readPasswordManagerPreference()).resolves.toBe(false);
	await act(async () => root.unmount());
});
test('native hints delegate only opted-in login credentials to the Android/iOS manager', () => {
	expect(credentialAutofillHints('android', 'login', false)).toEqual({
		email: { autoComplete: 'off', textContentType: undefined, importantForAutofill: 'no' },
		password: { autoComplete: 'off', textContentType: undefined, importantForAutofill: 'no' },
	});
	expect(credentialAutofillHints('android', 'login', true)).toEqual({
		email: { autoComplete: 'username', textContentType: undefined, importantForAutofill: 'yes' },
		password: { autoComplete: 'current-password', textContentType: undefined, importantForAutofill: 'yes' },
	});
	expect(credentialAutofillHints('ios', 'login', false).password.textContentType).toBe('none');
	expect(credentialAutofillHints('ios', 'login', true).password.textContentType).toBe('password');
	expect(credentialAutofillHints('ios', 'login', true).email.textContentType).toBe('username');
	expect(credentialAutofillHints('ios', 'login', true).password.autoComplete).toBeUndefined();
});
test('web uses conventional credential hints; register/reset modes keep their purpose regardless of preference', () => {
	expect(credentialAutofillHints('web', 'login', false).password.autoComplete).toBe('off');
	expect(credentialAutofillHints('web', 'login', true).password.autoComplete).toBe('current-password');
	expect(credentialAutofillHints('web', 'login', true).email.autoComplete).toBe('username');
	for (const enabled of [false, true]) {
		expect(credentialAutofillHints('web', 'register', enabled).password.autoComplete).toBe('new-password');
		expect(credentialAutofillHints('android', 'reset', enabled).email.autoComplete).toBe('email');
		expect(credentialAutofillHints('ios', 'reset', enabled).password.textContentType).toBe('none');
	}
});
