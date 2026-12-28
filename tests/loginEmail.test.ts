import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLoginEmail } from '@/hooks/useLoginEmail';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let latest: ReturnType<typeof useLoginEmail>;
function Consumer() {
	latest = useLoginEmail();
	return null;
}
const tree = () => React.createElement(Consumer);

beforeEach(async () => {
	await AsyncStorage.clear();
	jest.clearAllMocks();
});

test('email stays in memory and removes values from the retired login preferences', async () => {
	await AsyncStorage.setItem('@lumus/remembered-login-email', 'old@lumus.test');
	await AsyncStorage.setItem('@lumus/password-manager-enabled', 'enabled');
	jest.clearAllMocks();

	const root = createRoot();
	await act(async () => root.render(tree()));
	expect(latest.email).toBe('');
	expect(await AsyncStorage.getItem('@lumus/remembered-login-email')).toBeNull();
	expect(await AsyncStorage.getItem('@lumus/password-manager-enabled')).toBeNull();

	await act(async () => latest.changeEmail('person@lumus.test'));
	expect(latest.email).toBe('person@lumus.test');
	expect(AsyncStorage.setItem).not.toHaveBeenCalled();
	await act(async () => latest.clearEmail());
	expect(latest.email).toBe('');
	await act(async () => root.unmount());

	const reopened = createRoot();
	await act(async () => reopened.render(tree()));
	expect(latest.email).toBe('');
	await act(async () => reopened.unmount());
});
