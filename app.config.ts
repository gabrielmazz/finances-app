import type { ConfigContext, ExpoConfig } from 'expo/config';
import appJson from './app.json';
import release from './public/lumus-release.json';

export default ({ config }: ConfigContext): ExpoConfig => {
	const app = { ...config, ...(appJson.expo as ExpoConfig) };
	if (release.version !== app.version || !Number.isSafeInteger(release.revision) || release.revision < 0) throw new Error('A revisão não corresponde à versão nativa. Use npm run version:set.');
	const mode = process.env.EXPO_PUBLIC_FIREBASE_MODE;
	if (!['emulator', 'staging', 'production'].includes(mode ?? ''))
		throw new Error('Defina EXPO_PUBLIC_FIREBASE_MODE como emulator, staging ou production antes de iniciar ou exportar o app.');
	const homologation = process.env.LUMUS_HOMOLOGATION === '1';
	const updateChannel = process.env.EXPO_UPDATE_CHANNEL ?? 'preview';
	if (homologation && mode !== 'production') throw new Error('O build de homologação exige o Firebase oficial.');
	const suffix = homologation ? '.homologacao' : mode === 'emulator' ? '.emulador' : mode === 'staging' ? '.hml' : '';
	return {
		...app,
		name: mode === 'staging' ? 'Lumus Finanças HML' : app.name,
		runtimeVersion: { policy: 'appVersion' },
		extra: { ...app.extra, lumusRelease: release },
		updates: {
			...app.updates,
			enabled: mode !== 'emulator',
			url: `https://u.expo.dev/${appJson.expo.extra.eas.projectId}`,
			// Future binaries let the application UI check and apply updates. Existing
			// 2.0.2 installations keep their baked-in ON_LOAD behavior.
			checkAutomatically: 'NEVER',
			...(!process.env.EAS_BUILD_PROFILE && {
				requestHeaders: { ...app.updates?.requestHeaders, 'expo-channel-name': updateChannel },
			}),
		},
		android: { ...app.android, package: appJson.expo.android.package + suffix },
		plugins: [...(app.plugins ?? []), ['./plugins/with-android-startup.cjs', { emulator: mode === 'emulator' }]],
	};
};
