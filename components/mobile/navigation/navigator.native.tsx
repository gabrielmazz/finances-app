import React from 'react';
import { useLocalSearchParams, usePathname } from 'expo-router';
import {
	ArrowLeftRight,
	BanknoteArrowDown,
	BanknoteArrowUp,
	BarChart3,
	CircleMinus,
	CirclePlus,
	ClipboardList,
	Grid2X2,
	Home,
	Landmark,
	LogOut,
	NotebookPen,
	PiggyBank,
	Settings2,
	Sparkles,
	TrendingUp,
	UserRound,
	type LucideIcon,
} from 'lucide-react-native';
import { BackHandler, Pressable, View } from 'react-native';

import { Menu as GluestackMenu, MenuItem, MenuItemLabel } from '@/components/ui/menu';
import { Text } from '@/components/ui/text';
import { useAppTheme } from '@/contexts/ThemeContext';
import { type RouteVisibilityKey, useRouteVisibility } from '@/contexts/RouteVisibilityContext';
import { LUMUS_NAVIGATION_CLASS_NAMES } from '@/design-system/tokens';
import { cn } from '@/lib/utils';
import {
	APP_ROUTE_PATHS,
	HOME_TAB_INDEX,
	type AppRoutePath,
	type HomeTabIndex,
	navigateToHomeConfigurations,
	navigateToHomeDashboard,
	navigateToRoute,
	normalizeHomeTabIndex,
} from '@/utils/navigation';
import { useLogoutConfirmation } from '@/hooks/useLogoutConfirmation';
import { LogoutConfirmation } from '@/components/uiverse/navigation/logout-confirmation';

export type NavigatorProps = {
	defaultValue?: number;
	onHardwareBack?: () => boolean;
};

type RouteParams = Record<string, string | string[] | undefined>;

type NavigatorOption = {
	id: string;
	label: string;
	value?: number;
	icon: LucideIcon;
	visibilityKey?: RouteVisibilityKey;
	matchPaths?: AppRoutePath[];
	onSelect: () => void;
};

type NavigatorGroup = {
	label: string;
	value: number;
	icon: LucideIcon;
	options: NavigatorOption[];
};

type NavigatorPalette = {
	activeColor: string;
	activeSurface: string;
	inactiveColor: string;
	menuSurface: string;
	menuSurfaceStyle: {
		backgroundColor: string;
		borderWidth: number;
		borderRadius: number;
		shadowColor: string;
		shadowOpacity: number;
		shadowRadius: number;
		shadowOffset: { width: number; height: number };
		elevation: number;
	};
	menuItem: string;
	menuItemText: string;
	menuItemActive: string;
	menuIcon: string;
	menuIconActive: string;
};

