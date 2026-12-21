import { browserLocalPersistence } from 'firebase/auth';

export function createAuthPersistence() {
	return browserLocalPersistence;
}
