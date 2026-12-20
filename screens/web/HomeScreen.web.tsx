import { formatCents } from '@/domain/money';
import { Checkbox,Group,MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import { DateRangePickerField } from '@/components/web/shared/date-picker.web';
import HomeActivityHeatmap from "@/components/uiverse/dashboard/home-activity-heatmap";
import HomeExpenseChart from "@/components/uiverse/dashboard/home-expense-chart";
import HomeExpenseLineChart from "@/components/uiverse/dashboard/home-expense-line-chart";
import HomeInvestmentChart from "@/components/uiverse/dashboard/home-investment-chart";
import MovementDetailCard from "@/components/web/dashboard/movement-detail-card";
import AnimatedContent from "@/components/web/motion/AnimatedContent";
import Carousel from "@/components/web/visuals/Carousel";
import Grainient from "@/components/web/visuals/Grainient";
import StrokeText from "@/components/web/visuals/StrokeText";
import type { HomeBankBalanceCard,HomeCashSummary } from '@/types/presentation/home';
import { LUMUS_CREDIT_MOVEMENT_TONE } from '@/design-system/tokens';
import { ArrowDownCircle,ArrowUpCircle,Info } from "lucide-react-native";
import React from "react";
import {
Pressable,
RefreshControl,
Image as RNImage,
ScrollView,
Text,
useWindowDimensions,
View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import BankMovementsScreen from './BankMovementsScreen.web';

import { Button,ButtonText } from "@/components/ui/button";
import { VStack } from "@/components/ui/vstack";
import { ChevronDownIcon,ChevronUpIcon,Icon } from "@/components/ui/icon";
import {
Modal,
ModalBackdrop,
ModalBody,
ModalCloseButton,
ModalContent,
ModalFooter,
ModalHeader,
ModalTitle,
} from "@/components/ui/modal";
import {
Popover,
PopoverBackdrop,
PopoverBody,
PopoverContent,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import {
BankCardSurface,
buildBankCardPalette,
CASH_CARD_COLOR,
type BankCardPalette,
} from "@/components/uiverse/banks/bank-card-surface";
import Navigator from "@/components/uiverse/navigation/navigator";
import { HIDDEN_VALUE_PLACEHOLDER,useValueVisibility } from "@/contexts/ValueVisibilityContext";
import { useSession } from "@/hooks/useSession";

import { useHomeScreenData } from "@/hooks/useHomeScreenData";
import { getHomeMandatoryRegistrationDestination, type HomeMandatoryItem } from "@/utils/homeMandatorySchedule";

import { getLumusMandatoryMovementTone,LUMUS_CHART_COLORS,LUMUS_FORM_CLASS_NAMES } from "@/design-system/tokens";
import {
	MANTINE_HOME_FILTER_CHECKBOX_CLASS_NAMES,
	MANTINE_HOME_FILTER_GROUP_CLASS_NAMES,
} from '@/design-system/mantine';
import { WEB_DASHBOARD_CLASS_NAMES,WEB_DASHBOARD_DOM_STYLES } from "@/design-system/web-dashboard";
import { useScreenStyles } from "@/hooks/useScreenStyle";

import { APP_ROUTE_PATHS,navigateToRoute } from "@/utils/navigation";
import LoginWallpaper from "../../assets/Background/wallpaper01.png";
import HomeScreenIllustration from "../../assets/UnDraw/homeScreen.svg";

type WebBankItem =
	| ({ kind: "bank" } & HomeBankBalanceCard)
	| ({ kind: "cash" } & HomeCashSummary);

type WebDashboardPalette = {
	border: string;
	primaryText: string;
	secondaryText: string;
	surfaceMuted: string;
};

const webStyles = WEB_DASHBOARD_CLASS_NAMES;

const INVESTMENT_COLORS = [...LUMUS_CHART_COLORS];

const formatCurrency = (valueInCents: number, hidden: boolean) => {
	if (hidden) return HIDDEN_VALUE_PLACEHOLDER;
	return formatCents(valueInCents);
};

const firstName = (name: string | null | undefined) =>
	name?.trim().split(/\s+/)[0] || "por aqui";

const formatDate = (date: Date | null) =>
	date
		? new Intl.DateTimeFormat("pt-BR", {
			day: "2-digit",
			month: "2-digit",
		}).format(date)
		: "Sem data";

const toLocalDateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const getCurrentMonthDateBounds = () => {
	const today = new Date();
	return {
		start: toLocalDateKey(new Date(today.getFullYear(), today.getMonth(), 1)),
		end: toLocalDateKey(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
	};
};

const formatMandatoryDueDate = (item: HomeMandatoryItem) => {
	const today = new Date();
	const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	const startOfDueDate = new Date(
		item.dueDate.getFullYear(),
		item.dueDate.getMonth(),
		item.dueDate.getDate(),
	);
	const daysUntilDue = Math.round(
		(startOfDueDate.getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000),
	);

	if (daysUntilDue === 0) return "Hoje";
	if (daysUntilDue === 1) return "Amanhã";
	return formatDate(item.dueDate);
};

const MandatoryScheduleColumn = ({
	items,
	type,
	palette,
	hidden,
	isDarkMode,
	onRegister,
}: {
	items: HomeMandatoryItem[];
	type: HomeMandatoryItem["type"];
	palette: WebDashboardPalette;
	hidden: boolean;
	isDarkMode: boolean;
	onRegister: (item: HomeMandatoryItem) => void;
}) => {
	const isExpense = type === "expense";
	const [expandedItemId, setExpandedItemId] = React.useState<string | null>(null);
	const [renderedDetailItemId, setRenderedDetailItemId] = React.useState<string | null>(null);
	const categoryTone = getLumusMandatoryMovementTone(type, isDarkMode);
	const MovementIcon = isExpense ? ArrowDownCircle : ArrowUpCircle;

	return (
		<View
			className={webStyles.mandatoryColumn}
			style={{ borderColor: palette.border }}
		>
			<View className={webStyles.mandatoryColumnHeader}>
				<View
					className={webStyles.mandatoryColumnIcon}
					style={{ backgroundColor: categoryTone.backgroundColor }}
				>
					<MovementIcon size={18} color={categoryTone.accentColor} />
				</View>
				<View className={webStyles.mandatoryColumnCopy}>
					<Text
						accessibilityRole="header"
						className={webStyles.mandatoryColumnTitle}
						style={{ color: palette.primaryText }}
					>
						{isExpense ? "Gastos obrigatórios" : "Ganhos obrigatórios"}
					</Text>
					<Text
						className={webStyles.mandatoryColumnHelper}
						style={{ color: palette.secondaryText }}
					>
						{isExpense ? "Saídas do mês" : "Entradas do mês"}
					</Text>
				</View>
			</View>

			{items.length === 0 ? (
				<Text
					className={webStyles.mandatoryEmptyText}
					style={{ color: palette.secondaryText }}
				>
					Nenhum compromisso para os filtros escolhidos.
				</Text>
			) : (
				<View className={webStyles.mandatoryItems}>
					{items.map((item) => {
						const itemTone = getLumusMandatoryMovementTone(
							item.type,
							isDarkMode,
							item.status === 'pending' ? 'pending' : 'confirmed',
						);
						const canRegister = item.status === 'pending' && item.canRegister;
						const isExpanded = expandedItemId === item.id;
						const isOverdue = item.status === 'pending' && item.isOverdue;
						const statusLabel = item.status === 'paid'
							? 'Pago'
							: item.status === 'received'
								? 'Recebido'
								: item.isOverdue ? 'Atrasado' : 'Pendente';
						const detailSummary = item.status === 'paid'
							? 'Este gasto obrigatório já foi pago.'
							: item.status === 'received'
								? 'Este ganho obrigatório já foi recebido.'
								: item.isOverdue
									? 'Este compromisso está atrasado e aguarda confirmação.'
									: 'Este compromisso aguarda confirmação.';
						const detailItems = [
							{ label: 'Tipo', value: isExpense ? 'Despesa obrigatória' : 'Ganho obrigatório' },
							{ label: item.status === 'pending' ? 'Vencimento' : 'Data', value: formatDate(item.dueDate) },
							{ label: 'Situação', value: statusLabel },
							{ label: 'Ciclo', value: item.installmentLabel ?? 'Ciclo mensal' },
							{ label: 'Valor', value: formatCurrency(item.valueInCents, hidden) },
						];
						const cycleLabel = item.installmentLabel ?? 'Ciclo mensal';
						const rowMetadata = item.status === 'paid'
							? `Pago · ${cycleLabel}`
							: item.status === 'received'
								? `Recebido · ${cycleLabel}`
								: isOverdue ? `Atrasado · ${cycleLabel}` : cycleLabel;
						return (
							<View key={`${item.type}:${item.id}`} className="w-full">
								<Pressable
									accessibilityRole="button"
									accessibilityLabel={`${isExpanded ? 'Recolher' : 'Expandir'} detalhes de ${item.name}${isOverdue ? ' · Atrasado' : ''}`}
									accessibilityState={{ expanded: isExpanded }}
									onPress={() => {
										if (isExpanded) {
											setExpandedItemId(null);
											return;
										}
										setRenderedDetailItemId(item.id);
										setExpandedItemId(item.id);
									}}
									className={`${webStyles.mandatoryItemToggle} cursor-pointer`}
								>
									<View
										className={webStyles.mandatoryDateChip}
										style={{ borderColor: itemTone.borderColor }}
									>
										<Text
											className={webStyles.mandatoryDateText}
											style={{ color: itemTone.accentColor }}
										>
											{formatMandatoryDueDate(item)}
										</Text>
									</View>
									<View className={webStyles.mandatoryItemCopy}>
										<Text
											numberOfLines={1}
											className={`${webStyles.mandatoryItemName} truncate`}
											style={{ color: palette.primaryText }}
										>
											{item.name}
										</Text>
										<View className={webStyles.mandatoryItemMeta}>
											<Text
												className={webStyles.mandatoryItemInstallment}
												style={{ color: palette.secondaryText }}
											>
												{rowMetadata}
											</Text>
											<Text
												className={webStyles.mandatoryItemAmount}
												style={{ color: itemTone.accentColor }}
											>
												{formatCurrency(item.valueInCents, hidden)}
											</Text>
										</View>
									</View>
									<View className={webStyles.mandatoryItemDisclosure}>
										<Icon
											as={isExpanded ? ChevronUpIcon : ChevronDownIcon}
											size="sm"
											className="text-slate-500"
										/>
									</View>
								</Pressable>
								{renderedDetailItemId === item.id ? (
									<MovementDetailCard
										key={`${item.id}:detail`}
										visible={isExpanded}
										color1={itemTone.cardGradient[0]}
										color2={itemTone.accentColor}
										color3={itemTone.cardGradient[1]}
										onDisappearanceComplete={() => setRenderedDetailItemId(current => current === item.id ? null : current)}
									>
										<VStack className="gap-3">
											<View className={webStyles.detailSection}>
												<Text className={webStyles.detailLabel}>RESUMO</Text>
												<Text className={webStyles.detailText}>{detailSummary}</Text>
											</View>
											<View className={webStyles.detailGrid}>
												{detailItems.map(detail => (
													<View key={`${item.type}:${item.id}:${detail.label}`} className={webStyles.detailItem}>
														<Text className={webStyles.detailLabel}>{detail.label}</Text>
														<Text className={webStyles.detailText}>{detail.value}</Text>
													</View>
												))}
											</View>
											{canRegister ? (
												<View className={webStyles.detailActions}>
													<Pressable
														accessibilityRole="button"
														accessibilityLabel={`${isExpense ? 'Pagar' : 'Receber'} ${item.name}`}
														onPress={() => {
															setExpandedItemId(null);
															onRegister(item);
														}}
														className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
													>
														<MovementIcon size={16} color="white" />
														<Text className="text-xs font-semibold text-white">
															{isExpense ? 'Pagar' : 'Receber'}
														</Text>
													</Pressable>
												</View>
											) : null}
										</VStack>
									</MovementDetailCard>
								) : null}
							</View>
						);
					})}
				</View>
			)}
		</View>
	);
};

const InfoTip = ({
	children,
	label,
}: {
	children: React.ReactNode;
	label: string;
}) => (
	<Popover
		placement="bottom"
		size="md"
		offset={4}
		shouldFlip
		focusScope={false}
		trapFocus={false}
		trigger={(triggerProps) => (
			<Pressable
				{...triggerProps}
				accessibilityRole="button"
				accessibilityLabel={label}
				className={webStyles.infoButton}
			>
				<Info size={14} color="#94A3B8" />
			</Pressable>
		)}
	>
		<PopoverBackdrop className={webStyles.popoverBackdrop} />
		<PopoverContent className={webStyles.tooltip}>
			<PopoverBody>
				<Text className={webStyles.tooltipText}>{children}</Text>
			</PopoverBody>
		</PopoverContent>
	</Popover>
);

const BankCard = ({
	item,
	hidden,
	dark,
	monthlyExpenses,
	monthlyGains,
}: {
	item: WebBankItem;
	hidden: boolean;
	dark: boolean;
	monthlyExpenses: number | null;
	monthlyGains: number | null;
}) => {
	const palette = buildBankCardPalette(
		item.kind === "cash" ? CASH_CARD_COLOR : item.colorHex,
		dark,
	);
	return (
		<Pressable
			onPress={() =>
				navigateToRoute(
					APP_ROUTE_PATHS.bankMovements,
					item.kind === "cash"
						? { cashView: "true" }
						: { bankId: item.id, bankSource: item.source },
				)
			}
			accessibilityRole="button"
			accessibilityLabel={`Abrir ${item.name}`}
			className={webStyles.bankCardPressable}
		>
			<BankCardSurface palette={palette} className={webStyles.bankCard}>
				<View className={webStyles.bankCardContent}>
					<View>
						<Text className={webStyles.cardKicker} style={{ color: palette.textSecondary }}>
							{item.kind === "cash" ? "Carteira" : "Banco"}
						</Text>
						<Text className={webStyles.bankName} style={{ color: palette.textPrimary }}>
							{item.name}
						</Text>
					</View>
					<View>
						<Text className={webStyles.cardKicker} style={{ color: palette.textSecondary }}>
							{item.kind === "cash" ? "Saldo no mês" : "Saldo atual"}
						</Text>
						<Text className={webStyles.bankBalance} style={{ color: palette.textPrimary }}>
							{item.balanceInCents === null
								? "Saldo indisponível"
								: formatCurrency(item.balanceInCents, hidden)}
						</Text>
					</View>
					<View className={webStyles.bankCardFooter}>
						<View>
							<Text className={webStyles.cardKicker} style={{ color: palette.textSecondary }}>
								Gastos
							</Text>
							<Text className={webStyles.bankFooterValue} style={{ color: palette.expenseColor }}>
								{monthlyExpenses === null ? 'Indisponível' : formatCurrency(monthlyExpenses, hidden)}
							</Text>
						</View>
									{item.kind !== 'cash' ? (
										<View>
											<Text className={webStyles.cardKicker} style={{ color: palette.textSecondary }}>Fatura</Text>
											<Text className={webStyles.bankFooterValue} style={{ color: LUMUS_CREDIT_MOVEMENT_TONE.accentColor }}>
												{item.creditOutstandingInCents === null || item.creditOutstandingInCents === undefined
													? 'Indisponível' : formatCurrency(item.creditOutstandingInCents, hidden)}
											</Text>
											<Text className={webStyles.cardKicker} style={{ color: palette.textSecondary }}>
												{item.creditPurchaseCount === null || item.creditPurchaseCount === undefined
													? 'Indisponível' : hidden ? HIDDEN_VALUE_PLACEHOLDER : `${item.creditPurchaseCount} ${item.creditPurchaseCount === 1 ? 'compra em aberto' : 'compras em aberto'}`}
											</Text>
										</View>
									) : null}
						<View className={webStyles.bankFooterRight}>
							<Text className={webStyles.cardKicker} style={{ color: palette.textSecondary }}>
								Ganhos
							</Text>
							<Text className={webStyles.bankFooterValue} style={{ color: palette.gainColor }}>
								{monthlyGains === null ? 'Indisponível' : formatCurrency(monthlyGains, hidden)}
							</Text>
						</View>
					</View>
				</View>
			</BankCardSurface>
		</Pressable>
	);
};

export default function HomeScreen() {
	const { width } = useWindowDimensions();
	const { user, profile } = useSession();
	const { shouldHideValues } = useValueVisibility();
	const {
		insets,
		surfaceBackground,
		heroHeight,
		isDarkMode,
		skeletonBaseColor,
		skeletonHighlightColor,
		webDashboardPalette,
		webDashboardClassNames,
	} = useScreenStyles();
	const currentUserId = user?.uid ?? null;
	const userName = profile?.name || user?.displayName || null;
	const [bankSectionWidth, setBankSectionWidth] = React.useState<number | null>(null);
	const [isExpenseHistoryExpanded, setIsExpenseHistoryExpanded] = React.useState(false);
	const [isActivityHistoryExpanded, setIsActivityHistoryExpanded] = React.useState(false);
	const shouldLoadHistory = isExpenseHistoryExpanded || isActivityHistoryExpanded;

	const { overview, movements, investments, reload, requestHistory } =
		useHomeScreenData(currentUserId, shouldLoadHistory);
	const homeReadError = overview.error || overview.warning;
	const [isRefreshing, setIsRefreshing] = React.useState(false);
	const mandatoryMonthBounds = React.useMemo(getCurrentMonthDateBounds, []);
	const [mandatoryScheduleDateRange, setMandatoryScheduleDateRange] = React.useState<[string | null, string | null]>([
		mandatoryMonthBounds.start,
		mandatoryMonthBounds.end,
	]);
	const [mandatoryStatusFilters, setMandatoryStatusFilters] = React.useState<HomeMandatoryItem['status'][]>([
		'pending', 'paid', 'received',
	]);
	const handleRegisterMandatory = React.useCallback((item: HomeMandatoryItem) => {
		const destination = getHomeMandatoryRegistrationDestination(item);
		if (destination) navigateToRoute(destination.pathname, destination.params);
	}, []);

	const [isMonthlyBalanceModalOpen, setIsMonthlyBalanceModalOpen] =
		React.useState(false);
	const [dismissedPrompt, setDismissedPrompt] = React.useState<string | null>(
		null,
	);
	const compact = width < 720;
	const desktop = width >= 1024;
	const requestedBankCarouselWidth = compact ? width : 610;
	const bankCarouselWidth = Math.max(
		Math.min(bankSectionWidth ?? requestedBankCarouselWidth, requestedBankCarouselWidth),
		1,
	);
	const bankItems = React.useMemo<WebBankItem[]>(
		() => [
			...overview.data.bankBalances.map((item) => ({
				...item,
				kind: "bank" as const,
			})),
			...(overview.data.cashSummary
				? [{ ...overview.data.cashSummary, kind: "cash" as const }]
				: []),
		],
		[overview.data.bankBalances, overview.data.cashSummary],
	);
	const missingBanks = overview.data.bankBalances.filter(
		(bank) => bank.balanceInCents === null,
	);
	const promptKey =
		missingBanks
			.map((bank) => bank.id)
			.sort()
			.join("|") || null;
	const portfolio = investments.data.portfolio;
	const shouldShowInvestmentSection =
		investments.loading || Boolean(investments.error) || portfolio.investmentCount > 0;
	const distributionItems = React.useMemo(
		() =>
			portfolio.items
				.filter((item) => item.currentBaseValueInCents > 0)
				.sort((a, b) => b.currentBaseValueInCents - a.currentBaseValueInCents),
		[portfolio.items],
	);
	const expensesByBankId = overview.data.currentMonthExpensesByBankId;
	const gainsByBankId = overview.data.currentMonthGainsByBankId;
	const monthlyTotals = overview.monthly;
	const expenseHistory = overview.data.expenseHistoryLastThreeMonths;
	const hasExpenseHistory = expenseHistory.some(
		(month) => Object.values(month.dailyExpensesInCents).some(value => value !== 0),
	);
	const gainTrendData = expenseHistory.map((month) => month.totalGainsInCents);
	const expenseTrendData = expenseHistory.map((month) => month.totalExpensesInCents);
	const neutralTrendData = expenseHistory.length ? expenseHistory.map(() => 1) : [1, 1, 1];
	const upcomingMandatoryItems = overview.data.upcomingMandatoryItems;
	const filteredMandatoryItems = React.useMemo(() => {
		const [selectedStart, selectedEnd] = mandatoryScheduleDateRange;
		const start = selectedStart ?? mandatoryMonthBounds.start;
		const end = selectedEnd ?? selectedStart ?? mandatoryMonthBounds.end;
		return upcomingMandatoryItems.filter((item) => {
			const itemDate = toLocalDateKey(item.dueDate);
			return mandatoryStatusFilters.includes(item.status) && itemDate >= start && itemDate <= end;
		});
	}, [upcomingMandatoryItems, mandatoryStatusFilters, mandatoryScheduleDateRange, mandatoryMonthBounds]);
	const upcomingMandatoryExpenses = filteredMandatoryItems.filter((item) => item.type === "expense");
	const upcomingMandatoryGains = filteredMandatoryItems.filter((item) => item.type === "gain");
	const activityHeatmap = overview.data.activityHeatmap;
	const renderBankCard = React.useCallback(
		({ item }: { item: WebBankItem }) => (
			<BankCard
				item={item}
				hidden={shouldHideValues}
				dark={isDarkMode}
				monthlyExpenses={
					item.kind === "cash"
						? item.currentMonthExpensesInCents
						: monthlyTotals ? expensesByBankId[item.id] ?? 0 : null
				}
				monthlyGains={
					item.kind === "cash"
						? item.currentMonthGainsInCents
						: monthlyTotals ? gainsByBankId[item.id] ?? 0 : null
				}
			/>
		),
		[expensesByBankId, gainsByBankId, isDarkMode, monthlyTotals, shouldHideValues],
	);

	React.useEffect(() => {
		if (
			!overview.loading &&
			!overview.error &&
			promptKey &&
			dismissedPrompt !== promptKey
		)
			setIsMonthlyBalanceModalOpen(false);
	}, [dismissedPrompt, overview.error, overview.loading, promptKey]);

	const handleRefresh = React.useCallback(async () => {
		setIsRefreshing(true);
		try {
			await reload();
		} finally {
			setIsRefreshing(false);
		}
	}, [reload]);
	const closeMonthlyBalance = React.useCallback(() => {
		setDismissedPrompt(promptKey);
		setIsMonthlyBalanceModalOpen(false);
	}, [promptKey]);
	return (
		<SafeAreaView
			className={webDashboardClassNames.screen}
			style={{ backgroundColor: surfaceBackground }}
			edges={["left", "right", "bottom"]}
		>
			<ScrollView
				className={`${webDashboardClassNames.fill} h-screen overflow-y-auto`}
				contentContainerStyle={{ flexGrow: 1 }}
				showsVerticalScrollIndicator
				refreshControl={
					<RefreshControl
						refreshing={isRefreshing}
						onRefresh={handleRefresh}
						tintColor="#FACC15"
					/>
				}
			>
				<View className={webDashboardClassNames.fill} style={{ backgroundColor: surfaceBackground }}>
					<View
						className={webDashboardClassNames.hero}
						style={{ height: heroHeight, backgroundColor: surfaceBackground }}
					>
						<RNImage
							source={LoginWallpaper}
							accessibilityLabel="Background da tela inicial"
							className={webDashboardClassNames.heroImage}
							style={{ width: "100%", height: "100%" }}
							resizeMode="cover"
						/>
						<View
							className="pointer-events-none"
							style={{
								position: "absolute",
								top: 0,
								left: 0,
								width: "100%",
								height: heroHeight,
								opacity: 0.62,
							}}
						>
							<Grainient
								className="home-hero-grainient"
								timeSpeed={0.12}
								colorBalance={isDarkMode ? 0.08 : -0.12}
								warpStrength={0.8}
								warpFrequency={3.5}
								warpSpeed={1.8}
								warpAmplitude={100}
								blendSoftness={0.18}
								grainAmount={0.08}
								grainScale={3}
								grainAnimated
								contrast={1.08}
								zoom={0.9}
								color1={isDarkMode ? "#f8bd0c" : "#FFE58A"}
								color2={isDarkMode ? "#facc15" : "#D97706"}
								color3={isDarkMode ? "#fefe59" : "#EAB308"}
							/>
						</View>
						<View
							className={webDashboardClassNames.heroContent}
							style={{ paddingTop: insets.top + 24 }}
						>
							<StrokeText
								text={`Olá, ${firstName(userName)}! Esse é seu resumo financeiro.`}
								strokeColor="#FFFFFF"
								fillColor="#FFFFFF"
								strokeWidth={1.5}
								drawDuration={2}
								fillDelay={1}
								fontSize={40}
								fontWeight={600}
								letterSpacing={-0.5}
								fontFamily={'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'}
								ease="power3.out"
								trigger="mount"
								className={webDashboardClassNames.heroTitle}
							/>
							<AnimatedContent
								distance={100}
								direction="vertical"
								reverse={false}
								duration={2}
								ease="power3.out"
								initialOpacity={0}
								animateOpacity
								scale={1}
								threshold={0.1}
								delay={0}
								className={webDashboardClassNames.heroIllustrationAnimation}
							>
								<HomeScreenIllustration
									width="40%"
									height="100%"
									className="opacity-90"
								/>
							</AnimatedContent>
						</View>
					</View>
					<View
						className={`${webDashboardClassNames.sheet} ${compact ? webDashboardClassNames.sheetCompact : ''}`}
						style={{ marginTop: heroHeight - 64, backgroundColor: surfaceBackground }}
					>
						<View className={webDashboardClassNames.sheetInner}>
							<View className={webDashboardClassNames.scrollContent}>
								{homeReadError ? (
									<View className="mb-4">
										<Text accessibilityRole="alert" className="text-sm text-error-600 dark:text-error-400">{homeReadError}</Text>
									</View>
								) : null}
								<View
									className={`${webStyles.topColumns} ${desktop ? webStyles.topColumnsDesktop : ''} ${desktop && !shouldShowInvestmentSection ? webStyles.topColumnsDesktopCentered : ''}`}
								>
									<View
										className={`${webStyles.section} ${desktop ? webStyles.columnSection : ''} ${desktop ? webStyles.bankSection : ''} ${desktop && !shouldShowInvestmentSection ? webStyles.bankSectionCentered : ''}`}
										onLayout={(event) => {
											const nextWidth = Math.round(event.nativeEvent.layout.width);
											setBankSectionWidth((current) =>
												current === nextWidth ? current : nextWidth,
											);
										}}
									>
										<View className={webStyles.sectionHeading}>
											<Text
												className={webStyles.sectionHeadingText} style={{ color: webDashboardPalette.primaryText }}
											>
												Meus Bancos e Dinheiro
											</Text>
											<InfoTip label="Informações sobre bancos e dinheiro">
												Exibimos um resumo dos seus bancos e do dinheiro em
												espécie registrado. Toque em cada cartão para ver detalhes
												e movimentações.
											</InfoTip>
										</View>
										{overview.loading && bankItems.length === 0 ? (
											<BankSkeleton
												palette={buildBankCardPalette("#334155", isDarkMode)}
												base={skeletonBaseColor}
												highlight={skeletonHighlightColor}
											/>
										) : overview.error ? (
											<Text className={`${webStyles.inlineError} ${webStyles.errorText}`}>
												{overview.error}
											</Text>
										) : bankItems.length === 0 ? (
											<Text className={webStyles.emptyText} style={{ color: webDashboardPalette.primaryText }}>
												Nenhum dado disponível no momento.
											</Text>
										) : (
											<Carousel
												items={bankItems}
												baseWidth={bankCarouselWidth}
												className="bank-carousel"
												autoplay={false}
												loop={bankItems.length > 1}
												renderItem={renderBankCard}
											/>
										)}
									</View>
									{shouldShowInvestmentSection ? (
										<View className={`${webStyles.section} ${desktop ? webStyles.columnSection : ''}`}>
											<View className={webStyles.sectionHeading}>
												<Text
													className={webStyles.sectionHeadingText} style={{ color: webDashboardPalette.primaryText }}
												>
													Investimentos
												</Text>
												<InfoTip label="Informações sobre investimentos">
													O gráfico mostra a distribuição pelo valor atual/base dos
													investimentos registrados. Clique em uma fatia para ver o
													ativo.
													{investments.data.projectionStatus === 'confirmed_only' ? ' Os valores são confirmados, sem projeção adicional de rendimento.' : ''}
												</InfoTip>
											</View>
											{investments.error ? (
												<Text accessibilityRole="alert" className={`${webStyles.inlineError} ${webStyles.errorText}`}>
													{investments.error}
												</Text>
											) : investments.loading && portfolio.investmentCount === 0 ? (
												<InvestmentSkeleton base={skeletonBaseColor} />
											) : portfolio.investmentCount === 0 ? (
												<Text className={webStyles.emptyText} style={{ color: webDashboardPalette.primaryText }}>
													Nenhum investimento disponível para consulta neste contexto.
												</Text>
											) : distributionItems.length === 0 ? (
												<Text className={webStyles.emptyText} style={{ color: webDashboardPalette.primaryText }}>
													Os investimentos ainda não possuem valor atual/base para
													exibir a distribuição.
												</Text>
											) : (
												<View className={webStyles.investmentVisual}>
													<HomeInvestmentChart
														items={distributionItems.map((item, index) => ({
															name: item.name,
															valueInCents: item.currentBaseValueInCents,
															color: INVESTMENT_COLORS[index % INVESTMENT_COLORS.length],
														}))}
														investmentCount={portfolio.investmentCount}
														isDarkMode={isDarkMode}
														shouldHideValues={shouldHideValues}
													/>
													<View className={webStyles.investmentTotals}>
														<View>
															<Text
																className={webStyles.totalLabel} style={{ color: webDashboardPalette.primaryText }}
															>
																Atual/base
															</Text>
															<Text
																className={webStyles.totalValue} style={{ color: webDashboardPalette.primaryText }}
															>
																{formatCurrency(
																	portfolio.totalCurrentBaseInCents,
																	shouldHideValues,
																)}
															</Text>
														</View>
														{investments.data.projectionStatus !== 'confirmed_only' && <View className={webStyles.totalRight}>
															<Text
																className={webStyles.totalLabel} style={{ color: webDashboardPalette.primaryText }}
															>
																Simulado
															</Text>
															<Text
																className={`${webStyles.totalValue} ${webStyles.simulatedValue}`}
															>
																{formatCurrency(
																	portfolio.totalSimulatedInCents,
																	shouldHideValues,
																)}
															</Text>
														</View>}
													</View>
												</View>
											)}
										</View>
									) : null}
								</View>

								<View
									className={`${webStyles.monthlySummaryCards} ${compact ? webStyles.monthlySummaryCardsCompact : ''}`}
								>
									<View
										className={webStyles.monthlySummaryCard} style={{ borderColor: webDashboardPalette.border }}
									>
										<View className={webStyles.monthlySummaryCardContent}>
											<View className={webStyles.monthlySummaryCopy}>
												<Text className={webStyles.monthlySummaryLabel} style={{ color: webDashboardPalette.primaryText }}>
													Total ganho
												</Text>
												<Text className={`${webStyles.monthlySummaryValue} ${webStyles.gainValue}`}>
											{monthlyTotals ? formatCurrency(monthlyTotals.gains, shouldHideValues) : 'Indisponível'}
												</Text>
												<Text
													className={webStyles.monthlySummaryHelper} style={{ color: webDashboardPalette.secondaryText }}
												>
													Entradas no mês atual
												</Text>
											</View>
											<HomeExpenseChart
												data={shouldHideValues || overview.loading || overview.error || !overview.historyLoaded || overview.historyLoading || overview.historyError ? neutralTrendData : gainTrendData}
												label="Tendência de ganhos nos últimos três meses"
												color="#10B981"
												isDarkMode={isDarkMode}
												dom={{
													focusable: false,
													scrollEnabled: false,
													style: WEB_DASHBOARD_DOM_STYLES.sparkline,
												}}
											/>
										</View>
									</View>

									<View
										className={webStyles.monthlySummaryCard} style={{ borderColor: webDashboardPalette.border, }}
									>
										<View className={webStyles.monthlySummaryCardContent}>
											<View className={webStyles.monthlySummaryCopy}>
												<Text className={webStyles.monthlySummaryLabel} style={{ color: webDashboardPalette.primaryText }}>
													Total gasto
												</Text>
												<Text className={`${webStyles.monthlySummaryValue} ${webStyles.expenseValue}`}>
											{monthlyTotals ? formatCurrency(monthlyTotals.expenses, shouldHideValues) : 'Indisponível'}
												</Text>
												<Text
													className={webStyles.monthlySummaryHelper} style={{ color: webDashboardPalette.secondaryText }}
												>
													Saídas no mês atual
												</Text>
											</View>
											<HomeExpenseChart
												data={shouldHideValues || overview.loading || overview.error || !overview.historyLoaded || overview.historyLoading || overview.historyError ? neutralTrendData : expenseTrendData}
												label="Tendência de gastos nos últimos três meses"
												color="#EF4444"
												isDarkMode={isDarkMode}
												dom={{
													focusable: false,
													scrollEnabled: false,
													style: WEB_DASHBOARD_DOM_STYLES.sparkline,
												}}
											/>
										</View>
									</View>
								</View>

								<View
									className={webStyles.mandatorySection}
								>
									<View className={webStyles.sectionHeading}>
										<View className={webStyles.headingWithTip}>
											<Text
												accessibilityRole="header"
												className={webStyles.sectionHeadingText} style={{ color: webDashboardPalette.primaryText }}
											>
												Próximos compromissos
											</Text>
											<InfoTip label="Informações sobre próximos compromissos">
												Mostramos compromissos do mês, incluindo pagamentos e recebimentos confirmados, com filtros por data e situação.
											</InfoTip>
										</View>
									</View>
									<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
										<Group
											grow={!compact}
											align="flex-end"
											gap="md"
											wrap={compact ? 'wrap' : 'nowrap'}
											className={compact ? webStyles.mandatoryFiltersCompact : webStyles.mandatoryFilters}
										>
											<DateRangePickerField
												label="Período deste mês"
												labelClassName={LUMUS_FORM_CLASS_NAMES.label}
												value={mandatoryScheduleDateRange}
												onChange={setMandatoryScheduleDateRange}
												minDate={mandatoryMonthBounds.start}
												maxDate={mandatoryMonthBounds.end}
												containerClassName="min-w-0 flex-1"
											/>
											<Checkbox.Group
												label="Situação"
												value={mandatoryStatusFilters}
												onChange={values => setMandatoryStatusFilters(values as HomeMandatoryItem['status'][])}
												classNames={MANTINE_HOME_FILTER_GROUP_CLASS_NAMES}
											>
												<Group grow gap="xs" className={webStyles.mandatoryStatusFilters}>
													<Checkbox value="pending" label="Pendentes" color="yellow" classNames={MANTINE_HOME_FILTER_CHECKBOX_CLASS_NAMES} />
													<Checkbox value="paid" label="Pagos" color="yellow" classNames={MANTINE_HOME_FILTER_CHECKBOX_CLASS_NAMES} />
													<Checkbox value="received" label="Recebidos" color="yellow" classNames={MANTINE_HOME_FILTER_CHECKBOX_CLASS_NAMES} />
												</Group>
											</Checkbox.Group>
										</Group>
									</MantineProvider>
									{overview.mandatoryLoading ? (
										<View className={`${webStyles.mandatoryColumns} ${compact ? webStyles.mandatoryColumnsCompact : ''}`}>
											<Skeleton
												className={webStyles.mandatorySkeleton}
												baseColor={skeletonBaseColor}
												highlightColor={skeletonHighlightColor}
											/>
											<Skeleton
												className={webStyles.mandatorySkeleton}
												baseColor={skeletonBaseColor}
												highlightColor={skeletonHighlightColor}
											/>
										</View>
									) : overview.error || overview.mandatoryError ? (
										<Text className={`${webStyles.inlineError} ${webStyles.errorText}`}>
											{overview.error || overview.mandatoryError}
										</Text>
									) : (
										<View className={`${webStyles.mandatoryColumns} ${compact ? webStyles.mandatoryColumnsCompact : ''}`}>
											<MandatoryScheduleColumn
												items={upcomingMandatoryExpenses}
												type="expense"
												palette={webDashboardPalette}
												hidden={shouldHideValues}
												isDarkMode={isDarkMode}
												onRegister={handleRegisterMandatory}
											/>
											<MandatoryScheduleColumn
												items={upcomingMandatoryGains}
												type="gain"
												palette={webDashboardPalette}
												hidden={shouldHideValues}
												isDarkMode={isDarkMode}
												onRegister={handleRegisterMandatory}
											/>
										</View>
									)}
									{overview.mandatoryIncomplete ? (
										<Text className={webStyles.inlineError}>Abra Ganhos obrigatórios ou Gastos obrigatórios para consultar todos.</Text>
									) : null}
								</View>

								<View
									className={webStyles.expenseChartSection}
								>
									<View className={webStyles.sectionHeading}>
										<Pressable
											className="min-h-touch flex-1 flex-row items-center justify-between gap-3 rounded-control pl-0 pr-2 lumus-focus"
											accessibilityRole="button"
											accessibilityState={{ expanded: isExpenseHistoryExpanded }}
											onPress={() => {
												if (!isExpenseHistoryExpanded) requestHistory();
												setIsExpenseHistoryExpanded(value => !value);
											}}
										>
											<Text className={webStyles.sectionHeadingText} style={{ color: webDashboardPalette.primaryText }}>Gastos por dia</Text>
											<Icon as={isExpenseHistoryExpanded ? ChevronUpIcon : ChevronDownIcon} className={isDarkMode ? "text-slate-400" : "text-slate-500"} />
										</Pressable>
										<InfoTip label="Informações sobre gastos por dia">
											Cada linha representa um dos últimos três meses. Os pontos aparecem somente nos dias que tiveram gastos.
										</InfoTip>
									</View>
									{isExpenseHistoryExpanded ? (overview.historyLoading ? (
										<Skeleton
											className={webStyles.expenseChartSkeleton}
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
									) : overview.error || overview.historyError ? (
										<Text className={`${webStyles.inlineError} ${webStyles.errorText}`}>{overview.error || overview.historyError}</Text>
									) : !hasExpenseHistory ? (
										<Text className={webStyles.emptyText} style={{ color: webDashboardPalette.primaryText }}>Nenhum gasto registrado nos últimos três meses.</Text>
									) : (
										<HomeExpenseLineChart
											months={expenseHistory}
											isDarkMode={isDarkMode}
											shouldHideValues={shouldHideValues}
											dom={{
												focusable: false,
												scrollEnabled: false,
												style: WEB_DASHBOARD_DOM_STYLES.expenseLineChart,
											}}
										/>
									)) : null}
								</View>

								<View
									className={webStyles.activityHeatmapSection}
								>
									<View className={webStyles.sectionHeading}>
										<Pressable
										className="min-h-touch flex-1 flex-row items-center justify-between gap-3 rounded-control pl-0 pr-2 lumus-focus"
											accessibilityRole="button"
											accessibilityState={{ expanded: isActivityHistoryExpanded }}
											onPress={() => {
												if (!isActivityHistoryExpanded) requestHistory();
												setIsActivityHistoryExpanded(value => !value);
											}}
										>
											<Text className={webStyles.sectionHeadingText} style={{ color: webDashboardPalette.primaryText }}>Atividade no ano</Text>
											<Icon as={isActivityHistoryExpanded ? ChevronUpIcon : ChevronDownIcon} className={isDarkMode ? "text-slate-400" : "text-slate-500"} />
										</Pressable>
										<InfoTip label="Informações sobre atividade no ano">
											Cada bloco representa um dia. A intensidade mostra quantos
											lançamentos financeiros confirmados foram feitos nele.
										</InfoTip>
									</View>
									{isActivityHistoryExpanded ? <>
										<Text className={webStyles.activityHeatmapHelper} style={{ color: webDashboardPalette.secondaryText }}>
											{!overview.historyLoaded || overview.historyLoading || overview.error || overview.historyError ? null : `${activityHeatmap.totalActions} ações registradas em ${activityHeatmap.startDate.slice(0, 4)}`}
										</Text>
										{overview.historyLoading ? (
											<Skeleton
												className={webStyles.activityHeatmapSkeleton}
												baseColor={skeletonBaseColor}
												highlightColor={skeletonHighlightColor}
											/>
										) : overview.error || overview.historyError ? (
											<Text className={`${webStyles.inlineError} ${webStyles.errorText}`}>{overview.error || overview.historyError}</Text>
										) : !activityHeatmap.totalActions ? (
											<Text className={webStyles.emptyText}>Nenhuma atividade registrada neste ano.</Text>
										) : (
											<HomeActivityHeatmap
												data={activityHeatmap.dailyActionCounts}
												startDate={activityHeatmap.startDate}
												endDate={activityHeatmap.endDate}
												isDarkMode={isDarkMode}
												dom={{
													focusable: false,
													scrollEnabled: false,
													style: WEB_DASHBOARD_DOM_STYLES.activityHeatmap,
												}}
											/>
										)}
									</> : null}
								</View>

								<BankMovementsScreen
									recentMovements={{
										items: movements.data.timelineMovements,
										banks: overview.data.bankBalances,
										loading: movements.loading,
										error: movements.error,
										cashIncomplete: movements.cashIncomplete,
										incomplete: movements.incomplete,
										reload,
									}}
								/>
							</View>
						</View>
					</View>
				</View>
			</ScrollView>
			<Navigator defaultValue={0} />
			<Modal isOpen={isMonthlyBalanceModalOpen} onClose={closeMonthlyBalance}>
				<ModalBackdrop />
				<ModalContent>
					<ModalHeader>
						<ModalTitle>Contas antigas em conciliação</ModalTitle>
						<ModalCloseButton onPress={closeMonthlyBalance} />
					</ModalHeader>
					<ModalBody>
						<Text style={{ color: webDashboardPalette.primaryText }}>
							Revise as contas antigas:{" "}
							{missingBanks.map((bank) => bank.name).join(", ")} O saldo não será estimado nem substituído por uma nova abertura.
						</Text>
					</ModalBody>
					<ModalFooter>
						<Button variant="outline" onPress={closeMonthlyBalance}>
							<ButtonText>Agora não</ButtonText>
						</Button>
						<Button
							onPress={() => {
								closeMonthlyBalance();
								navigateToRoute(APP_ROUTE_PATHS.bankMovements);
							}}
						>
							<ButtonText>Ver contas</ButtonText>
						</Button>
					</ModalFooter>
				</ModalContent>
			</Modal>
		</SafeAreaView>
	);
}

const BankSkeleton = ({
	palette,
	base,
	highlight,
}: {
	palette: BankCardPalette;
	base: string;
	highlight: string;
}) => (
	<View className={webStyles.bankCard}>
		<BankCardSurface palette={palette} className={webStyles.bankCard}>
			<View className={webStyles.bankCardContent}>
				<Skeleton
					baseColor={base}
					highlightColor={highlight}
					className={webStyles.skeletonShort}
				/>
				<Skeleton
					baseColor={base}
					highlightColor={highlight}
					className={webStyles.skeletonLong}
				/>
				<Skeleton
					baseColor={base}
					highlightColor={highlight}
					className={webStyles.skeletonBalance}
				/>
			</View>
		</BankCardSurface>
	</View>
);
const InvestmentSkeleton = ({ base }: { base: string }) => (
	<View className={webStyles.investmentSkeleton}>
		<Skeleton
			variant="circular"
			className={webStyles.skeletonDonut}
			baseColor={base}
		/>
		<Skeleton className={webStyles.skeletonShort} baseColor={base} />
	</View>
);
