import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { login, register, requestPasswordReset } from '@/application/account';
import { errorMessage } from '@/application/errors';
import { getFirebaseClient } from '@/firebase/client';
import { validateProfileName } from '@/domain/profile';
import { useSession } from './useSession';
import { navigateToHomeDashboard } from '@/utils/navigation';

export type AccountAccessMode = 'login' | 'register' | 'reset';
type Options = {
	email: string;
	password: string;
	setPassword(value: string): void;
	onLoginSuccess(email: string): Promise<void>;
	setEmailError(value: string | null): void;
	setPasswordError(value: string | null): void;
	focusField(field: 'name' | 'email' | 'password'): void;
};
export function useAccountAccess(options: Options) {
	const [mode, setMode] = useState<AccountAccessMode>('login');
	const [name, setName] = useState('');
	const [nameError, setNameError] = useState<string | null>(null);
	const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isResetSent, setIsResetSent] = useState(false);
	const pending = useRef(false);
	const session = useSession();
	const focused = useIsFocused();
	const uid = session.user?.uid;
	useEffect(() => {
		if (focused && uid && !isSubmitting) navigateToHomeDashboard();
	}, [focused, uid, isSubmitting]);
	const changeMode = (next: AccountAccessMode) => {
		if (pending.current) return;
		setMode(next);
		options.setPassword('');
		options.setEmailError(null);
		options.setPasswordError(null);
		setNameError(null);
		setFeedback(null);
		setIsResetSent(false);
	};
	const submit = async (credentials?: { email: string; password: string }) => {
		if (pending.current || isResetSent) return;
		const email = (credentials?.email ?? options.email).trim();
		const password = credentials?.password ?? options.password;
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
			options.setEmailError('Informe um email válido.');
			options.focusField('email');
			return;
		}
		if (mode === 'register') {
			const invalid = validateProfileName(name);
			setNameError(invalid);
			if (invalid) {
				options.focusField('name');
				return;
			}
		}
		if (mode !== 'reset' && (!password || (mode === 'register' && password.length < 8))) {
			options.setPasswordError(
				mode === 'register' ? 'Use pelo menos 8 caracteres na senha.' : 'Informe sua senha.',
			);
			options.focusField('password');
			return;
		}
		pending.current = true;
		setIsSubmitting(true);
		setFeedback(null);
		try {
			const client = getFirebaseClient();
			if (mode === 'reset') {
				await requestPasswordReset(client, email);
				setIsResetSent(true);
				setFeedback({
					type: 'success',
					message: 'Se houver uma conta com este email, você receberá um link para redefinir a senha.',
				});
			} else {
				if (mode === 'register') await register(client, name, email, password);
				else {
					await login(client, email, password);
					await options.onLoginSuccess(email);
				}
				options.setPassword('');
				if (mode === 'register') await session.reload();
			}
		} catch (error) {
			setFeedback({ type: 'error', message: errorMessage(error) });
		} finally {
			pending.current = false;
			setIsSubmitting(false);
		}
	};
	return {
		mode,
		changeMode,
		name,
		setName,
		nameError,
		setNameError,
		feedback: feedback ?? (session.error ? { type: 'error' as const, message: session.error } : null),
		isSubmitting,
		isResetSent,
		submit,
	};
}
