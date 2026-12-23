import AsyncStorage from '@react-native-async-storage/async-storage';
import { MAX_EMAIL_LENGTH, normalizeEmailForAuth } from './loginSecurity';

const STORAGE_KEY = '@lumus/remembered-login-email';

/** The opt-in stores only the login identifier, never credentials or session state. */
export async function readRememberedLoginEmail(): Promise<string> {
	try {
		const value = await AsyncStorage.getItem(STORAGE_KEY);
		return value && value.length <= MAX_EMAIL_LENGTH && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : '';
	} catch {
		return '';
	}
}

export async function persistRememberedLoginEmail(email: string, remember: boolean): Promise<void> {
	// An unavailable local store must not prevent authentication.
	try {
		const normalized = normalizeEmailForAuth(email);
		if (remember && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
			await AsyncStorage.setItem(STORAGE_KEY, normalized);
		} else {
			await AsyncStorage.removeItem(STORAGE_KEY);
		}
	} catch {
		// Browser storage may be disabled or unavailable on a device.
	}
}
