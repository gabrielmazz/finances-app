import { InvestmentCdiEstimate } from '@/components/uiverse/investments/investment-cdi-estimate';
import { InvestmentActivity } from '@/components/uiverse/investments/investment-activity';
import { InvestmentOperationModal } from '@/components/uiverse/investments/investment-operation-modal';
import { MovementReferenceDialog } from '@/components/uiverse/banks/movement-reference-dialog';
import { useInvestmentActions } from '@/hooks/useInvestmentActions';
import { useInvestmentBankOptions } from '@/hooks/useInvestmentBankOptions';
import { investmentPerformance } from '@/utils/investmentPerformance';
import { formatCents } from '@/domain/money';
import { useInvestmentHoldings } from '@/hooks/useInvestmentHoldings';

import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
KeyboardAvoidingView,
Platform,
RefreshControl,
ScrollView,
StatusBar,
TouchableOpacity,
useWindowDimensions,
View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Box } from '@/components/ui/box';
import {
Button,
ButtonIcon,
ButtonSpinner,
ButtonText,
} from '@/components/ui/button';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import {
AddIcon,
ArrowDownIcon,
CalendarDaysIcon,
ChevronDownIcon,
ChevronUpIcon,
EditIcon,
Icon,
RepeatIcon,
TrashIcon,
} from '@/components/ui/icon';
import { Image } from '@/components/ui/image';
import { Input,InputField } from '@/components/ui/input';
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
Select,
SelectBackdrop,
SelectContent,
SelectDragIndicator,
SelectDragIndicatorWrapper,
SelectIcon,
SelectInput,
SelectItem,
SelectPortal,
SelectScrollView,
SelectTrigger,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
Tabs,
TabsIndicator,
TabsList,
TabsTrigger,
TabsTriggerText,
} from '@/components/ui/tabs';
import { Text } from '@/components/ui/text';
import { Textarea,TextareaInput } from '@/components/ui/textarea';
import { VStack } from '@/components/ui/vstack';

import InvestmentEvolutionChart from '@/components/uiverse/investments/investment-evolution-chart';
import Navigator from '@/components/uiverse/navigation/navigator';
import {
HIDDEN_VALUE_PLACEHOLDER,
useValueVisibility,
} from '@/contexts/ValueVisibilityContext';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import FinancialListIllustration from '../../assets/UnDraw/financialListScreen.svg';

