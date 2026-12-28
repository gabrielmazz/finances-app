import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clampEmailInput } from '@/utils/loginSecurity';

const RETIRED_LOGIN_PREFERENCE_KEYS = [
	'@lumus/remembered-login-email',
	'@lumus/password-manager-enabled',
];

export function useLoginEmail() {
	const [email, setEmail] = useState('');

	useEffect(() => {
		// Clear values saved by the removed login controls.
		void Promise.all(RETIRED_LOGIN_PREFERENCE_KEYS.map(key => AsyncStorage.removeItem(key))).catch(() => undefined);
	}, []);

	const changeEmail = useCallback((value: string) => {
		setEmail(clampEmailInput(value));
	}, []);
	const clearEmail = useCallback(() => setEmail(''), []);

	return { email, changeEmail, clearEmail };
}
