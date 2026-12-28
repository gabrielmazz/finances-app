import FinancialReminderSync from '@/components/app/financial-reminder-sync';
import { AppUpdateModal } from '@/components/app/app-update';
import { AppUpdateProvider } from '@/contexts/AppUpdateContext';
import FeatureUnavailableNotice from '@/components/app/feature-unavailable';
import { AppBootstrapScreen } from '@/components/app/startup-status';
import { APP_ROUTE_PATHS } from '@/utils/navigation';
import { FontAwesome6, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import { hide } from 'expo-splash-screen';
import { Fragment, useEffect, useState, type ComponentProps, type PropsWithChildren } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';
import { WebNotifierAlertHost } from '@/components/uiverse/feedback/notifier-alert';
import NotifierBoundary from '@/components/uiverse/feedback/notifier-boundary';
import WebAppShell from '@/components/uiverse/navigation/web-app-shell';
import { PostSubmitBehaviorProvider } from '@/contexts/PostSubmitBehaviorContext';
import { RouteVisibilityProvider, useRouteVisibility } from '@/contexts/RouteVisibilityContext';
import { ThemeProvider, useAppTheme } from '@/contexts/ThemeContext';
import { ValueVisibilityProvider } from '@/contexts/ValueVisibilityContext';
import { SessionProvider } from '@/contexts/SessionContext';
import { BankAccountsProvider } from '@/contexts/BankAccountsContext';
import { useSession } from '@/hooks/useSession';

import { APP_ROUTE_GUARD_ENTRIES, isAppRouteAllowed } from '@/utils/appRouteGuards';

const stackRoutes = Platform.OS === 'web'
	? APP_ROUTE_GUARD_ENTRIES
	: APP_ROUTE_GUARD_ENTRIES.filter(entry => entry.isActivePlatform);
type BootstrapProps = { fontsPending: boolean; retry: () => void };

function PrivateScreen({ children }: PropsWithChildren) {
	const { user, context } = useSession();
	const scopeKey = context?.kind === 'group' ? `group:${context.groupId}` : 'personal';
	return <Fragment key={`${user?.uid ?? ''}:${scopeKey}`}>{children}</Fragment>;
}

const layoutScreen: NonNullable<ComponentProps<typeof Stack>['screenLayout']> = ({ children, route }) => {
	const isEntry = route.name === 'index' || stackRoutes.some(entry => entry.isLogin && entry.name === route.name);
	return isEntry ? <>{children}</> : <PrivateScreen>{children}</PrivateScreen>;
};

const PresentationStack = ({ fontsPending, retry }: BootstrapProps) => {
	const pathname = usePathname();
	const showWorkspace = pathname !== APP_ROUTE_PATHS.login && pathname !== '/';
	const { isLoadingTheme } = useAppTheme();
	const { initializing, user, error, context, contextError, contextNotice } = useSession();
	const { isLoadingRouteVisibility, isRouteVisible } = useRouteVisibility();
	const message = contextError || error || contextNotice || (context?.kind === 'group'
		? context.role === 'member' ? 'Conta compartilhada · somente consulta' : 'Conta compartilhada'
		: null);
	if (fontsPending || isLoadingTheme || isLoadingRouteVisibility || initializing) return <AppBootstrapScreen retry={retry} />;
	return (
		<View className="flex-1" onLayout={hide}>
			{showWorkspace && message && (
                <SafeAreaView edges={['top']} className="bg-background-0">
                    <FeatureUnavailableNotice showWorkspace message={message} />
                </SafeAreaView>
            )}
			<WebAppShell showWorkspace={showWorkspace}>
				<Stack screenOptions={{ headerShown: false }} screenLayout={layoutScreen}>
					<Stack.Screen name="index" />
					{stackRoutes.map((entry) => (
						<Stack.Protected key={entry.name} guard={isAppRouteAllowed(entry, isRouteVisible, !!user)}>
							<Stack.Screen name={entry.name} />
						</Stack.Protected>
					))}
				</Stack>
			</WebAppShell>
			{/* Root-level prompt survives navigation and is available on every initialized screen. */}
			<AppUpdateModal />
		</View>
	);
};

const LayoutWithTheme = (bootstrap: BootstrapProps) => {
	const { themeMode } = useAppTheme();

	return (
		<GestureHandlerRootView className="flex-1">
			<GluestackUIProvider mode={themeMode}>
				<NotifierBoundary>
					<WebNotifierAlertHost />
					<AppUpdateProvider><PresentationStack {...bootstrap} /></AppUpdateProvider>
				</NotifierBoundary>
			</GluestackUIProvider>
		</GestureHandlerRootView>
	);
};

function AppProviders({ retry }: { retry: () => void }) {
	// [[Gerenciamento de Tags]]: category glyphs need their font families ready before any screen renders.
	const [iconFontsLoaded, iconFontsError] = useFonts({
		...Ionicons.font,
		...MaterialCommunityIcons.font,
		...FontAwesome6.font,
	});
	useEffect(() => {
		if (iconFontsError) console.warn('[Lumus] startup: icon-fonts-unavailable');
	}, [iconFontsError]);

	return (
		<ThemeProvider>
			<ValueVisibilityProvider>
				<PostSubmitBehaviorProvider>
					<RouteVisibilityProvider>
						<SessionProvider>
							<BankAccountsProvider>
								<FinancialReminderSync />
								<LayoutWithTheme fontsPending={!iconFontsLoaded && !iconFontsError} retry={retry} />
							</BankAccountsProvider>
						</SessionProvider>
					</RouteVisibilityProvider>
				</PostSubmitBehaviorProvider>
			</ValueVisibilityProvider>
		</ThemeProvider>
	);
}

export default function AppRoot() {
	const [attempt, setAttempt] = useState(0);
	return <AppProviders key={attempt} retry={() => setAttempt(value => value + 1)} />;
}