import { LUMUS_CLASS_NAMES, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import { RedemptionTerm,redemptionTermLabels } from '@/utils/finance';
import {
formatBasisPointsAsPercentage,
investmentAssetTypeLabels,
type InvestmentAssetType,
type InvestmentPerformancePeriod,
investmentAssetOptions
} from '@/utils/investmentPortfolio';
import { APP_ROUTE_PATHS,navigateToHomeDashboard,navigateToRoute } from '@/utils/navigation';
import { isWebDesktopLayout } from '@/utils/webLayout';

type StandardizedFinancialInputProps = {
	label: string;
	isDisabled?: boolean;
} & Omit<React.ComponentProps<typeof InputField>, 'className'>;

type InvestmentTimelineTone = {
	accentColor: string;
	amountColor: string;
	lineColor: string;
	iconGradient: [string, string];
	cardGradient: [string, string];
};

const INVESTMENT_TIMELINE_TONE: InvestmentTimelineTone = {
	accentColor: '#EC4899',
	amountColor: '#60A5FA',
	lineColor: 'rgba(96, 165, 250, 0.32)',
	iconGradient: ['#DB2777', '#60A5FA'],
	cardGradient: ['#BE185D', '#3B82F6'],
};



const redemptionOptions: { value: RedemptionTerm; label: string }[] = [
	{ value: 'anytime', label: redemptionTermLabels.anytime },
	{ value: '1m', label: redemptionTermLabels['1m'] },
	{ value: '3m', label: redemptionTermLabels['3m'] },
	{ value: '6m', label: redemptionTermLabels['6m'] },
	{ value: '1y', label: redemptionTermLabels['1y'] },
	{ value: '2y', label: redemptionTermLabels['2y'] },
	{ value: '3y', label: redemptionTermLabels['3y'] },
];

const performancePeriodOptions: { value: InvestmentPerformancePeriod; label: string }[] = [
	{ value: '30d', label: '30 dias' },
	{ value: '6m', label: '6 meses' },
	{ value: '12m', label: '12 meses' },
	{ value: 'all', label: 'Total' },
];

const getInvestmentBadgeLabel = (value: string) => {
	const normalizedValue = value.trim();
	if (!normalizedValue) {
		return 'R$';
	}

	const firstMatch = normalizedValue.match(/[A-Za-zÀ-ÿ0-9]/u)?.[0];
	return (firstMatch ?? 'R').toUpperCase();
};

function FinancialListSkeleton({
	skeletonBaseColor,
	skeletonHighlightColor,
}: {
	skeletonBaseColor: string;
	skeletonHighlightColor: string;
}) {
	return (
		<VStack className="mt-4 gap-1">
			{Array.from({ length: 2 }).map((_, index) => (
				<HStack
					key={`financial-list-skeleton-${index}`}
					className="items-start gap-3"
				>
					<VStack className="items-center pt-1" style={{ width: '7%' }}>
						<Skeleton
							variant="circular"
							style={{ width: 14, height: 14 }}
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
						{index < 1 ? (
							<Skeleton
								style={{
									width: 3,
									height: 54,
									marginTop: 4,
									borderRadius: 999,
								}}
								baseColor={skeletonBaseColor}
								highlightColor={skeletonHighlightColor}
							/>
						) : (
							<View style={{ marginTop: 6 }} />
						)}
					</VStack>

					<View style={{ width: '93%', paddingBottom: 14 }}>
						<HStack className="items-center justify-between gap-3">
							<HStack className="items-center gap-3" style={{ flex: 1 }}>
								<Skeleton
									className="h-11 w-11 rounded-2xl"
									baseColor={skeletonBaseColor}
									highlightColor={skeletonHighlightColor}
								/>
								<VStack className="flex-1 gap-2">
									<Skeleton
										className="h-5 w-36"
										baseColor={skeletonBaseColor}
										highlightColor={skeletonHighlightColor}
									/>
									<Skeleton
										className="h-3 w-24"
										baseColor={skeletonBaseColor}
										highlightColor={skeletonHighlightColor}
									/>
								</VStack>
							</HStack>
							<HStack className="items-center gap-2">
								<VStack className="items-end gap-2">
									<Skeleton
										className="h-5 w-24"
										baseColor={skeletonBaseColor}
										highlightColor={skeletonHighlightColor}
									/>
									<HStack className="items-center gap-1">
										<Skeleton
											variant="circular"
											style={{ width: 12, height: 12 }}
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
										<Skeleton
											className="h-3 w-20"
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
									</HStack>
								</VStack>
								<Skeleton
									variant="circular"
									style={{ width: 14, height: 14 }}
									baseColor={skeletonBaseColor}
									highlightColor={skeletonHighlightColor}
								/>
							</HStack>
						</HStack>
					</View>
				</HStack>
			))}
		</VStack>
	);
}

export default function FinancialListScreen() {

	const [performancePeriod, setPerformancePeriod] =
		React.useState<InvestmentPerformancePeriod>('6m');
	const holdings = useInvestmentHoldings(performancePeriod);
	const actions = useInvestmentActions(holdings.reload);
	const { submission } = actions;
	const investments = holdings.items;
	const loadError = holdings.error;
	const isLoading = holdings.loading;
	const isInitialLoading = isLoading && investments.length === 0;
	const banks = submission.accounts;
	const banksMap = React.useMemo(() => Object.fromEntries(
		[...banks.archived.items, ...banks.active.items].map(bank => [bank.id, bank]),
	), [banks.active.items, banks.archived.items]);
	const bankOptions = useInvestmentBankOptions(actions.bankId);
	const { width: windowWidth } = useWindowDimensions();
	const isDesktopWeb = isWebDesktopLayout(Platform.OS, windowWidth);
	const {
		isDarkMode,
		surfaceBackground,
		cardBackground,
		bodyText,
		helperText,
		inputField,
		fieldContainerClassName,
		textareaContainerClassName,
		submitButtonClassName,
		heroHeight,
		insets,
		notTintedCardClassName,
		modalContentClassName,
		skeletonBaseColor,
		skeletonHighlightColor,
		skeletonMutedBaseColor,
		skeletonMutedHighlightColor,
		submitButtonCancelClassName,
		webDashboardClassNames,
	} = useScreenStyles();
	const handlePerformancePeriodChange = React.useCallback(
		(nextPeriod: string) => {
			const selectedOption = performancePeriodOptions.find(
				option => option.value === nextPeriod,
			);

			if (selectedOption) {
				setPerformancePeriod(selectedOption.value);
			}
		},
		[],
	);
	const [expandedInvestmentIds, setExpandedInvestmentIds] = React.useState<
		string[]
	>([]);
	const { shouldHideValues } = useValueVisibility();

	const formatCurrencyInCents = (value: number) => shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formatCents(value);
	const portfolioAnalytics = React.useMemo(() => investmentPerformance(investments, holdings.events, holdings.periodStart),
		[investments, holdings.events, holdings.periodStart]);
	const handleNavigateToAdd = () => navigateToRoute(APP_ROUTE_PATHS.addFinance);
	const handleBackToHome = () => { navigateToHomeDashboard(); return true; };
	const timelinePalette = React.useMemo(
		() => ({
			title: isDarkMode ? '#F8FAFC' : '#0F172A',
			subtitle: isDarkMode ? '#94A3B8' : '#64748B',
		}),
		[isDarkMode],
	);

	React.useEffect(() => {
		const visibleIds = new Set(investments.map((investment) => investment.id));
		setExpandedInvestmentIds((previousState) =>
			previousState.filter((id) => visibleIds.has(id)),
		);
	}, [investments]);

	const renderStandardizedInput = React.useCallback(
		({
			label,
			isDisabled = false,
			autoCapitalize = 'none',
			autoCorrect = false,
			returnKeyType = 'done',
			...inputProps
		}: StandardizedFinancialInputProps) => (
			<VStack className="mb-4">
				<Text className={LUMUS_FORM_CLASS_NAMES.label}>{label}</Text>
				<Input className={fieldContainerClassName} isDisabled={isDisabled}>
					<InputField
						{...inputProps}
						accessibilityLabel={label}
						autoCapitalize={autoCapitalize}
						autoCorrect={autoCorrect}
						returnKeyType={returnKeyType}
						className={inputField}
					/>
				</Input>
			</VStack>
		),
		[bodyText, fieldContainerClassName, inputField],
	);

	const handleToggleInvestmentCard = React.useCallback(
		(investmentId: string) => {
			setExpandedInvestmentIds((previousState) =>
				previousState.includes(investmentId)
					? previousState.filter((id) => id !== investmentId)
					: [...previousState, investmentId],
			);
		},
		[],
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
				<View className="flex-1" style={{ backgroundColor: surfaceBackground }}>
					<View
						className={`absolute top-0 left-0 right-0 ${cardBackground}`}
						style={{ height: heroHeight }}
					>
						<Image
							source={LoginWallpaper}
							alt="Background da lista de investimentos"
							className="absolute h-full w-full rounded-b-3xl"
							resizeMode="cover"
						/>

						<VStack
							className="h-full w-full items-center justify-start gap-4 px-6"
							style={{ paddingTop: insets.top + 24 }}
						>
							<Heading size="xl" className="text-center text-white">
								Meus investimentos
							</Heading>
							<FinancialListIllustration
								width="38%"
								height="38%"
								className="opacity-90"
							/>
						</VStack>
					</View>

					<ScrollView
						keyboardShouldPersistTaps="handled"
						className={`flex-1 rounded-t-3xl ${cardBackground} px-6 pb-1 ${webDashboardClassNames.webSheet}`}
						style={{
							marginTop: heroHeight - 64,
						}}
						contentContainerStyle={{ paddingBottom: 48 }}
						refreshControl={
							<RefreshControl
								refreshing={holdings.loading}
								onRefresh={holdings.reload}
								tintColor="#FACC15"
							/>
						}
					>
						<VStack
							className={`mt-4 gap-4 ${webDashboardClassNames.webContentFrame} ${webDashboardClassNames.webContentPadding}`}
						>
							<Heading
								className="text-lg uppercase tracking-widest "
								size="lg"
							>
								Visão da carteira
							</Heading>
								{loadError && <HStack className="items-center justify-between gap-3">
									<Text className={LUMUS_CLASS_NAMES.errorText} accessibilityRole="alert">{loadError}</Text>
									<Button variant="link" onPress={holdings.reload}><ButtonText>Tentar novamente</ButtonText></Button>
								</HStack>}
								{actions.success && <Text accessibilityLiveRegion="polite" className={helperText}>{actions.success}</Text>}
								{actions.cashReceipt && <VStack className="gap-1">
									<Text className={helperText}>
										{actions.cashReceipt.effectCents === 0 ? 'Sem alteração no saldo bancário (valor já incluído na referência ou histórico).'
											: `${actions.cashReceipt.effectCents < 0 ? 'Débito bancário' : 'Crédito bancário'} confirmado: ${formatCurrencyInCents(Math.abs(actions.cashReceipt.effectCents))}`}
									</Text>
									<Text className={helperText}>Saldo no momento da operação: {formatCurrencyInCents(actions.cashReceipt.beforeCents)} → {formatCurrencyInCents(actions.cashReceipt.afterCents)}</Text>
								</VStack>}
								{loadError ? null : isInitialLoading ? (
									<VStack className="gap-4">
										<View className="flex-row flex-wrap gap-3">
											{Array.from({ length: 3 }).map((_, index) => (
												<Skeleton
													key={`financial-list-summary-${index}`}
													className="h-24 min-w-[145px] flex-1 rounded-2xl"
													baseColor={skeletonMutedBaseColor}
													highlightColor={skeletonMutedHighlightColor}
												/>
											))}
										</View>
										<Skeleton
											className="h-16 rounded-[24px]"
											baseColor={skeletonMutedBaseColor}
											highlightColor={skeletonMutedHighlightColor}
										/>
									</VStack>
							) : (
								<VStack className="gap-4">


									<View
										style={{
											flexDirection: isDesktopWeb ? 'row' : 'column',
											alignItems: 'stretch',
											gap: 16,
										}}
									>
										<VStack
											className="gap-4"
											style={isDesktopWeb ? { flex: 1, minWidth: 0 } : undefined}
										>
											<View className="flex-row flex-wrap gap-3">
										<Box className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}>
											<Text className={`${helperText} text-xs uppercase tracking-wide`}>
												Patrimônio registrado
											</Text>
											<Text className="mt-2 text-2xl font-bold text-violet-600 dark:text-violet-300">
												{formatCurrencyInCents(portfolioAnalytics.projectedValueInCents)}
											</Text>
										</Box>
										<Box className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}>
											<Text className={`${helperText} text-xs uppercase tracking-wide`}>
												Resultado acumulado
											</Text>
											<Text
												className={`mt-2 text-2xl font-bold ${
													(portfolioAnalytics.totalGainInCents ?? 0) >= 0
														? 'text-emerald-600 dark:text-emerald-400'
														: 'text-rose-600 dark:text-rose-400'
												}`}
											>
												{portfolioAnalytics.totalGainInCents === null ? '—' : formatCurrencyInCents(portfolioAnalytics.totalGainInCents)}
											</Text>
										</Box>
										<Box className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}>
											<Text className={`${helperText} text-xs uppercase tracking-wide`}>
												Aplicado líquido
											</Text>
											<Text className="mt-2 text-2xl font-bold text-sky-600 dark:text-sky-300">
												{portfolioAnalytics.netAppliedInCents === null ? '—' : formatCurrencyInCents(portfolioAnalytics.netAppliedInCents)}
											</Text>
										</Box>
										<Box className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}>
											<Text className={`${helperText} text-xs uppercase tracking-wide`}>
												Resultado no período
											</Text>
											<Text className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-300">
												{portfolioAnalytics.periodGainInCents === null ? '—' : formatCurrencyInCents(portfolioAnalytics.periodGainInCents)}
											</Text>
										</Box>
											</View>

											<VStack className="gap-2">
										<Text className={`${bodyText} text-sm font-semibold`}>
											Evolução por período
										</Text>
										<Box className={`${notTintedCardClassName} p-1.5`}>
											<Tabs
												value={performancePeriod}
												onValueChange={handlePerformancePeriodChange}
											>
												<TabsList className="overflow-hidden">
													{performancePeriodOptions.map(option => (
														<TabsTrigger
															key={option.value}
															value={option.value}
															className="flex-1 px-1"
														>
															<TabsTriggerText className="text-xs">
																{option.label}
															</TabsTriggerText>
														</TabsTrigger>
													))}
													<TabsIndicator />
												</TabsList>
											</Tabs>
										</Box>
											</VStack>
										</VStack>

							{portfolioAnalytics.evolution.length > 0 ? (
											<Box
												className="w-full min-w-0 gap-3"
												style={isDesktopWeb ? { flex: 1.2, minWidth: 0 } : undefined}
											>
											<VStack className="gap-1">
												<Text className={`${bodyText} text-lg font-bold uppercase tracking-widest`}>
													Evolução da carteira
												</Text>
												<Text className={`${helperText} text-xs leading-5`}>
													Comparação entre capital líquido aplicado e patrimônio registrado no período selecionado.
												</Text>
											</VStack>
											<View style={{ height: 292, marginTop: 6 }}>
												<InvestmentEvolutionChart
													data={portfolioAnalytics.evolution}
												includeCapital={portfolioAnalytics.netAppliedInCents !== null}
													isDarkMode={isDarkMode}
													shouldHideValues={shouldHideValues}
													dom={{ useExpoDOMWebView: false, focusable: false, scrollEnabled: true, style: { height: 292, backgroundColor: 'transparent' } }}
												/>
											</View>
											</Box>
										) : null}
									</View>
								</VStack>
							)}

							{submission.canWrite && <Button
								className={`${submitButtonClassName}`}
								onPress={handleNavigateToAdd}
							>
								<ButtonIcon as={AddIcon} size="sm" />
								<ButtonText>Adicionar um novo investimento</ButtonText>
								{isLoading && <ButtonSpinner />}
							</Button>}

							{loadError ? null : isInitialLoading ? (
								<FinancialListSkeleton
									skeletonBaseColor={skeletonBaseColor}
									skeletonHighlightColor={skeletonHighlightColor}
								/>
			) : investments.length === 0 ? null : (
								<VStack className="gap-2">
									<View style={{ marginTop: 10 }}>
										{investments.map((investment, index) => {
											const performance = portfolioAnalytics.results[investment.id];
											const position = investment.position;
											const bankInfo = investment.bankId ? banksMap[investment.bankId] : undefined;
											const lastSyncLabel = `${formatCurrencyInCents(position.currentValueInCents)} em ${position.date.split('-').reverse().join('/')}`;
											const summaryText = investment.legacy ? 'Posição legada com histórico parcial. O resumo exibe o patrimônio confirmado.'
												: 'Posição acompanhada pelos valores do extrato e pelas movimentações registradas.';
											const isExpanded = expandedInvestmentIds.includes(
												investment.id,
											);
											const badgeLabel = getInvestmentBadgeLabel(
												investment.name,
											);
											const canManage = submission.canWrite && submission.accounts.scope?.uid === investment.ownerId;
											const primaryInvestmentActions = canManage && !investment.archived ? [
												{ key: 'deposit', label: 'Aportar', icon: AddIcon, onPress: () => actions.open('deposit', investment) },
												{ key: 'redemption', label: 'Resgatar', icon: ArrowDownIcon, onPress: () => actions.open('redemption', investment) },
												{ key: 'valuation', label: 'Atualizar saldo', icon: RepeatIcon, onPress: () => actions.open('valuation', investment) },
											] : [];
											const secondaryInvestmentActions = !canManage ? [] : investment.archived
												? [{ key: 'restore', label: 'Restaurar', icon: RepeatIcon, onPress: () => actions.open('restore', investment) }]
												: [
													{ key: 'distribution', label: 'Proventos', icon: ArrowDownIcon, onPress: () => actions.open('distribution', investment) },
													{ key: 'edit', label: 'Editar', icon: EditIcon, onPress: () => actions.open('edit', investment) },
													...(position.currentValueInCents === 0 ? [
														{ key: 'archive', label: 'Arquivar', icon: TrashIcon, onPress: () => actions.open('archive', investment) },
													] : []),
												];
											const bankAccentColor =
												typeof bankInfo?.colorHex === 'string' &&
													bankInfo.colorHex.trim().length > 0
													? bankInfo.colorHex
													: INVESTMENT_TIMELINE_TONE.accentColor;

											return (
												<View
													key={investment.id}
													style={{ flexDirection: 'row' }}
												>
													<View
														style={{
															alignItems: 'center',
															width: '7%'
														}}
													>
														<View
															style={{
																width: 14,
																height: 14,
																borderRadius: 999,
																backgroundColor:
																	INVESTMENT_TIMELINE_TONE.accentColor,
																shadowColor:
																	INVESTMENT_TIMELINE_TONE.accentColor,
																shadowOpacity: isDarkMode ? 0.26 : 0.14,
																shadowRadius: 8,
																shadowOffset: { width: 0, height: 4 },
																elevation: 2,
															}}
														/>
														{index < investments.length - 1 ? (
															<View
																style={{
																	flex: 1,
																	width: 3,
																	borderRadius: 999,
																	marginVertical: 2,
																	backgroundColor:
																		INVESTMENT_TIMELINE_TONE.lineColor,
																}}
															/>
														) : (
															<View />
														)}
													</View>

													<View style={{ width: '93%', paddingBottom: 14 }}>
														<TouchableOpacity
															activeOpacity={0.85}
															onPress={() =>
																handleToggleInvestmentCard(investment.id)
															}
															style={{ width: '100%' }}
														>
															<HStack className="items-center justify-between gap-3">
																<HStack
																	className="items-center gap-3"
																	style={{ flex: 1 }}
																>
																	<LinearGradient
																		colors={
																			INVESTMENT_TIMELINE_TONE.iconGradient
																		}
																		start={{ x: 0, y: 0 }}
																		end={{ x: 1, y: 1 }}
																		style={{
																			width: 44,
																			height: 44,
																			borderRadius: 16,
																			alignItems: 'center',
																			justifyContent: 'center',
																			flexShrink: 0,
																			position: 'relative',
																		}}
																	>
																		<Text
																			style={{
																				color: '#FFFFFF',
																				fontSize: 18,
																				fontWeight: '700',
																			}}
																		>
																			{badgeLabel}
																		</Text>
																		<View
																			style={{
																				position: 'absolute',
																				right: 6,
																				bottom: 6,
																				width: 8,
																				height: 8,
																				borderRadius: 999,
																				backgroundColor: bankAccentColor,
																				borderWidth: 1,
																				borderColor: 'rgba(255,255,255,0.9)',
																			}}
																		/>
																	</LinearGradient>

																	<View style={{ flex: 1 }}>
																		<Text
																			numberOfLines={1}
																			style={{
																				color: timelinePalette.title,
																				fontSize: 15,
																				fontWeight: '700',
																			}}
																		>
																			{investment.name}
																		</Text>
																		<Text
																			numberOfLines={1}
																			style={{
																				marginTop: 2,
																				color: timelinePalette.subtitle,
																				fontSize: 12,
																				lineHeight: 18,
																			}}
																		>
																			{bankInfo?.name ?? 'Banco vinculado'}{investment.archived ? ' · Arquivado' : ''}
																		</Text>
																	</View>
																</HStack>

																<HStack className="items-center gap-2">
																	<VStack className="items-end">
																		<Text
																			style={{
																				color:
																					INVESTMENT_TIMELINE_TONE.amountColor,
																				fontSize: 15,
																				fontWeight: '700',
																			}}
																		>
																			{formatCurrencyInCents(position.currentValueInCents)}
																		</Text>
																		<HStack className="mt-1 items-center gap-1">
																			<Icon
																				as={CalendarDaysIcon}
																				size="xs"
																				className={
																					isDarkMode
																						? 'text-slate-500'
																						: 'text-slate-400'
																				}
																			/>
																			<Text
																				style={{
																					color: timelinePalette.subtitle,
																					fontSize: 11,
																				}}
																			>
																				{
																					redemptionTermLabels[
																					position.redemptionTerm
																					]
																				}
																			</Text>
																		</HStack>
																	</VStack>

																	<Icon
																		as={
																			isExpanded
																				? ChevronUpIcon
																				: ChevronDownIcon
																		}
																		size="sm"
																		className={
																			isDarkMode
																				? 'text-slate-400'
																				: 'text-slate-500'
																		}
																	/>
																</HStack>
															</HStack>
														</TouchableOpacity>

														{isExpanded ? (
															<LinearGradient
																colors={INVESTMENT_TIMELINE_TONE.cardGradient}
																start={{ x: 0, y: 0 }}
																end={{ x: 1, y: 1 }}
																style={{
																	marginTop: 10,
																	marginRight: 16,
																	borderRadius: 20,
																	paddingHorizontal: 16,
																	paddingVertical: 14,
																}}
															>
																<VStack className="gap-3">
																	<HStack className="items-start justify-between gap-4">
																		<VStack className="flex-1">
																			<Text
																				style={{
																					fontSize: 10,
																					fontWeight: '700',
																					letterSpacing: 0.4,
																					color: 'rgba(255,255,255,0.74)',
																					textTransform: 'uppercase',
																				}}
																			>
																				Resumo
																			</Text>
																			<Text
																				style={{
																					fontSize: 13,
																					lineHeight: 19,
																					color: '#FFFFFF',
																					textAlign: 'justify',
																				}}
																			>
																				{summaryText}
																			</Text>
																		</VStack>

																	</HStack>

																	<View
																		style={{
																			flexDirection: 'row',
																			flexWrap: 'wrap',
																			columnGap: 14,
																			rowGap: 10,
																		}}
																	>
																		{[
										{ label: 'Valor inicial', value: formatCurrencyInCents(position.initialValueInCents) },
										{ label: 'Total aplicado', value: investment.legacy ? '—' : formatCurrencyInCents(position.contributionsCents) },
										{ label: 'Total recebido', value: investment.legacy ? '—' : formatCurrencyInCents(position.redemptionsCents) },
										{ label: 'Resultado acumulado', value: performance?.gain == null ? '—' : formatCurrencyInCents(performance.gain) },
										{ label: 'Produto', value: investmentAssetTypeLabels[position.assetType] },
										...(position.cdiPercentageInBasisPoints ? [{
											label: 'CDI contratado', value: `${formatBasisPointsAsPercentage(position.cdiPercentageInBasisPoints)}%`,
										}] : []),
										{ label: 'Liquidez', value: redemptionTermLabels[position.redemptionTerm] },
									].map((item) => (
																			<View
																				key={`${investment.id}-${item.label}`}
																				style={{ width: '46%', minWidth: 128 }}
																			>
																				<Text
																					style={{
																						fontSize: 10,
																						fontWeight: '700',
																						letterSpacing: 0.4,
																						color: 'rgba(255,255,255,0.72)',
																						textTransform: 'uppercase',
																					}}
																				>
																					{item.label}
																				</Text>
																				<Text
																					style={{
																						marginTop: 3,
																						fontSize: 13,
																						lineHeight: 18,
																						color: '#FFFFFF',
																					}}
																				>
																					{item.value}
																				</Text>
																			</View>
																		))}
																	</View>

																	<View style={{ paddingTop: 2 }}>
																		<Text
																			style={{
																				fontSize: 10,
																				fontWeight: '700',
																				letterSpacing: 0.4,
																				color: 'rgba(255,255,255,0.72)',
																				textTransform: 'uppercase',
																			}}
																		>
																			Saldo registrado
																		</Text>
																		<Text
																			style={{
																				marginTop: 6,
																				fontSize: 13,
																				lineHeight: 18,
																				color: '#FFFFFF',
																			}}
																		>
																			{lastSyncLabel}
																		</Text>


																	</View>

																	 {!investment.archived && position.cdiPercentageInBasisPoints > 0 && position.currentValueInCents > 0 &&
															<InvestmentCdiEstimate key={position.revision} position={position} formatMoney={formatCurrencyInCents}
																loadHistory={signal => holdings.loadPositionHistory(investment.id, signal)} detailClassName={webDashboardClassNames.detailText} />}
														<InvestmentActivity events={performance?.history ?? []} formatMoney={formatCurrencyInCents}
                                                    latestSequence={position.revision} onReverse={canManage && !investment.archived ? event => actions.open('reverse', investment, event) : undefined}
															labelClassName={webDashboardClassNames.detailLabel} detailClassName={webDashboardClassNames.detailText} />
														{position.description ? (
																		<View style={{ paddingTop: 2 }}>
																			<Text
																				style={{
																					fontSize: 10,
																					fontWeight: '700',
																					letterSpacing: 0.4,
																					color: 'rgba(255,255,255,0.72)',
																					textTransform: 'uppercase',
																				}}
																			>
																				Descrição
																			</Text>
																			<Text
																				style={{
																					marginTop: 6,
																					fontSize: 13,
																					lineHeight: 18,
																					color: '#FFFFFF',
																				}}
																			>
																				{position.description}
																			</Text>
																		</View>
																	) : null}

																	<View style={{ paddingTop: 2, gap: 2 }}>
																		<View
																			style={{
																				flexDirection: 'row',
																				columnGap: 12,
																			}}
																		>
																			{primaryInvestmentActions.map((action) => (
																				<TouchableOpacity
																					key={`${investment.id}-${action.key}`}
																					activeOpacity={0.85}
																					onPress={action.onPress}
																					style={{
																						width: '31%',
																						minHeight: 44,
																						flexDirection: 'row',
																						alignItems: 'center',
																						gap: 8,
																						paddingVertical: 4,
																					}}
																				>
																					<Icon
																						as={action.icon}
																						size="sm"
																						className="text-white"
																					/>
																					<Text
																						className="text-xs font-semibold text-white"
																						style={{ flexShrink: 1 }}
																					>
																						{action.label}
																					</Text>
																				</TouchableOpacity>
																			))}
																		</View>

																		<View
																			style={{
																				flexDirection: 'row',
																				columnGap: 12,
																			}}
																		>
																			{secondaryInvestmentActions.map((action) => (
																				<TouchableOpacity
																					key={`${investment.id}-${action.key}`}
																					activeOpacity={0.85}
																					onPress={action.onPress}
																					style={{
																						width: '31%',
																						minHeight: 44,
																						flexDirection: 'row',
																						alignItems: 'center',
																						gap: 8,
																						paddingVertical: 4,
																					}}
																				>
																					<Icon
																						as={action.icon}
																						size="sm"
																						className="text-white"
																					/>
																					<Text
																						className="text-xs font-semibold text-white"
																						style={{ flexShrink: 1 }}
																					>
																						{action.label}
																					</Text>
																				</TouchableOpacity>
																			))}
																		</View>
																	</View>
																</VStack>
															</LinearGradient>
														) : null}
													</View>
												</View>
											);
										})}
									</View>
								</VStack>
							)}
						</VStack>
					</ScrollView>
				</View>

				<View style={{ marginHorizontal: -18, paddingBottom: 0, flexShrink: 0 }}>
					<Navigator defaultValue={1} onHardwareBack={handleBackToHome} />
				</View>
				<InvestmentOperationModal model={actions} formatMoney={formatCurrencyInCents} classes={{
					modal: modalContentClassName, input: fieldContainerClassName, inputText: inputField,
					submit: submitButtonClassName, cancel: submitButtonCancelClassName,
				}} />
				{actions.action === 'edit' && (
				<Modal isOpen={actions.action === 'edit'} onClose={actions.close}>
					<ModalBackdrop />
					<KeyboardAvoidingView className="min-h-0 max-h-full w-full shrink items-center"
						behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
						keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
					>
						<ModalContent className={`max-w-[360px] ${modalContentClassName}`}>
							<ModalHeader>
								<ModalTitle>Editar investimento</ModalTitle>
								<ModalCloseButton onPress={actions.close} />
							</ModalHeader>
							<ModalBody>
								{submission.error ? <Text className={LUMUS_CLASS_NAMES.errorText} accessibilityRole="alert">{submission.error}</Text> : null}

								<ScrollView
									keyboardShouldPersistTaps="handled"
									keyboardDismissMode="on-drag"
									contentContainerStyle={{ paddingBottom: 24 }}
								>
									<Text className={`${bodyText} mb-4 text-sm`}>
										Edite os dados do investimento.
									</Text>
									<VStack>
								{renderStandardizedInput({
									label: 'Nome do investimento',
									value: actions.details?.name ?? '',
											maxLength: 100,
									onChangeText: name => { if (actions.details) actions.setDetails({ ...actions.details, name }); },
									placeholder: 'Digite o nome do investimento',
									keyboardType: 'default',
									autoCapitalize: 'sentences',
									returnKeyType: 'next',
									isDisabled: submission.pending,
								})}

								<VStack className="mb-4">
										<Text className={LUMUS_FORM_CLASS_NAMES.label}>Tipo de investimento</Text>
										<Select selectedValue={actions.details?.assetType} isDisabled={submission.pending} onValueChange={assetType => {
											if (actions.details) actions.setDetails({ ...actions.details, assetType: assetType as InvestmentAssetType });
										}}>
											<SelectTrigger variant="outline" size="md" className={fieldContainerClassName}>
												<SelectInput accessibilityLabel="Tipo de investimento" value={actions.details ? investmentAssetTypeLabels[actions.details.assetType] : ''} className={inputField} />
												<SelectIcon />
											</SelectTrigger>
											<SelectPortal><SelectBackdrop /><SelectContent>
												<SelectDragIndicatorWrapper><SelectDragIndicator /></SelectDragIndicatorWrapper>
												<SelectScrollView className="max-h-80 w-full">
												{investmentAssetOptions.map(option => <SelectItem key={option.value} {...option} />)}
											</SelectScrollView>
											</SelectContent></SelectPortal>
										</Select>
									</VStack>
{actions.details?.assetType === 'fixed_income' ? renderStandardizedInput({
									label: 'CDI contratado (%) · opcional',
									value: actions.cdi,
									onChangeText: (text) =>
										actions.setCdi(text.replace(/[^\d.,]/g, '')),
									placeholder: 'Digite o percentual do CDI',
									keyboardType: 'decimal-pad',
									isDisabled: submission.pending,
								}) : null}
								<VStack className="mb-4">
									<Text className={LUMUS_FORM_CLASS_NAMES.label}>
										Prazo de resgate
									</Text>
									<Select
										selectedValue={actions.details?.redemptionTerm ?? 'anytime'}
										onValueChange={(value) =>
											actions.details && actions.setDetails({ ...actions.details, redemptionTerm: value as RedemptionTerm })
										}
										isDisabled={submission.pending}
									>
										<SelectTrigger
											variant="outline"
											size="md"
											className={fieldContainerClassName}
										>
											<SelectInput
												value={redemptionTermLabels[actions.details?.redemptionTerm ?? 'anytime']}
												className={inputField}
											/>
											<SelectIcon />
										</SelectTrigger>
										<SelectPortal>
											<SelectBackdrop />
											<SelectContent>
												<SelectDragIndicatorWrapper>
													<SelectDragIndicator />
												</SelectDragIndicatorWrapper>
												{redemptionOptions.map((option) => (
													<SelectItem
														key={option.value}
														label={option.label}
														value={option.value}
													/>
												))}
											</SelectContent>
										</SelectPortal>
									</Select>
								</VStack>
								<VStack className="mb-4">
									<Text className={LUMUS_FORM_CLASS_NAMES.label}>
										Banco
									</Text>
									<Select
										selectedValue={actions.bankId ?? undefined}
										onValueChange={(value) => actions.setBankId(value)}
										isDisabled={submission.pending}
									>
										<SelectTrigger
											variant="outline"
											size="md"
											className={fieldContainerClassName}
										>
											<SelectInput
												placeholder="Selecione o banco"
												value={
													actions.bankId
														? (bankOptions.banks.find(
															(bank) => bank.id === actions.bankId,
														)?.name ?? '')
														: ''
												}
												className={inputField}
											/>
											<SelectIcon />
										</SelectTrigger>
										<SelectPortal>
											<SelectBackdrop />
											<SelectContent>
												<SelectDragIndicatorWrapper>
													<SelectDragIndicator />
												</SelectDragIndicatorWrapper>
												{bankOptions.banks.length > 0 ? (
													bankOptions.banks.map((bank) => (
														<SelectItem
															key={bank.id}
															label={bank.name}
															value={bank.id}
														/>
													))
												) : (
													<SelectItem
														label="Nenhum banco disponível"
														value="no-bank"
														isDisabled={submission.pending}
													/>
												)}
											</SelectContent>
										</SelectPortal>
									</Select>
								</VStack>
								 {bankOptions.hasMore && <Button variant="link" onPress={() => void bankOptions.loadMore()}>
												<ButtonText>Carregar mais bancos</ButtonText>
											</Button>}
											<VStack className="mb-1">
									<Text className={LUMUS_FORM_CLASS_NAMES.label}>
										Descrição
									</Text>
									<Textarea
										className={textareaContainerClassName}
										isDisabled={submission.pending}
									>
										<TextareaInput
											value={actions.details?.description ?? ''}
												maxLength={500}
												accessibilityLabel="Descrição"
											onChangeText={description => { if (actions.details) actions.setDetails({ ...actions.details, description }); }}
											placeholder="Adicione um contexto para este investimento"
											className={inputField}
										/>
									</Textarea>
								</VStack>
									</VStack>
								</ScrollView>
							</ModalBody>
							<ModalFooter className="gap-3">
								<Button
									variant="outline"
									onPress={actions.close}
									isDisabled={submission.pending}
									className={submitButtonCancelClassName}
								>
									<ButtonText>Cancelar</ButtonText>
								</Button>
								<Button
									onPress={actions.confirm}
									isDisabled={submission.pending}
									className={submitButtonClassName}
								>
									{submission.pending ? (
										<>
											<ButtonSpinner color="white" />
											<ButtonText>Salvando</ButtonText>
										</>
									) : (
										<ButtonText>Salvar alterações</ButtonText>
									)}
								</Button>
							</ModalFooter>
						</ModalContent>
					</KeyboardAvoidingView>
				</Modal>
				)}
				{submission.reference && <MovementReferenceDialog accountName={submission.reference.accountName}
					referenceAt={submission.reference.referenceAt} onChoice={submission.chooseReference} />}
			</View>
		</SafeAreaView>
	);
}
