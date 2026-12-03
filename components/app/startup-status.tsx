import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hide } from 'expo-splash-screen';
import type { ErrorBoundaryProps } from 'expo-router';

const STARTUP_WAIT_MS = 15_000;

function StartupStatus({ message, retry }: { message: string; retry?: () => void }) {
	return (
		<SafeAreaView className="flex-1 bg-white dark:bg-slate-950">
			<View className="flex-1 items-center justify-center gap-4 px-6" onLayout={hide}>
				{!retry && <ActivityIndicator size="large" />}
				<Text className="text-center text-base text-slate-900 dark:text-slate-100" accessibilityLiveRegion="polite">
					{message}
				</Text>
				{retry && (
					<Pressable
						accessibilityRole="button"
						onPress={retry}
						className="min-h-touch justify-center rounded-control bg-lumus-accent px-5 web:focus-visible:ring-2 web:focus-visible:ring-lumus-focus"
					>
						<Text className="font-semibold text-lumus-on-accent">Tentar novamente</Text>
					</Pressable>
				)}
			</View>
		</SafeAreaView>
	);
}

export function AppBootstrapScreen({ retry }: { retry: () => void }) {
	const [timedOut, setTimedOut] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setTimedOut(true), STARTUP_WAIT_MS);
		return () => clearTimeout(timer);
	}, []);

	return timedOut
		? <StartupStatus message="O Lumus está demorando para iniciar. Confira sua conexão e tente novamente." retry={retry} />
		: <StartupStatus message="Iniciando Lumus Finanças…" />;
}

export function AppRouteError({ retry }: ErrorBoundaryProps) {
	return <StartupStatus message="Não foi possível abrir esta tela do Lumus." retry={() => { void retry(); }} />;
}
