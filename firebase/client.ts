import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { Platform } from 'react-native';
import { createAuthPersistence } from './authPersistence';
import { readFirebaseConfig } from './config';

function getEmulatorHost() {
	if (process.env.EXPO_PUBLIC_FIREBASE_MODE !== 'emulator') return undefined;
	const configuredHost = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST;
	if (Platform.OS === 'web' && typeof window !== 'undefined') {
		const browserHost = window.location.hostname;
		if (browserHost === 'localhost' || browserHost === '127.0.0.1') return '127.0.0.1';
		return configuredHost || browserHost;
	}
	return configuredHost;
}

function createClient() {
	const config = readFirebaseConfig({
		mode: process.env.EXPO_PUBLIC_FIREBASE_MODE,
		host: getEmulatorHost(),
		apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
	});
	const app = getApps().find((app) => app.name === '[DEFAULT]') || initializeApp(config.options);
	if (app.options.projectId !== config.options.projectId) throw new Error('config/project-mismatch');
	const auth = initializeAuth(app, { persistence: createAuthPersistence() });
	const db = getFirestore(app);
	if(config.mode==='emulator'){
		connectAuthEmulator(auth, `http://${config.host}:${config.authPort}`, { disableWarnings: true });
		connectFirestoreEmulator(db, config.host, config.firestorePort);
	}
	return { auth, db };
}

let client: ReturnType<typeof createClient> | undefined;
export function getFirebaseClient() {
	return (client ??= createClient());
}