const NAV_GROUPS: NavigatorGroup[] = [
	{
		label: 'Home',
		value: 0,
		icon: Home,
		options: [
			{
				id: 'home-start',
				visibilityKey: 'homeDashboard',
				label: 'Início',
				value: 0,
				icon: Home,
				matchPaths: [APP_ROUTE_PATHS.home],
				onSelect: () => navigateToHomeDashboard(),
			},
			{
				id: 'bank-movements',
				visibilityKey: 'bankMovements',
				label: 'Movimentos do banco',
				value: 0,
				icon: Landmark,
				matchPaths: [APP_ROUTE_PATHS.bankMovements],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.bankMovements),
			},
			{
				id: 'lumus-assistant',
				label: 'Lumus IA',
				value: 0,
				icon: Sparkles,
				visibilityKey: 'lumusAssistant',
				matchPaths: [APP_ROUTE_PATHS.lumusAssistant],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.lumusAssistant),
			},
			{
				id: 'category-analysis',
				visibilityKey: 'categoryAnalysis',
				label: 'Análise por Categoria',
				value: 0,
				icon: BarChart3,
				matchPaths: [APP_ROUTE_PATHS.categoryAnalysis],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.categoryAnalysis),
			},
			{
				id: 'financial-forecast',
				visibilityKey: 'financialForecast',
				label: 'Previsão Financeira',
				value: 0,
				icon: TrendingUp,
				matchPaths: [APP_ROUTE_PATHS.financialForecast],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.financialForecast),
			},
			{
				id: 'annotations',
				label: 'Anotações',
				value: 0,
				icon: NotebookPen,
				visibilityKey: 'annotations',
				matchPaths: [APP_ROUTE_PATHS.annotations],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.annotations),
			},
		],
	},
	{
		label: 'Controle',
		value: 1,
		icon: Grid2X2,
		options: [
			{
				id: 'register-expense',
				label: 'Registrar despesa',
				value: 1,
				icon: CircleMinus,
				visibilityKey: 'addRegisterExpenses',
				matchPaths: [APP_ROUTE_PATHS.addRegisterExpenses],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.addRegisterExpenses),
			},
			{
				id: 'register-gain',
				label: 'Registrar ganho',
				value: 1,
				icon: CirclePlus,
				visibilityKey: 'addRegisterGain',
				matchPaths: [APP_ROUTE_PATHS.addRegisterGain],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.addRegisterGain),
			},
			{
				id: 'monthly-balance',
				label: 'Saldo mensal',
				value: 1,
				icon: ClipboardList,
				visibilityKey: 'registerMonthlyBalance',
				matchPaths: [APP_ROUTE_PATHS.registerMonthlyBalance],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.registerMonthlyBalance),
			},
			{
				id: 'transfer',
				label: 'Transferência',
				value: 1,
				icon: ArrowLeftRight,
				visibilityKey: 'transferScreen',
				matchPaths: [APP_ROUTE_PATHS.transferScreen],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.transferScreen),
			},
			{
				id: 'register-rescue',
				label: 'Registrar saque',
				value: 1,
				icon: BanknoteArrowDown,
				visibilityKey: 'addRescue',
				matchPaths: [APP_ROUTE_PATHS.addRescue],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.addRescue),
			},
			{
				id: 'mandatory-expenses',
				label: 'Gastos obrigatórios',
				value: 1,
				icon: BanknoteArrowDown,
				visibilityKey: 'addMandatoryExpenses',
				matchPaths: [APP_ROUTE_PATHS.mandatoryExpenses, APP_ROUTE_PATHS.addMandatoryExpenses],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.mandatoryExpenses),
			},
			{
				id: 'mandatory-gains',
				label: 'Ganhos obrigatórios',
				value: 1,
				icon: BanknoteArrowUp,
				visibilityKey: 'addMandatoryGains',
				matchPaths: [APP_ROUTE_PATHS.mandatoryGains, APP_ROUTE_PATHS.addMandatoryGains],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.mandatoryGains),
			},
			{
				id: 'financial-list',
				label: 'Investimentos',
				value: 1,
				icon: PiggyBank,
				visibilityKey: 'addFinance',
				matchPaths: [APP_ROUTE_PATHS.financialList, APP_ROUTE_PATHS.addFinance],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.financialList),
			},
		],
	},
	{
		label: 'Config',
		value: 2,
		icon: Settings2,
		options: [
			{
				id: 'settings',
				label: 'Configurações',
				value: 2,
				icon: Settings2,
				matchPaths: [APP_ROUTE_PATHS.home],
				onSelect: () => navigateToHomeConfigurations(),
			},
			{
				id: 'profile',
				visibilityKey: 'profile',
				label: 'Meu perfil',
				value: 2,
				icon: UserRound,
				matchPaths: [APP_ROUTE_PATHS.profile, APP_ROUTE_PATHS.addUserRelation],
				onSelect: () => navigateToRoute(APP_ROUTE_PATHS.profile),
			},
			{
				id: 'logout',
				label: 'Sair',
				icon: LogOut,
				onSelect: () => {},
			},
		],
	},
];

const normalizeValue = (value?: number) => {
	if (typeof value !== 'number' || Number.isNaN(value)) {
		return 0;
	}

	return Math.min(Math.max(Math.trunc(value), 0), NAV_GROUPS.length - 1);
};

const getDefaultOption = (value: number, groups: NavigatorGroup[]) => {
	const selectedGroup = groups.find((item) => item.value === value) ?? groups[0];
	return selectedGroup?.options[0] ?? null;
};

const normalizePathname = (pathname?: string | null) => {
	if (!pathname) {
		return '/';
	}

	const normalized = pathname.replace(/\/+/g, '/').replace(/\/$/, '');
	return normalized.length > 0 ? normalized : '/';
};

const hasRouteParamValue = (value?: string | string[]) => {
	if (Array.isArray(value)) {
		return value.some((item) => typeof item === 'string' && item.trim().length > 0);
	}

	return typeof value === 'string' && value.trim().length > 0;
};

const getActiveRoute = (
	pathname: string,
	groups: NavigatorGroup[],
	defaultValue: number,
	tabParam?: string | string[],
) => {
	if (pathname === APP_ROUTE_PATHS.home) {
		const groupValue = normalizeHomeTabIndex(tabParam, normalizeValue(defaultValue) as HomeTabIndex);

		return {
			groupValue,
			optionId: getDefaultOption(groupValue, groups)?.id ?? null,
		};
	}

	for (const group of groups) {
		for (const option of group.options) {
			if (option.matchPaths?.some((matchPath) => normalizePathname(matchPath) === pathname)) {
				return {
					groupValue: group.value,
					optionId: option.id,
				};
			}
		}
	}

	return null;
};

