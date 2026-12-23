import { useCallback, useEffect, useRef, useState } from 'react';
import { clampEmailInput } from '@/utils/loginSecurity';
import { persistRememberedLoginEmail, readRememberedLoginEmail } from '@/utils/rememberedLogin';

export function useRememberedLoginEmail() {
	const [email, setEmail] = useState('');
	const [rememberEmail, setRememberEmail] = useState(false);
	const interacted = useRef(false);
	const pendingStorage = useRef<Promise<void>>(Promise.resolve());

	useEffect(() => {
		let active = true;
		void readRememberedLoginEmail().then(savedEmail => {
			if (active && !interacted.current && savedEmail) {
				setEmail(savedEmail);
				setRememberEmail(true);
			}
		});
		return () => { active = false; };
	}, []);

	const queueStorage = useCallback((value: string, remember: boolean) => {
		pendingStorage.current = pendingStorage.current.then(() => persistRememberedLoginEmail(value, remember));
		return pendingStorage.current;
	}, []);

	const changeEmail = useCallback((value: string) => {
		interacted.current = true;
		setEmail(clampEmailInput(value));
	}, []);

	const changeRememberEmail = useCallback((checked: boolean) => {
		interacted.current = true;
		setRememberEmail(checked);
		// Turning the option off forgets immediately, even if the next login fails.
		if (!checked) void queueStorage('', false);
	}, [queueStorage]);

	const onLoginSuccess = useCallback((value: string) => queueStorage(value, rememberEmail), [queueStorage, rememberEmail]);

	return { email, changeEmail, rememberEmail, changeRememberEmail, onLoginSuccess };
}
