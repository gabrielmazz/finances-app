import { InvestmentCdiEstimate } from '@/components/uiverse/investments/investment-cdi-estimate';
import { LUMUS_CLASS_NAMES, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { InvestmentActivity } from '@/components/uiverse/investments/investment-activity';
import { InvestmentOperationModal } from '@/components/uiverse/investments/investment-operation-modal';
import { MovementReferenceDialog } from '@/components/uiverse/banks/movement-reference-dialog';
import { useInvestmentActions } from '@/hooks/useInvestmentActions';
import { useInvestmentBankOptions } from '@/hooks/useInvestmentBankOptions';
import { investmentPerformance } from '@/utils/investmentPerformance';
import { formatCents } from '@/domain/money';
import { useInvestmentHoldings } from '@/hooks/useInvestmentHoldings';

// Implementação Web independente da carteira. Mantém a paridade com o fluxo
// nativo e permite recursos exclusivos do navegador sem afetar Android/iOS.
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { MantineProvider, Tabs as MantineTabs } from '@mantine/core';
import '@mantine/core/styles.css';
import {
KeyboardAvoidingView,
Platform,
Pressable,
RefreshControl,
Image as RNImage,
ScrollView,
StatusBar,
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
import { Input,InputField } from '@/components/ui/input';
import WebSelectField from '@/components/web/shared/web-select-field';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { Textarea,TextareaInput } from '@/components/ui/textarea';
import { VStack } from '@/components/ui/vstack';

import InvestmentEvolutionChart from '@/components/uiverse/investments/investment-evolution-chart';
import Navigator from '@/components/uiverse/navigation/navigator';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';
import AnimatedContent from '@/components/web/motion/AnimatedContent';
import Grainient from '@/components/web/visuals/Grainient';
import {
HIDDEN_VALUE_PLACEHOLDER,
useValueVisibility,
} from '@/contexts/ValueVisibilityContext';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import FinancialListIllustration from '../../assets/UnDraw/financialListScreen.svg';

import { WEB_EXPENSE_CLASS_NAMES } from '@/design-system/web-forms';
import {
	MANTINE_MOVEMENT_TABS_CLASS_NAMES,
	MANTINE_MOVEMENT_TABS_CSS_VARIABLES,
	getMantineTabsStyles,
} from '@/design-system/mantine';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import { RedemptionTerm,redemptionTermLabels } from '@/utils/finance';
import {
formatBasisPointsAsPercentage,
investmentAssetTypeLabels,
type InvestmentAssetType,
type InvestmentPerformancePeriod,
investmentAssetOptions
} from '@/utils/investmentPortfolio';
import {
APP_ROUTE_PATHS,
navigateToHomeDashboard,
navigateToRoute,
} from '@/utils/navigation';

type StandardizedFinancialInputProps = {
	label: string;
	isDisabled?: boolean;
} & Omit<React.ComponentProps<typeof InputField>, 'className'>;

type InvestmentTimelineTone = {
	accentColor: string;
	lineColor: string;
	iconGradient: [string, string];
};

const INVESTMENT_TIMELINE_TONE: InvestmentTimelineTone = {
	accentColor: '#EC4899',
	lineColor: 'rgba(96, 165, 250, 0.32)',
	iconGradient: ['#DB2777', '#60A5FA'],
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

const performancePeriodOptions: {
	value: InvestmentPerformancePeriod;
	label: string;
}[] = [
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

export default function FinancialListScreenWeb() {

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
				(option) => option.value === nextPeriod,
			);

			if (selectedOption) {
				setPerformancePeriod(selectedOption.value);
			}
		},
		[],
	);
	const performancePeriodTabsStyles = React.useMemo(
		() => getMantineTabsStyles(isDarkMode),
		[isDarkMode],
	);
	const [expandedInvestmentIds, setExpandedInvestmentIds] = React.useState<
		string[]
	>([]);
	const [renderedInvestmentIds, setRenderedInvestmentIds] = React.useState<
		string[]
	>([]);
	const { shouldHideValues } = useValueVisibility();

	const formatCurrencyInCents = (value: number) => shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formatCents(value);
	const portfolioAnalytics = React.useMemo(() => investmentPerformance(investments, holdings.events, holdings.periodStart),
		[investments, holdings.events, holdings.periodStart]);
	const handleNavigateToAdd = () => navigateToRoute(APP_ROUTE_PATHS.addFinance);
	const handleBackToHome = () => { navigateToHomeDashboard(); return true; };
	React.useEffect(() => {
		const visibleIds = new Set(investments.map((investment) => investment.id));
		setExpandedInvestmentIds((previousState) =>
			previousState.filter((id) => visibleIds.has(id)),
		);
		setRenderedInvestmentIds((previousState) =>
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
			<VStack className={WEB_EXPENSE_CLASS_NAMES.fieldFull}>
				<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>
					{label}
				</Text>
				<Input
					className={`${fieldContainerClassName} ${WEB_EXPENSE_CLASS_NAMES.fieldInput}`}
					isDisabled={isDisabled}
				>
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
			setExpandedInvestmentIds((previousState) => {
				if (previousState.includes(investmentId)) {
					return previousState.filter((id) => id !== investmentId);
				}

				setRenderedInvestmentIds((rendered) =>
					rendered.includes(investmentId)
						? rendered
						: [...rendered, investmentId],
				);
				return [...previousState, investmentId];
			});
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
				<ScrollView
					keyboardShouldPersistTaps="handled"
					className={webDashboardClassNames.fill}
					contentContainerStyle={{ flexGrow: 1, paddingBottom: 48 }}
					showsVerticalScrollIndicator={false}
					refreshControl={
						<RefreshControl
							refreshing={holdings.loading}
							onRefresh={holdings.reload}
							tintColor="#FACC15"
						/>
					}
				>
					<View
						className={webDashboardClassNames.fill}
						style={{ backgroundColor: surfaceBackground, position: 'relative' }}
					>
						<View
							className={`${webDashboardClassNames.hero} ${cardBackground}`}
							style={{ height: heroHeight }}
						>
							<RNImage
								source={LoginWallpaper}
								accessibilityLabel="Background da lista de investimentos"
								className={webDashboardClassNames.heroImage}
								style={{
									width: '100%',
									height: '100%',
								}}
								resizeMode="cover"
							/>
							<WebScreenHero
								title="Meus investimentos"
								Illustration={FinancialListIllustration}
								isDarkMode={isDarkMode}
								topPadding={insets.top + 24}
							/>
						</View>

						<View
							className={`${webDashboardClassNames.sheet} ${cardBackground} web:relative web:z-[3]`}
							style={{
								marginTop: heroHeight - 64,
								backgroundColor: surfaceBackground,
								position: 'relative',
								zIndex: 3,
							}}
						>
							<View className={webDashboardClassNames.sheetInner}>
							<VStack
								className={`${webDashboardClassNames.contentFrame} ${webDashboardClassNames.contentPadding} gap-4 pt-4`}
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


										<VStack space="lg">
											<VStack space="lg">
												<View className="flex-row flex-wrap gap-3">
														<Box
															className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}
														>
															<Text
																className={`${helperText} text-xs uppercase tracking-wide`}
															>
																Patrimônio registrado
															</Text>
															<Text className="mt-2 text-2xl font-bold text-violet-600 dark:text-violet-300">
																{formatCurrencyInCents(
																	portfolioAnalytics.projectedValueInCents,
																)}
															</Text>
														</Box>
														<Box
															className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}
														>
															<Text
																className={`${helperText} text-xs uppercase tracking-wide`}
															>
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
														<Box
															className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}
														>
															<Text
																className={`${helperText} text-xs uppercase tracking-wide`}
															>
																Aplicado líquido
															</Text>
															<Text className="mt-2 text-2xl font-bold text-sky-600 dark:text-sky-300">
																{portfolioAnalytics.netAppliedInCents === null ? '—' : formatCurrencyInCents(portfolioAnalytics.netAppliedInCents)}
															</Text>
														</Box>
														<Box
															className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}
														>
															<Text
																className={`${helperText} text-xs uppercase tracking-wide`}
															>
																Resultado no período
															</Text>
															<Text className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-300">
																{portfolioAnalytics.periodGainInCents === null ? '—' : formatCurrencyInCents(portfolioAnalytics.periodGainInCents)}
															</Text>
														</Box>
													</View>

													<VStack className="gap-2">
										<Text
											className={`${webDashboardClassNames.sectionHeadingText} ${bodyText}`}
										>
															Evolução por período
														</Text>
														<Box className={`${notTintedCardClassName} p-1.5`}>
														<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
															<MantineTabs
																value={performancePeriod}
											onChange={value => {
												if (value) handlePerformancePeriodChange(value);
											}}
																variant="pills"
																radius="md"
																color="yellow"
																style={MANTINE_MOVEMENT_TABS_CSS_VARIABLES}
																classNames={MANTINE_MOVEMENT_TABS_CLASS_NAMES}
																styles={performancePeriodTabsStyles}
															>
																<MantineTabs.List grow aria-label="Período da evolução da carteira">
																	{performancePeriodOptions.map(option => (
																		<MantineTabs.Tab key={option.value} value={option.value}>
																			{option.label}
																		</MantineTabs.Tab>
																	))}
																</MantineTabs.List>
															</MantineTabs>
														</MantineProvider>
														</Box>
												</VStack>
											</VStack>

							{portfolioAnalytics.evolution.length > 0 ? (
								<VStack className="gap-2">
									<Text className={`${webDashboardClassNames.sectionHeadingText} ${bodyText}`}>
										Evolução da carteira
									</Text>
									<View style={{ height: 292 }}>
										<InvestmentEvolutionChart
											data={portfolioAnalytics.evolution}
												includeCapital={portfolioAnalytics.netAppliedInCents !== null}
											isDarkMode={isDarkMode}
											shouldHideValues={shouldHideValues}
											dom={{
												focusable: false,
												scrollEnabled: true,
												style: {
													height: 292,
													backgroundColor: 'transparent',
												},
										}}
										/>
									</View>
						</VStack>
					) : null}
												</VStack>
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
											<View className={webDashboardClassNames.timeline}>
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
											const investmentActions = [...primaryInvestmentActions, ...secondaryInvestmentActions];
											const bankAccentColor =
														typeof bankInfo?.colorHex === 'string' &&
														bankInfo.colorHex.trim().length > 0
															? bankInfo.colorHex
															: INVESTMENT_TIMELINE_TONE.accentColor;

													return (
														<View
															key={investment.id}
															className={webDashboardClassNames.timelineRow}
														>
															<View
																className={webDashboardClassNames.timelineRail}
															>
																<View
																	className={webDashboardClassNames.timelineDot}
																	style={{
																		backgroundColor:
																			INVESTMENT_TIMELINE_TONE.accentColor,
																	}}
																/>
																{index < investments.length - 1 ? (
																	<View
																		className={
																			webDashboardClassNames.timelineLine
																		}
																		style={{
																			backgroundColor:
																				INVESTMENT_TIMELINE_TONE.lineColor,
																		}}
																	/>
																) : null}
																	</View>

																	<View
																className={webDashboardClassNames.timelineBody}
															>
																<Pressable
																	onPress={() =>
																		handleToggleInvestmentCard(investment.id)
																	}
																	accessibilityRole="button"
																	accessibilityLabel={`${isExpanded ? 'Recolher' : 'Expandir'} detalhes de ${investment.name}`}
																	accessibilityState={{ expanded: isExpanded }}
																	className={`${webDashboardClassNames.movementHeader} min-h-touch cursor-pointer rounded-2xl py-1 focus-visible:ring-2 focus-visible:ring-lumus-focus`}
																>
																	<View className="w-full flex-row items-center justify-between gap-3">
																		<HStack className="min-w-0 flex-1 items-center gap-3">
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
																						borderColor:
																							'rgba(255,255,255,0.9)',
																					}}
																				/>
																			</LinearGradient>

																			<View className="min-w-0 flex-1">
															<Text
																isTruncated
																className={`${webDashboardClassNames.movementName} ${bodyText}`}
																				>
																					{investment.name}
																				</Text>
															<Text
																isTruncated
																className={`${webDashboardClassNames.movementSubtitle} ${helperText}`}
																				>
																					{bankInfo?.name ?? 'Banco vinculado'}{investment.archived ? ' · Arquivado' : ''}
																				</Text>
																			</View>
																		</HStack>

															<View className={webDashboardClassNames.movementAmount}>
																<Text
																					className={`${webDashboardClassNames.amount} text-lumus-income-light dark:text-lumus-income-dark`}
																				>
																					{formatCurrencyInCents(position.currentValueInCents)}
																				</Text>
																				<HStack className="mt-1 items-center gap-1">
																					<Icon
																						as={CalendarDaysIcon}
																						size="xs"
																						className="text-slate-500"
																					/>
																					<Text
																						className={`${webDashboardClassNames.dateText} ${helperText}`}
																					>
																						{
																							redemptionTermLabels[
																								position.redemptionTerm
																							]
																			}
																	</Text>
																	<Icon
																		as={
																			isExpanded
																				? ChevronUpIcon
																				: ChevronDownIcon
																		}
																		size="sm"
																		className="text-slate-500"
																	/>
																	</HStack>
															</View>
																	</View>
																</Pressable>

																{renderedInvestmentIds.includes(
																	investment.id,
																) ? (
																	<AnimatedContent
																		key={`${investment.id}:detail`}
																		trigger="mount"
																		visible={isExpanded}
																		distance={18}
																		duration={0.36}
																		disappearDuration={0.28}
																		disappearScale={1}
																		ease="power3.out"
																		initialOpacity={0}
																		animateOpacity
																		scale={1}
																		className={
																			webDashboardClassNames.movementDetailAnimation
																		}
																		onDisappearanceComplete={() =>
																			setRenderedInvestmentIds((rendered) =>
																				rendered.filter(
																					(id) => id !== investment.id,
																				),
																			)
																		}
																	>
																		<View
																			className={
																				webDashboardClassNames.movementDetail
																			}
																		>
																			<View
																				pointerEvents="none"
																				className={
																					webDashboardClassNames.movementDetailGrainient
																				}
																			>
																				<Grainient
																					className="investment-detail-grainient"
																					timeSpeed={0.1}
																					warpStrength={0.8}
																					warpFrequency={3.5}
																					warpSpeed={1.6}
																					warpAmplitude={90}
																					blendSoftness={0.2}
																					grainAmount={0.06}
																					grainScale={3}
																					grainAnimated
																					contrast={1.12}
																					zoom={1.05}
																					color1={
																						INVESTMENT_TIMELINE_TONE
																							.iconGradient[0]
																					}
																					color2={
																						INVESTMENT_TIMELINE_TONE.accentColor
																					}
																					color3={
																						INVESTMENT_TIMELINE_TONE
																							.iconGradient[1]
																					}
																				/>
																			</View>
																			<View
																				className={
																					webDashboardClassNames.movementDetailContent
																				}
																			>
																				<VStack className="gap-3">
																					<HStack className="items-start justify-between gap-4">
																						<VStack className="flex-1">
																							<Text
																								className={
																									webDashboardClassNames.detailLabel
																								}
																							>
																								Resumo
																							</Text>
																							<Text
																								className={
																									webDashboardClassNames.detailText
																								}
																							>
																								{summaryText}
																							</Text>
																						</VStack>
																					</HStack>

															<View className={webDashboardClassNames.detailGrid}>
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
																		className={webDashboardClassNames.detailItem}
																	>
																		<Text className={webDashboardClassNames.detailLabel}>
																									{item.label}
																								</Text>
																		<Text className={webDashboardClassNames.detailText}>
																									{item.value}
																								</Text>
																							</View>
																						))}
																					</View>

															<View className={webDashboardClassNames.detailSection}>
																<Text className={webDashboardClassNames.detailLabel}>
																							Saldo registrado
																						</Text>
																<Text className={webDashboardClassNames.detailText}>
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
																<View className={webDashboardClassNames.detailSection}>
																	<Text className={webDashboardClassNames.detailLabel}>
																								Descrição
																							</Text>
																	<Text className={webDashboardClassNames.detailText}>
																								{position.description}
																							</Text>
																						</View>
																					) : null}

															<View className={webDashboardClassNames.detailActions}>
																	{investmentActions.map(
																								(action) => (
																									<Pressable
																										key={`${investment.id}-${action.key}`}
																										onPress={action.onPress}
																										accessibilityRole="button"
																										accessibilityLabel={`${action.label} em ${investment.name}`}
																			className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
																									>
																										<Icon
																											as={action.icon}
																											size="sm"
																											className="text-white"
																										/>
																										<Text
																			className="text-xs font-semibold text-white"
																										>
																											{action.label}
																										</Text>
																									</Pressable>
																	),
																)}
																</View>
																				</VStack>
																			</View>
																		</View>
																	</AnimatedContent>
																) : null}
															</View>
														</View>
													);
												})}
											</View>
										</VStack>
									)}
								</VStack>
							</View>
						</View>
					</View>
				</ScrollView>

				<View
					style={{ marginHorizontal: 0, paddingBottom: 0, flexShrink: 0 }}
				>
					<Navigator defaultValue={1} onHardwareBack={handleBackToHome} />
				</View>
				<InvestmentOperationModal model={actions} formatMoney={formatCurrencyInCents} classes={{
					modal: modalContentClassName, input: fieldContainerClassName, inputText: inputField,
					submit: submitButtonClassName, cancel: submitButtonCancelClassName,
				}} />
				{actions.action === 'edit' && (
				<Modal
					size="md"
					isOpen={actions.action === 'edit'}
					onClose={actions.close}
				>
					<ModalBackdrop />
					<KeyboardAvoidingView className="min-h-0 max-h-full w-full shrink items-center"
						behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
						keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
					>
						<ModalContent className={modalContentClassName}>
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
												<WebSelectField options={investmentAssetOptions} value={actions.details?.assetType ?? ''}
													onChange={assetType => { if (actions.details) actions.setDetails({ ...actions.details, assetType: assetType as InvestmentAssetType }); }}
													isDisabled={submission.pending} accessibilityLabel="Tipo de investimento" />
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
											<Text className={`${bodyText} mb-1 ml-1 text-sm`}>
												Prazo de resgate
											</Text>
											<WebSelectField
												options={redemptionOptions}
												value={actions.details?.redemptionTerm ?? 'anytime'}
												onChange={value => actions.details && actions.setDetails({ ...actions.details, redemptionTerm: value as RedemptionTerm })}
												isDisabled={submission.pending}
												accessibilityLabel="Prazo de resgate"
											/>
										</VStack>
										<VStack className="mb-4">
											<Text className={`${bodyText} mb-1 ml-1 text-sm`}>
												Banco
											</Text>
											<WebSelectField
												options={bankOptions.banks.length > 0
													? bankOptions.banks.map(bank => ({ value: bank.id, label: bank.name }))
													: [{ value: 'no-bank', label: 'Nenhum banco disponível', disabled: true }]}
												value={actions.bankId ?? ''}
												onChange={value => actions.setBankId(value)}
												placeholder="Selecione o banco"
												isDisabled={submission.pending}
												accessibilityLabel="Banco"
											/>
										</VStack>
										 {bankOptions.hasMore && <Button variant="link" onPress={() => void bankOptions.loadMore()}>
												<ButtonText>Carregar mais bancos</ButtonText>
											</Button>}
											<VStack className="mb-1">
											<Text className={`${bodyText} mb-1 ml-1 text-sm`}>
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
