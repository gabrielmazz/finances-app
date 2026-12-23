import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@lumus/password-manager-enabled';

/**
 * Preference only: the OS/browser credential manager handles secrets itself.
 * This module must never read, accept, or write an account password.
 */
export async function readPasswordManagerPreference(): Promise<boolean> {
	try {
		return (await AsyncStorage.getItem(STORAGE_KEY)) === 'enabled';
	} catch {
		return false;
	}
}

export async function writePasswordManagerPreference(enabled: boolean): Promise<void> {
	try {
		if (enabled) await AsyncStorage.setItem(STORAGE_KEY, 'enabled');
		else await AsyncStorage.removeItem(STORAGE_KEY);
	} catch {
		// Storage restrictions must not block a login.
	}
}

type AccessMode = 'login' | 'register' | 'reset';

/** iOS uses textContentType; Android and Web use their platform autocomplete hints. */
export function credentialAutofillHints(platform: string, mode: AccessMode, enabled: boolean) {
	const emailHint = mode === 'login' ? (enabled ? 'username' : 'off') : 'email';
	const passwordHint = mode === 'register' ? 'new-password' : mode === 'login' && enabled ? 'current-password' : 'off';
	const emailTextContentType = emailHint === 'off' ? 'none' : emailHint === 'username' ? 'username' : 'emailAddress';
	const passwordTextContentType = passwordHint === 'off' ? 'none' : passwordHint === 'new-password' ? 'newPassword' : 'password';
	return {
		email: {
			autoComplete: platform === 'ios' ? undefined : emailHint,
			textContentType: platform === 'ios' ? emailTextContentType : undefined,
			importantForAutofill: platform === 'android' ? (emailHint === 'off' ? 'no' : 'yes') : undefined,
		},
		password: {
			autoComplete: platform === 'ios' ? undefined : passwordHint,
			textContentType: platform === 'ios' ? passwordTextContentType : undefined,
			importantForAutofill: platform === 'android' ? (passwordHint === 'off' ? 'no' : 'yes') : undefined,
		},
	} as const;
}