export const Navigator: React.FC<NavigatorProps> = ({ defaultValue = 0, onHardwareBack }) => {
	const { isDarkMode } = useAppTheme();
	const { isRouteVisible } = useRouteVisibility();
	const pathname = usePathname();
	const routeParams = useLocalSearchParams() as RouteParams;
	const { requestLogout, isOpen, isLoggingOut, cancelLogout, confirmLogout } = useLogoutConfirmation();
	const normalizedDefault = React.useMemo(() => normalizeValue(defaultValue), [defaultValue]);
	const [openGroupValue, setOpenGroupValue] = React.useState<number | null>(null);
	const normalizedPathname = React.useMemo(() => normalizePathname(pathname), [pathname]);
	const mandatoryExpensesState = React.useMemo(() => {
		if (normalizedPathname !== APP_ROUTE_PATHS.addMandatoryExpenses) {
			return null;
		}

		return {
			label: hasRouteParamValue(routeParams.expenseId) ? 'Editar gasto obrigatório' : 'Registrar gasto obrigatório',
			onSelect: () => {},
		};
	}, [normalizedPathname, routeParams.expenseId]);
	const mandatoryGainsState = React.useMemo(() => {
		if (normalizedPathname !== APP_ROUTE_PATHS.addMandatoryGains) {
			return null;
		}

		return {
			label: hasRouteParamValue(routeParams.gainTemplateId)
				? 'Editar ganho obrigatório'
				: 'Registrar ganho obrigatório',
			onSelect: () => {},
		};
	}, [normalizedPathname, routeParams.gainTemplateId]);
	const financialListState = React.useMemo(() => {
		if (normalizedPathname !== APP_ROUTE_PATHS.addFinance) {
			return null;
		}

		return {
			label: 'Registrar investimento',
			onSelect: () => {},
		};
	}, [normalizedPathname]);
	// Mantém o estado ativo do navigator alinhado com a rota corrente, conforme o fluxo documentado em Arquitetura/Navegação.md, Arquitetura/Gerenciamento de Bancos.md e Arquitetura/Investimentos.md.
	const resolvedGroups = React.useMemo(
		() =>
			NAV_GROUPS.map((group) => {
				const optionsWithCurrentState = group.options.map((option) => {
					if (option.id === 'mandatory-expenses' && mandatoryExpensesState) {
						return { ...option, ...mandatoryExpensesState };
					}

					if (option.id === 'mandatory-gains' && mandatoryGainsState) {
						return { ...option, ...mandatoryGainsState };
					}

					if (option.id === 'financial-list' && financialListState) {
						return { ...option, ...financialListState };
					}

					return option;
				});

				return {
					...group,
					options: optionsWithCurrentState.filter(
						(option) => !option.visibilityKey || isRouteVisible(option.visibilityKey),
					),
				};
			}).filter(group => group.options.length > 0),
		[financialListState, isRouteVisible, mandatoryExpensesState, mandatoryGainsState],
	);
	const activeRoute = React.useMemo(
		() => getActiveRoute(normalizedPathname, resolvedGroups, normalizedDefault, routeParams.tab),
		[normalizedPathname, resolvedGroups, normalizedDefault, routeParams.tab],
	);
	const activeValue = activeRoute?.groupValue ?? normalizedDefault;
	const activeOptionId = activeRoute?.optionId ?? getDefaultOption(activeValue, resolvedGroups)?.id ?? null;
	const navigationItemWidth: `${number}%` = `${100 / resolvedGroups.length}%`;

	const palette = React.useMemo<NavigatorPalette>(
		() => ({
			activeColor: '#facc15',
			activeSurface: isDarkMode ? 'rgba(255, 204, 0, 0.12)' : 'rgba(250, 204, 21, 0.16)',
			inactiveColor: isDarkMode ? '#94a3b8' : '#64748b',
			menuSurface: 'border-transparent',
			menuSurfaceStyle: isDarkMode
				? {
						backgroundColor: '#030417',
						borderWidth: 0,
						borderRadius: 18,
						shadowColor: '#020617',
						shadowOpacity: 0.42,
						shadowRadius: 24,
						shadowOffset: {
							width: 0,
							height: 18,
						},
						elevation: 18,
					}
				: {
						backgroundColor: '#FFFFFF',
						borderWidth: 0,
						borderRadius: 18,
						shadowColor: '#0F172A',
						shadowOpacity: 0.1,
						shadowRadius: 16,
						shadowOffset: {
							width: 0,
							height: 10,
						},
						elevation: 8,
					},
			menuItem: isDarkMode
				? 'min-w-[176px] rounded-2xl bg-transparent data-[hover=true]:bg-[#101a2c] data-[active=true]:bg-[#101a2c] data-[focus=true]:bg-[#101a2c]'
				: 'min-w-[176px] rounded-2xl bg-transparent data-[hover=true]:bg-yellow-50 data-[active=true]:bg-yellow-50 data-[focus=true]:bg-yellow-50',
			menuItemText: isDarkMode ? 'text-slate-100' : 'text-slate-700',
			menuItemActive: isDarkMode ? 'text-yellow-300' : 'text-slate-900',
			menuIcon: isDarkMode ? '#cbd5e1' : '#64748b',
			menuIconActive: isDarkMode ? '#fde047' : '#f59e0b',
		}),
		[isDarkMode],
	);

	const handleSelect = React.useCallback(
		(option: NavigatorOption) => {
			setOpenGroupValue(null);
			if (option.id === 'logout') {
				requestLogout();
				return;
			}

			if (option.id === activeOptionId) {
				return;
			}

			option.onSelect();
		},
		[activeOptionId, requestLogout],
	);

	const handleMenuOpen = React.useCallback((groupValue: number) => {
		setOpenGroupValue(groupValue);
	}, []);

	const handleMenuClose = React.useCallback((groupValue: number) => {
		setOpenGroupValue((currentValue) => (currentValue === groupValue ? null : currentValue));
	}, []);

	React.useEffect(() => {
		if (typeof onHardwareBack !== 'function') {
			return;
		}

		const backHandler = BackHandler.addEventListener('hardwareBackPress', onHardwareBack);

		return () => {
			backHandler.remove();
		};
	}, [onHardwareBack]);

	return (
		<View
			style={{
				paddingHorizontal: 16,
				paddingTop: 6,
				paddingBottom: 0,
			}}
		>
			<LogoutConfirmation isOpen={isOpen} isLoggingOut={isLoggingOut} onCancel={cancelLogout} onConfirm={confirmLogout} />
			<View
				style={{
					width: '100%',
					maxWidth: 280,
					alignSelf: 'center',
					flexDirection: 'row',
					alignItems: 'center',
					justifyContent: 'space-between',
					paddingHorizontal: 0,
					paddingVertical: 2,
				}}
			>
				{resolvedGroups.map((group) => {
					const isActive = group.value === activeValue;
					const GroupIcon = group.icon;

					return (
						<GluestackMenu
							key={group.value}
							isOpen={openGroupValue === group.value}
							onOpen={() => handleMenuOpen(group.value)}
							onClose={() => handleMenuClose(group.value)}
							placement="top"
							offset={-23}
							closeOnSelect
							className={palette.menuSurface}
							style={palette.menuSurfaceStyle}
							trigger={(triggerProps) => (
								<Pressable
									{...(triggerProps as Record<string, unknown>)}
									hitSlop={{ top: 12, right: 12, bottom: 12, left: 12 }}
									pressRetentionOffset={{ top: 12, right: 12, bottom: 12, left: 12 }}
									style={({ pressed }) => ({
										width: navigationItemWidth,
										minHeight: 56,
										minWidth: 0,
										paddingHorizontal: 8,
										paddingVertical: 6,
										justifyContent: 'center',
										alignItems: 'center',
										borderRadius: 22,
										backgroundColor: isActive ? palette.activeSurface : 'transparent',
										opacity: pressed ? 0.78 : 1,
									})}
								>
									<View
										style={{
											width: '100%',
											alignItems: 'center',
											justifyContent: 'center',
										}}
									>
										<GroupIcon
											size={22}
											color={isActive ? palette.activeColor : palette.inactiveColor}
										/>
										<Text
											numberOfLines={1}
											className={cn('mt-0.5 w-full text-center', LUMUS_NAVIGATION_CLASS_NAMES.menuLabel)}
											style={{
												color: isActive ? palette.activeColor : palette.inactiveColor,
											}}
										>
											{group.label}
										</Text>
									</View>
								</Pressable>
							)}
						>
							{group.options.flatMap((option, optionIndex) => {
								const isActiveOption = activeOptionId === option.id;
								const OptionIcon = option.icon;
								return (
									<MenuItem
										key={`item-${group.label}-${option.label}-${optionIndex}`}
										onPress={() => handleSelect(option)}
										textValue={option.label}
										className={palette.menuItem}
									>
										<OptionIcon
											size={18}
											color={isActiveOption ? palette.menuIconActive : palette.menuIcon}
											style={{ marginRight: 10 }}
										/>
										<MenuItemLabel
											className={cn(
												LUMUS_NAVIGATION_CLASS_NAMES.menuLabel,
												isActiveOption ? palette.menuItemActive : palette.menuItemText,
											)}
										>
											{option.label}
										</MenuItemLabel>
									</MenuItem>
								);
							})}
						</GluestackMenu>
					);
				})}
			</View>
		</View>
	);
};

export default Navigator;
