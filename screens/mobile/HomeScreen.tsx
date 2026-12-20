import HomeActivityHeatmap from '@/components/uiverse/dashboard/home-activity-heatmap';
import HomeExpenseLineChart from '@/components/uiverse/dashboard/home-expense-line-chart';
import { formatCents } from '@/domain/money';
import type { HomeBankBalanceCard,HomeCashSummary } from '@/types/presentation/home';
import { LUMUS_CREDIT_MOVEMENT_TONE } from '@/design-system/tokens';
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
Platform,
Pressable,
RefreshControl,
ScrollView,
StatusBar,
TouchableOpacity,
View,
useWindowDimensions,
type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BankMovementsScreen from './BankMovementsScreen';
import HomeAccordionHeader from '@/components/mobile/dashboard/home-accordion-header';

import { useSharedValue } from 'react-native-reanimated';
import Carousel,{ Pagination,type ICarouselInstance } from 'react-native-reanimated-carousel';

import Navigator from '@/components/uiverse/navigation/navigator';
import { useHomeScreenData } from '@/hooks/useHomeScreenData';
import { useSession } from '@/hooks/useSession';

import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, Icon } from '@/components/ui/icon';

import { Button,ButtonText } from '@/components/ui/button';
import {
	Checkbox,
	CheckboxIcon,
	CheckboxIndicator,
	CheckboxLabel,
} from '@/components/ui/checkbox';
import { Image } from '@/components/ui/image';
import {
Modal,
ModalBackdrop,
ModalBody,
ModalCloseButton,
ModalContent,
ModalFooter,
ModalHeader,
ModalTitle,
} from '@/components/ui/modal';
import {
Popover,
PopoverBackdrop,
PopoverBody,
PopoverContent,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import {
BankCardSurface,
CASH_CARD_COLOR,
buildBankCardPalette,
mixHexColors,
normalizeHexColor,
type BankCardPalette,
} from '@/components/uiverse/banks/bank-card-surface';
import { HIDDEN_VALUE_PLACEHOLDER,useValueVisibility } from '@/contexts/ValueVisibilityContext';
import { PieChart } from 'react-native-gifted-charts';
import { getLumusMandatoryMovementTone } from '@/design-system/tokens';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import { ArrowDownCircle,ArrowUpCircle,CalendarDays,Info } from 'lucide-react-native';
import HomeScreenIllustration from '../../assets/UnDraw/homeScreen.svg';

import { useScreenStyles } from '@/hooks/useScreenStyle';
import { APP_ROUTE_PATHS,navigateToRoute } from '@/utils/navigation';
import { DateRangePickerField } from '@/components/uiverse/shared/date-picker';
import { getHomeMandatoryRegistrationDestination, type HomeMandatoryItem } from '@/utils/homeMandatorySchedule';
import { isWebDesktopLayout } from '@/utils/webLayout';

type HomeBankCarouselItem =
	| ({
		kind: 'bank';
	} & HomeBankBalanceCard)
	| ({
		kind: 'cash';
	} & HomeCashSummary);

const INVESTMENT_PIE_COLOR_PALETTE = ['#FACC15', '#F59E0B', '#FDE047', '#EAB308', '#FBBF24', '#CA8A04', '#FCD34D', '#D97706'];
const INVESTMENT_CHART_INITIAL_ANGLE = -Math.PI / 2;
const INVESTMENT_CHART_PADDING_HORIZONTAL = 28;
const INVESTMENT_CHART_PADDING_VERTICAL = 12;
const INVESTMENT_CHART_TOUCH_OUTER_TOLERANCE = 8;
const INVESTMENT_CHART_TOUCH_INNER_TOLERANCE = 6;
const HOME_BANK_OVERVIEW_SKELETON_CARD_COLOR = '#334155';
const HOME_MANDATORY_DATE_FORMAT = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const extractFirstName = (value: unknown) => {
	if (typeof value !== 'string') {
		return null;
	}

	const trimmedValue = value.trim();
	if (!trimmedValue) {
		return null;
	}

	return trimmedValue.split(/\s+/)[0] ?? null;
};

const formatHomeMandatoryDate = (date: Date) =>
	HOME_MANDATORY_DATE_FORMAT.format(date);

const formatHomeMandatoryDueDate = (item: HomeMandatoryItem) => {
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

	if (daysUntilDue === 0) return 'Hoje';
	if (daysUntilDue === 1) return 'Amanhã';
	return formatHomeMandatoryDate(item.dueDate);
};

const toHomeDateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const getHomeMandatoryMonthBounds = () => {
	const today = new Date();
	return {
		start: toHomeDateKey(new Date(today.getFullYear(), today.getMonth(), 1)),
		end: toHomeDateKey(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
	};
};

const hexToRgba = (hexColor: string, alpha: number) => {
	const normalizedHex = normalizeHexColor(hexColor);
	if (!normalizedHex) {
		return null;
	}

	const red = Number.parseInt(normalizedHex.slice(1, 3), 16);
	const green = Number.parseInt(normalizedHex.slice(3, 5), 16);
	const blue = Number.parseInt(normalizedHex.slice(5, 7), 16);
	return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
};

// Mantém a timeline da Home alinhada ao padrão visual documentado em [[Dashboard Home]].

const HomeBankOverviewSkeleton = ({
	bankCarouselWidth,
	bankCarouselHeight,
	bankCarouselItemSpacing,
	cardPalette,
	skeletonBaseColor,
	skeletonHighlightColor,
	paginationBaseColor,
	paginationHighlightColor,
}: {
	bankCarouselWidth: number;
	bankCarouselHeight: number;
	bankCarouselItemSpacing: number;
	cardPalette: BankCardPalette;
	skeletonBaseColor: string;
	skeletonHighlightColor: string;
	paginationBaseColor: string;
	paginationHighlightColor: string;
}) => (
	<View style={{ width: bankCarouselWidth, marginTop: 16 }}>
		<View style={{ paddingHorizontal: bankCarouselItemSpacing / 2 }}>
			<BankCardSurface palette={cardPalette} style={{ height: bankCarouselHeight }}>
				<VStack className="flex-1 justify-between">
					<VStack className="gap-1">
						<Skeleton
							className="h-3 w-14"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
						<Skeleton
							className="h-6 w-32"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
					</VStack>

					<VStack className="mt-4 gap-1">
						<Skeleton
							className="h-3 w-24"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
						<Skeleton
							className="h-6 w-36"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>

						<HStack className="mt-4 items-end justify-between gap-4">
							<VStack className="flex-1 gap-1">
								<Skeleton
									className="h-3 w-16"
									baseColor={skeletonBaseColor}
									highlightColor={skeletonHighlightColor}
								/>
								<Skeleton
									className="h-5 w-24"
									baseColor={skeletonBaseColor}
									highlightColor={skeletonHighlightColor}
								/>
							</VStack>

							<VStack className="flex-1 items-end gap-1">
								<Skeleton
									className="h-3 w-16"
									baseColor={skeletonBaseColor}
									highlightColor={skeletonHighlightColor}
								/>
								<Skeleton
									className="h-5 w-24"
									baseColor={skeletonBaseColor}
									highlightColor={skeletonHighlightColor}
								/>
							</VStack>
						</HStack>
					</VStack>
				</VStack>
			</BankCardSurface>
		</View>

		<HStack className="mt-3 items-center justify-center gap-2">
			{Array.from({ length: 3 }).map((_, index) => (
				<Skeleton
					key={`bank-carousel-skeleton-dot-${index}`}
					variant="circular"
					className="h-2.5 w-2.5"
					baseColor={paginationBaseColor}
					highlightColor={paginationHighlightColor}
				/>
			))}
		</HStack>
	</View>
);

const HomeInvestmentSkeleton = ({
	investmentChartContainerWidth,
	investmentChartWidth,
	investmentChartHeight,
	surfaceBackground,
}: {
	investmentChartContainerWidth: number;
	investmentChartWidth: number;
	investmentChartHeight: number;
	surfaceBackground: string;
}) => {
	const donutSize = Math.max(Math.min(investmentChartWidth - 28, investmentChartHeight - 12), 120);
	const innerCircleSize = Math.max(donutSize - 72, 58);
	const chartOffset = Math.max((investmentChartContainerWidth - investmentChartWidth) / 2, 0);

	return (
		<View style={{ width: investmentChartContainerWidth, marginTop: 12 }}>
			<View
				style={{
					width: investmentChartContainerWidth,
					height: investmentChartHeight,
					position: 'relative',
				}}
			>
				<View
					style={{
						position: 'absolute',
						top: 0,
						left: chartOffset,
						width: investmentChartWidth,
						height: investmentChartHeight,
						alignItems: 'center',
						justifyContent: 'center',
					}}
				>
					<Skeleton variant="circular" style={{ width: donutSize, height: donutSize }} />
					<View
						pointerEvents="none"
						style={{
							position: 'absolute',
							width: innerCircleSize,
							height: innerCircleSize,
							borderRadius: 999,
							backgroundColor: surfaceBackground,
						}}
					/>

					<VStack className="absolute items-center gap-2">
						<Skeleton className="h-3 w-14" />
						<Skeleton className="h-8 w-10" />
						<Skeleton className="h-3 w-24" />
					</VStack>
				</View>
			</View>

			<HStack className="mt-6 items-start justify-between">
				<VStack className="flex-1 gap-2" style={{ paddingRight: 12 }}>
					<Skeleton className="h-3 w-20" />
					<Skeleton className="h-7 w-28" />
				</VStack>

				<VStack className="flex-1 items-end gap-2" style={{ paddingLeft: 12 }}>
					<Skeleton className="h-3 w-20" />
					<Skeleton className="h-7 w-28" />
				</VStack>
			</HStack>
		</View>
	);
};

export default function HomeScreen() {
	const { width: windowWidth } = useWindowDimensions();
	const isDesktopWeb = isWebDesktopLayout(Platform.OS, windowWidth);
	const bankCarouselRef = React.useRef<ICarouselInstance>(null);
	const bankCarouselProgress = useSharedValue(0);
	const { shouldHideValues } = useValueVisibility();
	const [bankOverviewWidth, setBankOverviewWidth] = React.useState<number | null>(null);
	const bankCarouselWidth = Math.max(
		isDesktopWeb ? (bankOverviewWidth ?? Math.max((windowWidth - 400) / 2, 1)) : windowWidth - 48,
		1,
	);
	const investmentChartContainerWidth = bankCarouselWidth;
	const bankCarouselHeight = 176;
	const bankCarouselItemSpacing = 16;
	const { user, profile } = useSession();
	const currentUserId = user?.uid ?? null;
	const authDisplayFirstName = extractFirstName(profile?.name || user?.displayName);
	const [isExpenseHistoryExpanded, setIsExpenseHistoryExpanded] = React.useState(false);
	const [isActivityHistoryExpanded, setIsActivityHistoryExpanded] = React.useState(false);
	const shouldLoadHistory = isExpenseHistoryExpanded || isActivityHistoryExpanded;
	const { overview, movements, investments, reload, requestHistory } = useHomeScreenData(currentUserId, shouldLoadHistory);
	const mandatoryMonthBounds = React.useMemo(getHomeMandatoryMonthBounds, []);
	const [mandatoryScheduleDateRange, setMandatoryScheduleDateRange] = React.useState<[string | null, string | null]>([
		mandatoryMonthBounds.start,
		mandatoryMonthBounds.end,
	]);
	const [mandatoryStatusFilters, setMandatoryStatusFilters] = React.useState<HomeMandatoryItem['status'][]>([
		'pending', 'paid', 'received',
	]);
	const [expandedMandatoryItemId, setExpandedMandatoryItemId] = React.useState<string | null>(null);

	const {
		isDarkMode,
		surfaceBackground,
		cardBackground,
		bodyText,
		helperText,
		heroHeight,
		infoCardStyle,
		insets,
		modalContentClassName,
		submitButtonCancelClassName,
		submitButtonClassName,
		submitButtonTextClassName,
		skeletonBaseColor,
		skeletonHighlightColor,
		webDashboardClassNames,
	} = useScreenStyles();
	const renderInfoTip = (label: string, content: string) => (
		<Popover
			placement="bottom"
			size="md"
			offset={0}
			shouldFlip
			focusScope={false}
			trapFocus={false}
			trigger={triggerProps => (
				<Pressable
					{...triggerProps}
					hitSlop={8}
					accessibilityRole="button"
					accessibilityLabel={label}
					className={webDashboardClassNames.infoButton}
				>
					<Info size={14} color={isDarkMode ? '#94A3B8' : '#64748B'} />
				</Pressable>
			)}
		>
			<PopoverBackdrop className="bg-transparent" />
			<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
				<PopoverBody className="px-3 py-3">
					<Text className={`${bodyText} text-xs leading-5`}>{content}</Text>
				</PopoverBody>
			</PopoverContent>
		</Popover>
	);

	const [isMonthlyBalanceModalOpen, setIsMonthlyBalanceModalOpen] = React.useState(false);
	const [dismissedMonthlyBalancePromptKey, setDismissedMonthlyBalancePromptKey] = React.useState<string | null>(null);
	const [currentUserFirstName] = React.useState<string | null>(authDisplayFirstName);
	const homeReadError = overview.error || overview.warning;
	const [isRefreshing, setIsRefreshing] = React.useState(false);
	const [selectedInvestmentPopoverTarget, setSelectedInvestmentPopoverTarget] = React.useState<{
		investmentId: string;
		anchorX: number;
		anchorY: number;
	} | null>(null);

	const greetingFirstName = currentUserFirstName ?? authDisplayFirstName ?? 'Usuário';

	const formatCurrencyBRL = React.useCallback(
		(valueInCents: number) => {
			if (shouldHideValues) {
				return HIDDEN_VALUE_PLACEHOLDER;
			}

			return formatCents(valueInCents);
		},
		[shouldHideValues],
	);

	const filteredMandatoryItems = React.useMemo(() => {
		const [selectedStart, selectedEnd] = mandatoryScheduleDateRange;
		const start = selectedStart ?? mandatoryMonthBounds.start;
		const end = selectedEnd ?? selectedStart ?? mandatoryMonthBounds.end;
		return overview.data.upcomingMandatoryItems.filter(item => {
			const itemDate = toHomeDateKey(item.dueDate);
			return mandatoryStatusFilters.includes(item.status) && itemDate >= start && itemDate <= end;
		});
	}, [overview.data.upcomingMandatoryItems, mandatoryStatusFilters, mandatoryScheduleDateRange, mandatoryMonthBounds]);

	const handleMandatoryStatusChange = React.useCallback((status: HomeMandatoryItem['status'], checked: boolean) => {
		setMandatoryStatusFilters(current => checked
			? current.includes(status) ? current : [...current, status]
			: current.filter(item => item !== status));
	}, []);

	const handleRegisterMandatory = React.useCallback((item: HomeMandatoryItem) => {
		const destination = getHomeMandatoryRegistrationDestination(item);
		if (destination) navigateToRoute(destination.pathname, destination.params);
	}, []);

	const handleDismissInvestmentPopover = React.useCallback(() => {
		setSelectedInvestmentPopoverTarget(null);
	}, []);

	const handleRefresh = React.useCallback(async () => {
		setIsRefreshing(true);
		try {
			await reload();
		} finally {
			setIsRefreshing(false);
		}
	}, [reload]);

	const bankBalances = overview.data.bankBalances;
	const cashSummary = overview.data.cashSummary;
	const currentMonthExpensesByBankId = overview.data.currentMonthExpensesByBankId;
	const currentMonthGainsByBankId = overview.data.currentMonthGainsByBankId;

	const investmentPortfolio = investments.data.portfolio;
	// Segue [[Balanço Mensal]]: banco sem snapshot do mês corrente não tem saldo confiável.
	const missingMonthlyBalanceBanks = React.useMemo(
		() => bankBalances.filter(bank => bank.balanceInCents === null),
		[bankBalances],
	);
	const monthlyBalancePromptKey = React.useMemo(() => {
		if (missingMonthlyBalanceBanks.length === 0) {
			return null;
		}

		return [...missingMonthlyBalanceBanks]
			.map(bank => bank.id)
			.sort((left, right) => left.localeCompare(right))
			.join('|');
	}, [missingMonthlyBalanceBanks]);
	const currentMonthReferenceLabel = React.useMemo(
		() =>
			new Intl.DateTimeFormat('pt-BR', {
				month: 'long',
				year: 'numeric',
			}).format(new Date()),
		[],
	);
	const missingMonthlyBalanceBankNamesPreview = React.useMemo(() => {
		const visibleBankNames = missingMonthlyBalanceBanks.slice(0, 3).map(bank => bank.name);
		const remainingCount = missingMonthlyBalanceBanks.length - visibleBankNames.length;

		if (remainingCount <= 0) {
			return visibleBankNames.join(', ');
		}

		return `${visibleBankNames.join(', ')} e mais ${remainingCount}`;
	}, [missingMonthlyBalanceBanks]);
	const bankCarouselItems = React.useMemo<HomeBankCarouselItem[]>(() => {
		const bankItems = bankBalances.map<HomeBankCarouselItem>(bank => ({
			...bank,
			kind: 'bank',
		}));

		if (!cashSummary) {
			return bankItems;
		}

		return [
			...bankItems,
			{
				...cashSummary,
				kind: 'cash',
			},
		];
	}, [bankBalances, cashSummary]);

	const handleOpenBankCarouselItem = React.useCallback((item: HomeBankCarouselItem) => {
		if (item.kind === 'cash') {
			navigateToRoute(APP_ROUTE_PATHS.bankMovements, {
				cashView: 'true',
			});
			return;
		}

		navigateToRoute(APP_ROUTE_PATHS.bankMovements, {
			bankId: item.id,
			bankSource: item.source,
		});
	}, []);

	const investmentPalette = React.useMemo(
		() => ({
			title: isDarkMode ? '#F8FAFC' : '#0F172A',
			subtitle: isDarkMode ? '#94A3B8' : '#64748B',
			chartCenterBackground: isDarkMode ? '#081120' : '#FFFFFF',
			simulatedColor: isDarkMode ? '#34D399' : '#059669',
		}),
		[isDarkMode],
	);
	const bankOverviewSkeletonPalette = React.useMemo(
		() => buildBankCardPalette(HOME_BANK_OVERVIEW_SKELETON_CARD_COLOR, isDarkMode),
		[isDarkMode],
	);

	const investmentCountLabel = investmentPortfolio.investmentCount === 1 ? 'investimento' : 'investimentos';
	const shouldShowInvestmentSection =
		investments.loading || Boolean(investments.error) || investmentPortfolio.investmentCount > 0;
	const investmentDistributionItems = React.useMemo(
		() =>
			[...investmentPortfolio.items]
				.filter(investment => investment.currentBaseValueInCents > 0)
				.sort((left, right) => right.currentBaseValueInCents - left.currentBaseValueInCents),
		[investmentPortfolio.items],
	);
	const investmentChartRadius = React.useMemo(
		() => Math.max(92, Math.min(124, (windowWidth - 112) / 2)),
		[windowWidth],
	);
	const investmentChartInnerRadius = React.useMemo(
		() => Math.max(58, investmentChartRadius - 36),
		[investmentChartRadius],
	);
	const investmentChartWidth = React.useMemo(
		() => investmentChartRadius * 2 + INVESTMENT_CHART_PADDING_HORIZONTAL,
		[investmentChartRadius],
	);
	const investmentChartHeight = React.useMemo(
		() => investmentChartRadius * 2 + INVESTMENT_CHART_PADDING_VERTICAL,
		[investmentChartRadius],
	);
	const investmentChartOffset = Math.max(
		(investmentChartContainerWidth - investmentChartWidth) / 2,
		0,
	);
	const investmentDistributionTotalInCents = React.useMemo(
		() =>
			investmentDistributionItems.reduce(
				(accumulator, investment) => accumulator + investment.currentBaseValueInCents,
				0,
			),
		[investmentDistributionItems],
	);
	const investmentDonutChartData = React.useMemo(
		() =>
			investmentDistributionItems.map((investment, index) => {
				const color = INVESTMENT_PIE_COLOR_PALETTE[index % INVESTMENT_PIE_COLOR_PALETTE.length];
				return {
					value: Number((investment.currentBaseValueInCents / 100).toFixed(2)),
					color,
					gradientCenterColor:
						mixHexColors(color, investmentPalette.chartCenterBackground, isDarkMode ? 0.2 : 0.5) ?? color,
					strokeColor: surfaceBackground,
					strokeWidth: 6,
					text: investment.name,
				};
			}),
		[
			investmentDistributionItems,
			investmentPalette.chartCenterBackground,
			isDarkMode,
			surfaceBackground,
		],
	);
	const hasInvestmentDonutData = investmentDonutChartData.length > 0;
	const selectedInvestmentPopoverInvestment = React.useMemo(() => {
		if (!selectedInvestmentPopoverTarget) {
			return null;
		}

		return (
			investmentDistributionItems.find(
				investment => investment.id === selectedInvestmentPopoverTarget.investmentId,
			) ?? null
		);
	}, [investmentDistributionItems, selectedInvestmentPopoverTarget]);

	React.useEffect(() => {
		if (overview.loading) {
			setDismissedMonthlyBalancePromptKey(null);
			setIsMonthlyBalanceModalOpen(false);
		}
	}, [overview.loading]);

	React.useEffect(() => {
		if (
			overview.loading ||
			overview.error ||
			!monthlyBalancePromptKey ||
			dismissedMonthlyBalancePromptKey === monthlyBalancePromptKey
		) {
			return;
		}

		// Legacy ambiguity is explained inline; never prompt another opening.
		setIsMonthlyBalanceModalOpen(false);
	}, [
		dismissedMonthlyBalancePromptKey,
		monthlyBalancePromptKey,
		overview.error,
		overview.loading,
	]);

	const handleCloseMonthlyBalanceModal = React.useCallback(() => {
		if (monthlyBalancePromptKey) {
			setDismissedMonthlyBalancePromptKey(monthlyBalancePromptKey);
		}

		setIsMonthlyBalanceModalOpen(false);
	}, [monthlyBalancePromptKey]);

	const handleOpenMonthlyBalanceRegistration = React.useCallback(() => {
		if (monthlyBalancePromptKey) {
			setDismissedMonthlyBalancePromptKey(monthlyBalancePromptKey);
		}

		setIsMonthlyBalanceModalOpen(false);
		navigateToRoute(APP_ROUTE_PATHS.bankMovements);
	}, [monthlyBalancePromptKey]);

	const selectedInvestmentPopoverColor = React.useMemo(() => {
		if (!selectedInvestmentPopoverInvestment) {
			return null;
		}

		const selectedIndex = investmentDistributionItems.findIndex(
			investment => investment.id === selectedInvestmentPopoverInvestment.id,
		);
		if (selectedIndex < 0) {
			return null;
		}

		return INVESTMENT_PIE_COLOR_PALETTE[selectedIndex % INVESTMENT_PIE_COLOR_PALETTE.length];
	}, [investmentDistributionItems, selectedInvestmentPopoverInvestment]);
	const selectedInvestmentPopoverPalette = React.useMemo(() => {
		const accentColor = selectedInvestmentPopoverColor ?? INVESTMENT_PIE_COLOR_PALETTE[0];

		return {
			backgroundColor: accentColor,
			borderColor: accentColor,
			textPrimary: '#FFFFFF',
			textSecondary: 'rgba(255,255,255,0.78)',
			shadowColor: hexToRgba(accentColor, isDarkMode ? 0.38 : 0.22) ?? accentColor,
		};
	}, [isDarkMode, selectedInvestmentPopoverColor]);
	const monthlyBalanceModalPalette = React.useMemo(
		() => ({
			iconBackground: isDarkMode ? 'rgba(250, 204, 21, 0.16)' : '#FEF9C3',
			iconColor: isDarkMode ? '#FDE047' : '#CA8A04',
			submitIconColor: isDarkMode ? '#0F172A' : '#FFFFFF',
		}),
		[isDarkMode],
	);

	React.useEffect(() => {
		if (!selectedInvestmentPopoverTarget) {
			return;
		}

		const stillExists = investmentDistributionItems.some(
			investment => investment.id === selectedInvestmentPopoverTarget.investmentId,
		);
		if (!stillExists) {
			setSelectedInvestmentPopoverTarget(null);
		}
	}, [investmentDistributionItems, selectedInvestmentPopoverTarget]);

	const handlePressInvestmentChart = React.useCallback(
		(event: GestureResponderEvent) => {
			if (investmentDistributionItems.length === 0 || investmentDistributionTotalInCents <= 0) {
				return;
			}

			const centerX = investmentChartContainerWidth / 2;
			const centerY = investmentChartHeight / 2;
			const locationX = event.nativeEvent.locationX;
			const locationY = event.nativeEvent.locationY;
			const deltaX = locationX - centerX;
			const deltaY = locationY - centerY;
			const distanceFromCenter = Math.sqrt(deltaX ** 2 + deltaY ** 2);

			if (
				distanceFromCenter > investmentChartRadius + INVESTMENT_CHART_TOUCH_OUTER_TOLERANCE ||
				distanceFromCenter < Math.max(investmentChartInnerRadius - INVESTMENT_CHART_TOUCH_INNER_TOLERANCE, 0)
			) {
				return;
			}

			const fullCircle = Math.PI * 2;
			const normalizedStartAngle =
				((INVESTMENT_CHART_INITIAL_ANGLE % fullCircle) + fullCircle) % fullCircle;
			const touchAngle = ((Math.atan2(deltaX, -deltaY) % fullCircle) + fullCircle) % fullCircle;
			const relativeAngle = (touchAngle - normalizedStartAngle + fullCircle) % fullCircle;

			let cumulativeAngle = 0;
			let selectedInvestment = investmentDistributionItems[investmentDistributionItems.length - 1] ?? null;

			for (const investment of investmentDistributionItems) {
				const sliceAngle = (investment.currentBaseValueInCents / investmentDistributionTotalInCents) * fullCircle;
				if (relativeAngle <= cumulativeAngle + sliceAngle) {
					selectedInvestment = investment;
					break;
				}
				cumulativeAngle += sliceAngle;
			}

			if (!selectedInvestment) {
				return;
			}

			setSelectedInvestmentPopoverTarget({
				investmentId: selectedInvestment.id,
				anchorX: locationX,
				anchorY: locationY,
			});
		},
		[
			investmentChartHeight,
			investmentChartInnerRadius,
			investmentChartRadius,
			investmentChartContainerWidth,
			investmentChartWidth,
			investmentDistributionItems,
			investmentDistributionTotalInCents,
		],
	);

	return (
		<SafeAreaView
			className="flex-1"
			edges={['left', 'right', 'bottom']}
			style={{ backgroundColor: surfaceBackground }}
		>
			<StatusBar
				barStyle={isDarkMode ? 'light-content' : 'dark-content'}
			/>

			<View className="flex-1" style={{ backgroundColor: surfaceBackground }}>
				<View
					className={`absolute top-0 left-0 right-0 ${cardBackground}`}
					style={{ height: heroHeight }}
				>
					<Image
						source={LoginWallpaper}
						alt="Background da tela inicial"
						className="w-full h-full rounded-b-3xl absolute"
						resizeMode="cover"
					/>

					<VStack
						className="w-full h-full items-center justify-start px-6 gap-4"
						style={{ paddingTop: insets.top + 24 }}
					>
						<Heading size="xl" className="text-white text-center">
							Olá, {greetingFirstName}! Esse é seu resumo financeiro.
						</Heading>
						<HomeScreenIllustration width="40%" height="40%" className="opacity-90" />
					</VStack>
				</View>

				<View
					className={`flex-1 rounded-t-3xl ${cardBackground} px-6 pb-1 ${webDashboardClassNames.webSheet}`}
					style={{
						marginTop: heroHeight - 64,
					}}
				>
					<View
						className={`flex-1 w-full ${webDashboardClassNames.webContentFrame} ${webDashboardClassNames.webContentPadding}`}
					>
						<ScrollView
							className="flex-1 w-full"
							contentContainerStyle={{ paddingBottom: 16 }}
							showsVerticalScrollIndicator={false}
							onScrollBeginDrag={handleDismissInvestmentPopover}
							onMomentumScrollBegin={handleDismissInvestmentPopover}
							refreshControl={
								<RefreshControl
									refreshing={isRefreshing}
									onRefresh={() => void handleRefresh()}
									tintColor="#FACC15"
								/>
							}
						>
							{homeReadError ? (
								<View className="mb-4">
									<Text accessibilityRole="alert" className="text-sm text-error-600 dark:text-error-400">{homeReadError}</Text>
								</View>
							) : null}
							<View
								style={{
									flexDirection: isDesktopWeb ? 'row' : 'column',
									alignItems: 'flex-start',
									gap: isDesktopWeb ? 24 : 0,
								}}
							>
								<View
									className="mb-6 mt-4"
									style={isDesktopWeb ? { flex: 1, minWidth: 0 } : undefined}
									onLayout={event => {
										if (!isDesktopWeb) {
											return;
										}

										const nextWidth = Math.round(event.nativeEvent.layout.width);
										setBankOverviewWidth(current => (current === nextWidth ? current : nextWidth));
									}}
								>
								<VStack className="pr-2 pb-3">
									<HStack className="gap-1 items-center">
										<Heading
											className={webDashboardClassNames.sectionHeadingText}
											size="lg"
										>
											Meus Bancos e Dinheiro
										</Heading>

										<Popover
											placement="bottom"
											size="md"
											offset={0}
											shouldFlip
											focusScope={false}
											trapFocus={false}
											trigger={triggerProps => (
												<Pressable
													{...triggerProps}
													hitSlop={8}
													accessibilityRole="button"
													accessibilityLabel="Informações sobre bancos e dinheiro"
												>
													<Info
														size={14}
														color={isDarkMode ? '#94A3B8' : '#64748B'}
														style={{ marginLeft: 4 }}
													/>
												</Pressable>
											)}
										>
											<PopoverBackdrop className="bg-transparent" />
											<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
												<PopoverBody className="px-3 py-3">
													<Text className={`${bodyText} text-xs leading-5`}>
														Exibimos aqui um resumo dos seus bancos e do dinheiro em espécie que você registrou. Toque em cada cartão para ver detalhes e movimentações específicas de cada um.
														Se você não vê um banco ou valor que espera, verifique se eles estão registrados corretamente na seção de movimentações bancárias. Os dados aqui refletem o que foi registrado lá.
													</Text>
												</PopoverBody>
											</PopoverContent>
										</Popover>
									</HStack>
								</VStack>

								{overview.loading && bankCarouselItems.length === 0 ? (
									<HomeBankOverviewSkeleton
										bankCarouselWidth={bankCarouselWidth}
										bankCarouselHeight={bankCarouselHeight}
										bankCarouselItemSpacing={bankCarouselItemSpacing}
										cardPalette={bankOverviewSkeletonPalette}
										skeletonBaseColor={skeletonBaseColor}
										skeletonHighlightColor={skeletonHighlightColor}
										paginationBaseColor={skeletonBaseColor}
										paginationHighlightColor={skeletonHighlightColor}
									/>
								) : overview.error ? (
									<Text className="mt-4 text-sm text-red-600 dark:text-red-400">{overview.error}</Text>
								) : bankCarouselItems.length > 0 ? (
									<View className="mt-4">
										<Carousel
											ref={bankCarouselRef}
											width={bankCarouselWidth}
											height={bankCarouselHeight}
											data={bankCarouselItems}
											loop={bankCarouselItems.length > 1}
											enabled={bankCarouselItems.length > 1}
											pagingEnabled
											snapEnabled
											onProgressChange={bankCarouselProgress}
											renderItem={({ item }) => {
												const monthlyExpenseInCents =
													item.kind === 'cash'
														? item.currentMonthExpensesInCents
														: overview.monthly ? currentMonthExpensesByBankId[item.id] ?? 0 : null;
												const monthlyGainInCents =
													item.kind === 'cash'
														? item.currentMonthGainsInCents
														: overview.monthly ? currentMonthGainsByBankId[item.id] ?? 0 : null;
												const cardPalette = buildBankCardPalette(
													item.kind === 'cash' ? CASH_CARD_COLOR : item.colorHex,
													isDarkMode,
												);

												return (
													<View
														style={{
															flex: 1,
															paddingHorizontal: bankCarouselItemSpacing / 2,
														}}
													>
															<TouchableOpacity
																activeOpacity={0.94}
																accessibilityRole="button"
																accessibilityLabel={`Abrir ${item.name}`}
																style={{ flex: 1 }}
																onPress={() => handleOpenBankCarouselItem(item)}
															>
															<BankCardSurface palette={cardPalette} style={{ flex: 1 }}>
																<VStack className="flex-1 justify-between">
																	<VStack className="gap-1">
																		<Text
																			className="text-xs uppercase tracking-wide"
																			style={{ color: cardPalette.textSecondary }}
																		>
																			{item.kind === 'cash' ? 'Carteira' : 'Banco'}
																		</Text>
																		<Heading size="lg" style={{ color: cardPalette.textPrimary }}>
																			{item.name}
																		</Heading>
																	</VStack>

																	<VStack className="gap-1 mt-4">
																		<Text
																			className="text-xs uppercase tracking-wide"
																			style={{ color: cardPalette.textSecondary }}
																		>
																			{item.kind === 'cash' ? 'Saldo no mês' : 'Saldo atual'}
																		</Text>
																		<Heading size="md" style={{ color: cardPalette.textPrimary }}>
																			{item.balanceInCents === null
																				? 'Saldo indisponível'
																				: formatCurrencyBRL(item.balanceInCents)}
																		</Heading>
																	</VStack>

																	<HStack className="mt-4 justify-between items-end gap-4">
																		<VStack className="flex-1 gap-1">
																			<Text
																				className="text-xs uppercase tracking-wide"
																				style={{ color: cardPalette.textSecondary }}
																			>
																				Gastos
																			</Text>
																			<Text
																				className="font-semibold"
																				style={{ color: cardPalette.expenseColor }}
																			>
																				{monthlyExpenseInCents === null ? 'Indisponível' : formatCurrencyBRL(monthlyExpenseInCents)}
																			</Text>
																		</VStack>
												{item.kind !== 'cash' ? (
													<VStack className="flex-1 gap-1 items-center">
														<Text className="text-xs uppercase tracking-wide" style={{ color: cardPalette.textSecondary }}>Fatura</Text>
														<Text className="font-semibold" style={{ color: LUMUS_CREDIT_MOVEMENT_TONE.accentColor }}>
															{item.creditOutstandingInCents === null || item.creditOutstandingInCents === undefined
																? 'Indisponível' : formatCurrencyBRL(item.creditOutstandingInCents)}
														</Text>
										<Text className="text-xs" style={{ color: cardPalette.textSecondary }}>
											{item.creditPurchaseCount === null || item.creditPurchaseCount === undefined
												? 'Indisponível' : shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : `${item.creditPurchaseCount} ${item.creditPurchaseCount === 1 ? 'compra em aberto' : 'compras em aberto'}`}
										</Text>
													</VStack>
												) : null}

																		<VStack className="flex-1 gap-1 items-end">
																			<Text
																				className="text-xs uppercase tracking-wide"
																				style={{ color: cardPalette.textSecondary }}
																			>
																				Ganhos
																			</Text>
																			<Text
																				className="font-semibold"
																				style={{ color: cardPalette.gainColor }}
																			>
																				{monthlyGainInCents === null ? 'Indisponível' : formatCurrencyBRL(monthlyGainInCents)}
																			</Text>
																		</VStack>
																	</HStack>
																</VStack>
															</BankCardSurface>
														</TouchableOpacity>
													</View>
												);
											}}
										/>

										<Pagination.Basic
											progress={bankCarouselProgress}
											data={bankCarouselItems}
											onPress={index =>
												bankCarouselRef.current?.scrollTo({ index, animated: true })
											}
											dotStyle={{
												backgroundColor: isDarkMode ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)',
												borderRadius: 50,
											}}
											activeDotStyle={{
												backgroundColor: isDarkMode ? '#ffffff' : '#0f172a',
											}}
											containerStyle={{ gap: 5, marginTop: 10 }}
										/>
									</View>
								) : (
									<Text className="mt-4 text-slate-500 dark:text-slate-400">
										Nenhum dado disponível no momento.
									</Text>
								)}
							</View>

								{shouldShowInvestmentSection ? (
								<View
									className="mb-6"
									style={isDesktopWeb ? { flex: 1, minWidth: 0, marginTop: 16 } : undefined}
								>
								<VStack className="pr-2 pb-3">
									<HStack className="gap-1 items-center">
										<Heading
											className={webDashboardClassNames.sectionHeadingText}
											size="lg"
										>
											Investimentos
										</Heading>

										<Popover
											placement="bottom"
											size="md"
											offset={0}
											shouldFlip
											focusScope={false}
											trapFocus={false}
											trigger={triggerProps => (
												<Pressable
													{...triggerProps}
													hitSlop={8}
													accessibilityRole="button"
													accessibilityLabel="Informações sobre investimentos"
												>
													<Info
														size={14}
														color={isDarkMode ? '#94A3B8' : '#64748B'}
														style={{ marginLeft: 4 }}
													/>
												</Pressable>
											)}
										>
											<PopoverBackdrop className="bg-transparent" />
											<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
												<PopoverBody className="px-3 py-3">
													<Text className={`${bodyText} text-xs leading-5`}>
														Exibimos aqui um resumo dos seus investimentos registrados. O gráfico de distribuição é baseado no valor atual/base dos investimentos, então se algum investimento não possui esse valor registrado ou ele é zero, ele não aparecerá na distribuição. Toque em cada fatia do gráfico para ver o valor atual/base de cada investimento.
														Se você não vê um investimento que espera, verifique se ele está registrado corretamente na seção de investimentos. Os dados aqui refletem o que foi registrado lá.
														{investments.data.projectionStatus === 'confirmed_only' ? ' Os valores são confirmados, sem projeção adicional de rendimento.' : ''}
													</Text>
												</PopoverBody>
											</PopoverContent>
										</Popover>
									</HStack>
								</VStack>

									<View style={{ marginTop: 8 }}>
										{investments.error ? (
											<Text accessibilityRole="alert" style={{ color: investmentPalette.subtitle }}>
												{investments.error}
											</Text>
					) : investments.loading && investmentPortfolio.investmentCount === 0 ? (
						<HomeInvestmentSkeleton
							investmentChartContainerWidth={investmentChartContainerWidth}
							investmentChartWidth={investmentChartWidth}
							investmentChartHeight={investmentChartHeight}
							surfaceBackground={surfaceBackground}
						/>
									) : investmentPortfolio.investmentCount === 0 ? (
										<Text style={{ color: investmentPalette.subtitle }}>
											Nenhum investimento disponível para consulta neste contexto.
										</Text>
									) : !hasInvestmentDonutData ? (
										<Text style={{ color: investmentPalette.subtitle }}>
											Os investimentos cadastrados ainda não possuem valor atual/base para exibir a
											distribuição.
										</Text>
									) : (
										<>
											<View className="mt-2 items-center justify-center" style={{ width: '100%' }}>
												<View
														style={{
															width: investmentChartContainerWidth,
															height: investmentChartHeight,
															alignSelf: 'center',
															position: 'relative',
															overflow: 'visible',
														}}
												>
													{selectedInvestmentPopoverTarget && selectedInvestmentPopoverInvestment ? (
														<Popover
															isOpen
															onClose={() => setSelectedInvestmentPopoverTarget(null)}
															placement="top"
															size="sm"
															offset={-24}
															shouldFlip
															focusScope={false}
															trapFocus={false}
															trigger={triggerProps => (
																<View
																	ref={triggerProps.ref}
																	style={{
																		position: 'absolute',
																		left: selectedInvestmentPopoverTarget.anchorX,
																		top: selectedInvestmentPopoverTarget.anchorY,
																		width: 2,
																		height: 2,
																		opacity: 0,
																	}}
																/>
															)}
														>
															<PopoverBackdrop className="bg-transparent" />
															<PopoverContent
																style={{
																	borderRadius: 18,
																	borderWidth: 1,
																	borderColor: selectedInvestmentPopoverPalette.borderColor,
																	backgroundColor: selectedInvestmentPopoverPalette.backgroundColor,
																	shadowColor: selectedInvestmentPopoverPalette.shadowColor,
																	shadowOffset: { width: 0, height: 10 },
																	shadowOpacity: 0.24,
																	shadowRadius: 18,
																	elevation: 10,
																}}
															>
																<PopoverBody className="px-4 py-3">
																	<Text
																		className="text-center text-xs font-bold leading-4"
																		style={{ color: selectedInvestmentPopoverPalette.textPrimary }}
																	>
																		{selectedInvestmentPopoverInvestment.name}
																	</Text>
																	<Text
																		className="mt-2 text-center text-base font-bold"
																		style={{ color: selectedInvestmentPopoverPalette.textPrimary }}
																	>
																		{formatCurrencyBRL(
																			selectedInvestmentPopoverInvestment.currentBaseValueInCents,
																		)}
																	</Text>
																	<Text
																		className="mt-0.5 text-center text-[11px] leading-4"
																		style={{ color: selectedInvestmentPopoverPalette.textSecondary }}
																	>
																		Valor atual/base
																	</Text>
																</PopoverBody>
															</PopoverContent>
														</Popover>
													) : null}

									<View
										style={{
											position: 'absolute',
											top: 0,
											left: investmentChartOffset,
											width: investmentChartWidth,
											height: investmentChartHeight,
											alignItems: 'center',
											justifyContent: 'center',
										}}
									>
														<PieChart
															data={investmentDonutChartData}
															donut
															showGradient
															showText={false}
															isAnimated
															focusOnPress={false}
															toggleFocusOnPress={false}
															initialAngle={INVESTMENT_CHART_INITIAL_ANGLE}
															radius={investmentChartRadius}
															innerRadius={investmentChartInnerRadius}
															paddingHorizontal={INVESTMENT_CHART_PADDING_HORIZONTAL}
															paddingVertical={INVESTMENT_CHART_PADDING_VERTICAL}
															innerCircleColor={investmentPalette.chartCenterBackground}
															strokeColor={surfaceBackground}
															strokeWidth={6}
															centerLabelComponent={() => (
																<View
																	style={{
																		alignItems: 'center',
																		justifyContent: 'center',
																		paddingHorizontal: 12,
																	}}
																>
																	<Text
																		style={{
																			fontSize: 12,
																			fontWeight: '700',
																			letterSpacing: 0.4,
																			textTransform: 'uppercase',
																			color: investmentPalette.subtitle,
																		}}
																	>
																		Ativos
																	</Text>
																	<Heading
																		size="xl"
																		style={{
																			marginTop: 4,
																			color: investmentPalette.title,
																			textAlign: 'center',
																		}}
																	>
																		{investmentPortfolio.investmentCount}
																	</Heading>
																	<Text
																		style={{
																			marginTop: 2,
																			fontSize: 13,
																			lineHeight: 18,
																			color: investmentPalette.subtitle,
																			textAlign: 'center',
																		}}
																	>
																		{investmentCountLabel}
																	</Text>
																</View>
															)}
														/>
													</View>

													<Pressable
														onPress={handlePressInvestmentChart}
														accessibilityRole="button"
														accessibilityLabel="Detalhes da distribuição de investimentos"
														style={{
															position: 'absolute',
															top: 0,
															left: 0,
															width: investmentChartContainerWidth,
															height: investmentChartHeight,
															backgroundColor: 'transparent',
															zIndex: 1,
														}}
													/>
												</View>
											</View>

											<HStack className="mt-6 items-start justify-between">
												<View style={{ flex: 1, paddingRight: 12 }}>
													<Text
														style={{
															fontSize: 11,
															fontWeight: '700',
															letterSpacing: 0.3,
															color: investmentPalette.subtitle,
															textTransform: 'uppercase',
														}}
													>
														Atual/base
													</Text>
													<Text
														style={{
															marginTop: 6,
															fontSize: 18,
															fontWeight: '700',
															color: investmentPalette.title,
														}}
													>
														{formatCurrencyBRL(investmentPortfolio.totalCurrentBaseInCents)}
													</Text>
												</View>

												{investments.data.projectionStatus !== 'confirmed_only' && <View
													style={{
														flex: 1,
														alignItems: 'flex-end',
														paddingLeft: 12,
													}}
												>
													<Text
														style={{
															fontSize: 11,
															fontWeight: '700',
															letterSpacing: 0.3,
															color: investmentPalette.subtitle,
															textTransform: 'uppercase',
															textAlign: 'right',
														}}
													>
														Simulado
													</Text>
													<Text
														style={{
															marginTop: 6,
															fontSize: 18,
															fontWeight: '700',
															color: investmentPalette.simulatedColor,
															textAlign: 'right',
														}}
													>
														{formatCurrencyBRL(investmentPortfolio.totalSimulatedInCents)}
													</Text>
												</View>}
											</HStack>
										</>
									)}
									</View>
								</View>
								) : null}
							</View>

							<VStack className="w-full py-4">
								<VStack className="pr-2 pb-3">
									<Heading
										accessibilityRole="header"
										className={webDashboardClassNames.sectionHeadingText}
										size="lg"
									>
										Próximos compromissos
									</Heading>
								</VStack>
								<VStack className="gap-4 pb-3">
									<DateRangePickerField
										label="Período deste mês"
										value={mandatoryScheduleDateRange}
										onChange={setMandatoryScheduleDateRange}
										minDate={mandatoryMonthBounds.start}
										maxDate={mandatoryMonthBounds.end}
									/>
									<VStack className="gap-2">
										<Text className={`text-sm font-semibold ${bodyText}`}>Situação</Text>
										<HStack className="flex-row flex-wrap gap-x-4 gap-y-2">
											{([
												['pending', 'Pendentes'],
												['paid', 'Pagos'],
												['received', 'Recebidos'],
											] as const).map(([status, label]) => (
												<Checkbox
													key={status}
													value={status}
													isChecked={mandatoryStatusFilters.includes(status)}
													onChange={checked => handleMandatoryStatusChange(status, checked)}
													className="min-h-touch basis-2/5 flex-1"
												>
													<CheckboxIndicator>
														<CheckboxIcon as={CheckIcon} />
													</CheckboxIndicator>
													<CheckboxLabel className={bodyText}>{label}</CheckboxLabel>
												</Checkbox>
											))}
										</HStack>
									</VStack>
								</VStack>

								{overview.loading || overview.mandatoryLoading ? (
									<Text accessibilityLiveRegion="polite" className={helperText}>Carregando compromissos…</Text>
								) : overview.error || overview.mandatoryError ? (
									<Text accessibilityRole="alert" className="text-lumus-error">
										{overview.error || overview.mandatoryError}
									</Text>
								) : filteredMandatoryItems.length > 0 ? (
									<VStack className={webDashboardClassNames.mandatoryItems}>
										{filteredMandatoryItems.map(item => {
											const tone = getLumusMandatoryMovementTone(
												item.type,
												isDarkMode,
												item.status === 'pending' ? 'pending' : 'confirmed',
											);
											const isExpanded = expandedMandatoryItemId === item.id;
											const isOverdue = item.status === 'pending' && item.isOverdue;
											const statusLabel = item.status === 'paid'
												? 'Pago'
												: item.status === 'received'
													? 'Recebido'
													: item.isOverdue ? 'Atrasado' : 'Pendente';
											const summary = item.status === 'paid'
												? 'Este gasto obrigatório já foi pago.'
												: item.status === 'received'
													? 'Este ganho obrigatório já foi recebido.'
													: item.isOverdue
														? 'Este compromisso está atrasado e aguarda confirmação.'
														: 'Este compromisso aguarda confirmação.';
											const detailItems = [
												{ label: 'Tipo', value: item.type === 'expense' ? 'Despesa obrigatória' : 'Ganho obrigatório' },
												{ label: item.status === 'pending' ? 'Vencimento' : 'Data', value: formatHomeMandatoryDate(item.dueDate) },
												{ label: 'Situação', value: statusLabel },
												{ label: 'Ciclo', value: item.installmentLabel ?? 'Ciclo mensal' },
												{ label: 'Valor', value: formatCurrencyBRL(item.valueInCents) },
											];
											const cycleLabel = item.installmentLabel ?? 'Ciclo mensal';
											const rowMetadata = item.status === 'paid'
												? `Pago · ${cycleLabel}`
												: item.status === 'received'
													? `Recebido · ${cycleLabel}`
													: isOverdue ? `Atrasado · ${cycleLabel}` : cycleLabel;
											const MovementIcon = item.type === 'expense' ? ArrowDownCircle : ArrowUpCircle;

											return (
												<View key={`${item.type}:${item.id}`} className="w-full">
													<Pressable
														accessibilityRole="button"
														accessibilityLabel={`${isExpanded ? 'Recolher' : 'Expandir'} detalhes de ${item.name}${isOverdue ? ' · Atrasado' : ''}`}
														accessibilityState={{ expanded: isExpanded }}
														accessibilityHint="Mostra a situação, o ciclo e os detalhes deste compromisso."
														onPress={() => setExpandedMandatoryItemId(isExpanded ? null : item.id)}
														className={`${webDashboardClassNames.mandatoryItemToggle} rounded-xl`}
													>
														<View className={webDashboardClassNames.mandatoryDateChip} style={{ borderColor: tone.borderColor }}>
															<Text numberOfLines={1} className={`${webDashboardClassNames.dateText} font-bold tabular-nums`} style={{ color: tone.accentColor }}>
																{formatHomeMandatoryDueDate(item)}
															</Text>
														</View>
														<VStack className={webDashboardClassNames.mandatoryItemCopy}>
															<Text numberOfLines={1} className={`${webDashboardClassNames.movementName} ${bodyText}`}>
																{item.name}
															</Text>
															<View className={webDashboardClassNames.mandatoryItemMeta}>
																<Text numberOfLines={1} className={`${webDashboardClassNames.movementSubtitle} ${helperText}`}>
																	{rowMetadata}
																</Text>
															</View>
														</VStack>
														<View className={webDashboardClassNames.movementAmount}>
															<Text numberOfLines={1} className={`${webDashboardClassNames.amount} tabular-nums`} style={{ color: tone.accentColor }}>
																{formatCurrencyBRL(item.valueInCents)}
															</Text>
															<Icon as={isExpanded ? ChevronUpIcon : ChevronDownIcon} size="sm" className={helperText} />
														</View>
													</Pressable>

													{isExpanded ? (
														<View className="mt-2.5 w-full overflow-hidden rounded-2xl">
															<LinearGradient
																colors={tone.cardGradient}
																start={{ x: 0, y: 0 }}
																end={{ x: 1, y: 1 }}
															>
																<VStack className="gap-3 px-4 py-3.5">
																	<View>
																		<Text className={webDashboardClassNames.detailLabel}>RESUMO</Text>
																		<Text className={webDashboardClassNames.detailText}>{summary}</Text>
																	</View>
																	<View className="flex-row flex-wrap gap-3">
																		{detailItems.map(detail => (
																			<View key={`${item.type}:${item.id}:${detail.label}`} className="basis-2/5 flex-grow">
																				<Text className={webDashboardClassNames.detailLabel}>{detail.label}</Text>
																				<Text className={webDashboardClassNames.detailText}>{detail.value}</Text>
																			</View>
																		))}
																	</View>
																	{item.status === 'pending' && item.canRegister ? (
																		<View className={webDashboardClassNames.detailActions}>
																			<Pressable
																				accessibilityRole="button"
																				accessibilityLabel={`${item.type === 'expense' ? 'Pagar' : 'Receber'} ${item.name}`}
																				accessibilityHint="Abre o formulário preenchido para confirmar este compromisso."
																				onPress={() => {
																					setExpandedMandatoryItemId(null);
																					handleRegisterMandatory(item);
																				}}
																				className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 lumus-focus"
																			>
																				<MovementIcon size={16} color="white" />
																				<Text className="text-xs font-semibold text-white">
																					{item.type === 'expense' ? 'Pagar' : 'Receber'}
																				</Text>
																			</Pressable>
																		</View>
																	) : null}
																</VStack>
															</LinearGradient>
														</View>
													) : null}
												</View>
											);
										})}
									</VStack>
								) : (
									<Text className={`${webDashboardClassNames.mandatoryEmptyText} ${helperText}`}>
										Nenhum compromisso para os filtros escolhidos.
									</Text>
								)}

								{overview.mandatoryIncomplete ? (
									<Text className="mt-3 text-xs text-lumus-warning">
										Abra Ganhos obrigatórios ou Gastos obrigatórios para consultar todos.
									</Text>
								) : null}
							</VStack>

							<VStack className="gap-4 py-4">
								<VStack className="gap-2">
									<HomeAccordionHeader
										title="Gastos por dia"
										expanded={isExpenseHistoryExpanded}
										onPress={() => {
											if (!isExpenseHistoryExpanded) requestHistory();
											setIsExpenseHistoryExpanded(value => !value);
										}}
										infoTip={renderInfoTip(
											'Informações sobre gastos por dia',
											'Cada linha representa um dos últimos três meses. Os pontos aparecem somente nos dias que tiveram gastos.',
										)}
									/>
								{isExpenseHistoryExpanded ? (overview.historyLoading ? <Text accessibilityLiveRegion="polite">Carregando gastos…</Text>
									: overview.historyError ? <Text accessibilityRole="alert" className="text-lumus-error">{overview.historyError}</Text>
									: overview.data.expenseHistoryLastThreeMonths.some(month => month.totalExpensesInCents > 0) ? (
										<HomeExpenseLineChart months={overview.data.expenseHistoryLastThreeMonths} isDarkMode={isDarkMode}
											shouldHideValues={shouldHideValues} dom={{ scrollEnabled: false, matchContents: true }} />
									) : <Text>Nenhum gasto registrado nos últimos três meses.</Text>) : null}
								</VStack>

								<VStack className="gap-2">
									<HomeAccordionHeader
										title="Atividade no ano"
										expanded={isActivityHistoryExpanded}
										onPress={() => {
											if (!isActivityHistoryExpanded) requestHistory();
											setIsActivityHistoryExpanded(value => !value);
										}}
										infoTip={renderInfoTip(
											'Informações sobre atividade no ano',
											'Cada bloco representa um dia. A intensidade mostra quantos lançamentos financeiros confirmados foram feitos nele.',
										)}
									/>
								{isActivityHistoryExpanded ? (overview.historyLoading ? <Text accessibilityLiveRegion="polite">Carregando atividades…</Text>
									: overview.historyError ? <Text accessibilityRole="alert" className="text-lumus-error">{overview.historyError}</Text>
									: overview.data.activityHeatmap.totalActions > 0 ? (
										<HomeActivityHeatmap data={overview.data.activityHeatmap.dailyActionCounts} startDate={overview.data.activityHeatmap.startDate}
											endDate={overview.data.activityHeatmap.endDate} isDarkMode={isDarkMode} dom={{ matchContents: true }} />
									) : <Text>Nenhuma atividade registrada neste ano.</Text>) : null}
								</VStack>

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
							</VStack>
						</ScrollView>

						<View
							style={{
								marginHorizontal: -18,
								paddingBottom: 0,
							}}
						>
							<Navigator defaultValue={0} />
						</View>
					</View>

					<Modal isOpen={isMonthlyBalanceModalOpen} onClose={handleCloseMonthlyBalanceModal}>
						<ModalBackdrop />
						<ModalContent className={`max-w-[380px] ${modalContentClassName}`}>
							<ModalHeader>
								<ModalTitle>Contas antigas em conciliação</ModalTitle>
								<ModalCloseButton onPress={handleCloseMonthlyBalanceModal} />
							</ModalHeader>

							<ModalBody>
								<VStack className="gap-4">
									<HStack className="items-start gap-3">
										<View
											className="h-11 w-11 items-center justify-center rounded-2xl"
											style={{
												backgroundColor: monthlyBalanceModalPalette.iconBackground,
											}}
										>
											<CalendarDays size={22} color={monthlyBalanceModalPalette.iconColor} />
										</View>

										<VStack className="flex-1 gap-1">
											<Text className={`${bodyText} text-sm leading-5`}>
												Revise as contas antigas: {currentMonthReferenceLabel} para manter o
												resumo dos bancos correto.
											</Text>
											<Text className={`${helperText} text-xs leading-4`}>
												{missingMonthlyBalanceBanks.length === 1
													? `Conta pendente: ${missingMonthlyBalanceBankNamesPreview}.`
													: `Contas pendentes: ${missingMonthlyBalanceBankNamesPreview}.`}
											</Text>
										</VStack>
									</HStack>
								</VStack>
							</ModalBody>

							<ModalFooter className="pt-2">
								<HStack className="w-full items-center gap-3 pt-4">
									<Button
										action="secondary"
										className={`${submitButtonCancelClassName} min-w-0 flex-1 px-3`}
										onPress={handleCloseMonthlyBalanceModal}
									>
										<ButtonText
											className={`${bodyText} text-center text-sm`}
											numberOfLines={1}
											adjustsFontSizeToFit
											minimumFontScale={0.86}
										>
											Agora não
										</ButtonText>
									</Button>

									<Button
										className={`${submitButtonClassName} min-w-0 flex-1 px-3`}
										onPress={handleOpenMonthlyBalanceRegistration}
									>
										<CalendarDays size={16} color={monthlyBalanceModalPalette.submitIconColor} />
										<ButtonText
											className={`${submitButtonTextClassName} text-center text-sm`}
											numberOfLines={1}
											adjustsFontSizeToFit
											minimumFontScale={0.86}
										>
											Registrar saldo
										</ButtonText>
									</Button>
								</HStack>
							</ModalFooter>
						</ModalContent>
					</Modal>
				</View>
			</View>
		</SafeAreaView>
	);
}
