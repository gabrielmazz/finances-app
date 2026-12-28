import { useFinancialForecastData } from '@/hooks/useFinancialForecastData';
// Implementação Web independente da previsão financeira.
import { MantineProvider,Tabs as MantineTabs } from '@mantine/core';
import '@mantine/core/styles.css';
import { LinearGradient } from 'expo-linear-gradient';
import { ChevronDown,ChevronUp,Info,WalletCards } from 'lucide-react-native';
import React from 'react';
import { Pressable,RefreshControl,Image as RNImage,ScrollView,StatusBar,View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Accordion,AccordionContent,AccordionHeader,AccordionItem,AccordionTrigger } from '@/components/ui/accordion';
import { Button,ButtonText } from '@/components/ui/button';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { Popover,PopoverBackdrop,PopoverBody,PopoverContent } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import Navigator from '@/components/uiverse/navigation/navigator';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';
import FinancialForecastChart from '@/components/uiverse/reports/financial-forecast-chart';
import InfoCard from '@/components/uiverse/shared/info-card';
import { HIDDEN_VALUE_PLACEHOLDER,useValueVisibility } from '@/contexts/ValueVisibilityContext';
import { getMantineTabsStyles,MANTINE_MOVEMENT_TABS_CLASS_NAMES,MANTINE_MOVEMENT_TABS_CSS_VARIABLES } from '@/design-system/mantine';
import { LUMUS_CLASS_NAMES,LUMUS_FINANCIAL_GRADIENTS,LUMUS_RUNTIME_COLORS } from '@/design-system/tokens';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import { useSession } from '@/hooks/useSession';
import {
FINANCIAL_FORECAST_PERIOD_OPTIONS,
type FinancialForecastCommitment,
type FinancialForecastCommitmentKind,
type FinancialForecastPeriod,
} from '@/utils/financialForecast';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import FinancialForecastIllustration from '../../assets/UnDraw/financialForecast.svg';

const formatCurrencyBRLBase = (valueInCents: number) =>
	new Intl.NumberFormat('pt-BR', {
		style: 'currency',
		currency: 'BRL',
		minimumFractionDigits: 2,
	}).format(valueInCents / 100);

const formatCompactDate = (value: Date) =>
	new Intl.DateTimeFormat('pt-BR', {
		day: '2-digit',
		month: '2-digit',
	}).format(value);

const formatChartMonthLabel = (value: Date) => new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(value).replace('.', '');

const getCommitmentKindLabel = (kind: FinancialForecastCommitmentKind) => {
	switch (kind) {
		case 'fixed-expense':
		case 'fixed-gain':
			return 'Fixo';
		case 'variable-expense':
		case 'variable-gain':
			return 'Média recorrente';
		case 'scheduled-expense':
		case 'scheduled-gain':
			return 'Lançamento agendado';
		case 'credit-expense':
			return 'Crédito';
		case 'investment-outflow':
			return 'Aporte em investimento';
		case 'investment-inflow':
			return 'Resgate de investimento';
		case 'investment-liquidity':
			return 'Liquidez';
	}
};

const getCommitmentDetail = (commitment: FinancialForecastCommitment) => {
	if (commitment.isOverdue) {
		return `Pendente desde ${formatCompactDate(commitment.date)}`;
	}

	if (commitment.kind === 'investment-liquidity') {
		return 'Informativo: não entra como resgate automático';
	}

	if (commitment.kind === 'credit-expense') {
		return 'Compra no cartão; sem vencimento de fatura disponível para projetar a saída de caixa';
	}

	if (commitment.kind === 'variable-expense' || commitment.kind === 'variable-gain') {
		const recurrence = commitment.historicalOccurrenceMonths
			? `Recorrente em ${commitment.historicalOccurrenceMonths} meses recentes`
			: 'Estimativa de categoria recorrente';
		return commitment.tagName ? `${commitment.tagName} · ${recurrence}` : recurrence;
	}

	return commitment.tagName ? `${formatCompactDate(commitment.date)} · ${commitment.tagName}` : formatCompactDate(commitment.date);
};

const isIncomingCommitment = (kind: FinancialForecastCommitmentKind) =>
	kind === 'fixed-gain' || kind === 'variable-gain' || kind === 'scheduled-gain' || kind === 'investment-inflow';

const getCommitmentToneClassNames = (kind: FinancialForecastCommitmentKind) => {
	if (kind === 'investment-liquidity') {
		return {
			text: 'text-violet-600 dark:text-violet-300',
			background: 'bg-violet-600 dark:bg-violet-300',
		};
	}

	return isIncomingCommitment(kind)
		? {
				text: LUMUS_CLASS_NAMES.incomeText,
				background: 'bg-lumus-income-light dark:bg-lumus-income-dark',
			}
		: {
				text: LUMUS_CLASS_NAMES.expenseText,
				background: 'bg-lumus-expense-light dark:bg-lumus-expense-dark',
			};
};

const FinancialForecastSkeleton = () => (
	<VStack className="gap-5">
		<Skeleton className="h-12 w-full rounded-2xl" />
		<Skeleton className="h-44 w-full rounded-3xl" />
		<HStack className="gap-3">
			<Skeleton className="h-24 flex-1 rounded-2xl" />
			<Skeleton className="h-24 flex-1 rounded-2xl" />
		</HStack>
		<Skeleton className="h-80 w-full rounded-3xl" />
		<Skeleton className="h-32 w-full rounded-3xl" />
	</VStack>
);

export default function FinancialForecastScreenWeb() {
	const { shouldHideValues } = useValueVisibility();
	const { user } = useSession();
	const currentUserId = user?.uid ?? null;
	const [periodInMonths, setPeriodInMonths] = React.useState<FinancialForecastPeriod>(3);
	const { forecast, isLoading, isRefreshing, errorMessage, canRetry, loadForecast } = useFinancialForecastData(currentUserId, periodInMonths);
	const [expandedMonthKeys, setExpandedMonthKeys] = React.useState<string[]>([]);
	const [showAllCommitmentsFor, setShowAllCommitmentsFor] = React.useState<string[]>([]);

	const {
		isDarkMode,
		cardBackground,
		bodyText,
		helperText,
		headingText,
		heroHeight,
		infoCardStyle,
		insets,
		submitButtonClassName,
		submitButtonTextClassName,
		sectionCardClassName,
		notTintedCardClassName,
		webDashboardClassNames,
	} = useScreenStyles();
	const periodTabsStyles = React.useMemo(() => getMantineTabsStyles(isDarkMode), [isDarkMode]);
	const runtimeColors = isDarkMode ? LUMUS_RUNTIME_COLORS.dark : LUMUS_RUNTIME_COLORS.light;

	const formatCurrencyBRL = React.useCallback(
		(valueInCents: number) => (shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formatCurrencyBRLBase(valueInCents)),
		[shouldHideValues],
	);

	const formatSignedCurrencyBRL = React.useCallback(
		(valueInCents: number) => {
			if (shouldHideValues) {
				return HIDDEN_VALUE_PLACEHOLDER;
			}

			return `${valueInCents >= 0 ? '+' : '-'}${formatCurrencyBRLBase(Math.abs(valueInCents))}`;
		},
		[shouldHideValues],
	);

	React.useEffect(() => {
		setExpandedMonthKeys(forecast?.months.slice(0, 1).map(month => month.key) ?? []);
		setShowAllCommitmentsFor([]);
	}, [forecast]);

	const handleSelectPeriod = React.useCallback(
		(nextPeriod: FinancialForecastPeriod) => {
			if (nextPeriod === periodInMonths) {
				return;
			}

			setPeriodInMonths(nextPeriod);
		},
		[periodInMonths],
	);

	const chartData = React.useMemo(() => {
		if (!forecast) {
			return [];
		}

		return [
			{ label: 'Hoje', balanceInCents: forecast.openingBalanceInCents },
			...forecast.months.map(month => ({
				label: formatChartMonthLabel(month.startDate),
				balanceInCents: month.closingBalanceInCents,
			})),
		];
	}, [forecast]);

	const finalMonth = forecast?.months[forecast.months.length - 1] ?? null;
	const forecastTitle = finalMonth ? `Saldo estimado em ${finalMonth.label}` : 'Saldo estimado';

	return (
		<SafeAreaView className="flex-1 bg-slate-50 dark:bg-slate-950" edges={['left', 'right', 'bottom']}>
			<StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

			<View className="flex-1 bg-slate-50 dark:bg-slate-950">
				<View className={`absolute top-0 left-0 right-0 ${cardBackground}`} style={{ height: heroHeight }}>
					<RNImage
						source={LoginWallpaper}
						accessibilityLabel="Background da previsão financeira"
						style={{
							position: 'absolute',
							top: 0,
							left: 0,
							right: 0,
							bottom: 0,
							width: '100%',
							height: '100%',
						}}
						resizeMode="cover"
					/>
					<WebScreenHero
						title="Planejamento de caixa"
						Illustration={FinancialForecastIllustration}
						isDarkMode={isDarkMode}
						topPadding={insets.top + 24}
						illustrationWidth="42%"
					/>
				</View>

				<View
					className={`${webDashboardClassNames.sheet} ${cardBackground} web:relative web:z-[3]`}
					style={{ marginTop: heroHeight - 64 }}
				>
					<View className={`${webDashboardClassNames.contentFrame} ${webDashboardClassNames.contentPadding} flex-1`}>
						<ScrollView
							className="flex-1 w-full"
							contentContainerStyle={{ paddingBottom: 18 }}
							showsVerticalScrollIndicator={false}
							refreshControl={
								<RefreshControl
									refreshing={isRefreshing}
									onRefresh={() => void loadForecast(true)}
									tintColor={runtimeColors.accentStrong}
								/>
							}
						>
							<VStack className="mb-5 mt-4 gap-5">
								<VStack className="gap-3">
									<HStack className="items-center gap-2 px-1">
										<Heading className={`${webDashboardClassNames.sectionHeadingText} ${headingText}`} size="lg">
											Horizonte da previsão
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
													className={LUMUS_CLASS_NAMES.iconButton}
													accessibilityRole="button"
													accessibilityLabel="Informações sobre a previsão financeira"
												>
													<Info size={14} color={runtimeColors.textMuted} />
												</Pressable>
											)}
										>
											<PopoverBackdrop className="bg-transparent" />
											<PopoverContent className="max-w-tooltip" style={infoCardStyle}>
												<PopoverBody className="px-3 py-3">
													<Text className={`${bodyText} text-xs leading-5`}>
														A previsão usa os saldos e lançamentos das contas verificadas disponíveis e combina compromissos recorrentes e médias recentes. Compras no crédito e liquidez de investimentos são informativas; a previsão não cria movimentações.
													</Text>
												</PopoverBody>
											</PopoverContent>
										</Popover>
									</HStack>

									<HStack className="w-full flex-col gap-3 sm:flex-row sm:items-center">
										<View className={`min-w-0 flex-1 ${notTintedCardClassName} p-1.5`}>
											<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
												<MantineTabs
													value={String(periodInMonths)}
													onChange={value => {
														if (!value) return;
														const nextPeriod = Number(value);
														if (FINANCIAL_FORECAST_PERIOD_OPTIONS.includes(nextPeriod as FinancialForecastPeriod)) {
															handleSelectPeriod(nextPeriod as FinancialForecastPeriod);
														}
													}}
													variant="pills"
													radius="md"
													color="yellow"
													style={MANTINE_MOVEMENT_TABS_CSS_VARIABLES}
													classNames={MANTINE_MOVEMENT_TABS_CLASS_NAMES}
													styles={periodTabsStyles}
												>
													<MantineTabs.List grow aria-label="Horizonte da previsão financeira">
														{FINANCIAL_FORECAST_PERIOD_OPTIONS.map(option => (
															<MantineTabs.Tab key={option} value={String(option)}>
																{option} meses
															</MantineTabs.Tab>
														))}
													</MantineTabs.List>
												</MantineTabs>
											</MantineProvider>
										</View>
									</HStack>
								</VStack>
								{(isLoading || isRefreshing) && !forecast ? (
									<FinancialForecastSkeleton />
								) : errorMessage ? (
									<View className={`${sectionCardClassName} px-5 py-5`}>
										<VStack className="gap-4">
											<Text className={`${bodyText} text-sm leading-5`} accessibilityRole="alert">{errorMessage}</Text>
											{canRetry ? (
												<Button className={submitButtonClassName} onPress={() => void loadForecast(true)}>
													<ButtonText className={submitButtonTextClassName}>Tentar novamente</ButtonText>
												</Button>
											) : null}
										</VStack>
									</View>
								) : forecast ? (
									<VStack className="gap-5">
										<LinearGradient
											colors={
												forecast.finalBalanceInCents >= 0
													? LUMUS_FINANCIAL_GRADIENTS.positive
													: LUMUS_FINANCIAL_GRADIENTS.negative
											}
											start={{ x: 0, y: 0 }}
											end={{ x: 1, y: 1 }}
											style={{ borderRadius: 16, paddingHorizontal: 18, paddingVertical: 18 }}
										>
											<VStack className="gap-4">
												<HStack className="items-center justify-between gap-3">
													<HStack className="min-w-0 flex-1 items-center gap-3">
														<View className="h-10 w-10 shrink-0 items-center justify-center rounded-control bg-white/15">
															<WalletCards size={20} color={LUMUS_RUNTIME_COLORS.light.surface} />
														</View>
														<Text numberOfLines={1} className="flex-1 text-xs font-bold uppercase text-white/70">
															{forecastTitle}
														</Text>
													</HStack>
													<View className="rounded-full bg-white/15 px-3 py-1.5">
														<Text className="text-xs font-bold text-white">{periodInMonths} meses</Text>
													</View>
												</HStack>
												<Text className="text-2xl font-extrabold tabular-nums text-white sm:text-3xl">
													{formatCurrencyBRL(forecast.finalBalanceInCents)}
												</Text>
												<Text className="text-sm leading-5 text-white">
													{forecast.finalBalanceInCents >= 0
														? 'O cenário permanece com saldo positivo ao final do período selecionado.'
														: 'O cenário indica saldo negativo em algum ponto do período selecionado.'}
												</Text>
											</VStack>
										</LinearGradient>

										<VStack className="gap-5">
									<HStack className="w-full flex-col gap-3 sm:flex-row">
										<View className={`${sectionCardClassName} min-w-0 flex-1 px-4 py-4`}>
													<Text className={`${helperText} text-xs font-bold uppercase`}>Saldo hoje</Text>
										<Text className={`mt-2 text-xl font-extrabold tabular-nums ${headingText}`}>
														{formatCurrencyBRL(forecast.openingBalanceInCents)}
													</Text>
												</View>
										<View className={`${sectionCardClassName} min-w-0 flex-1 px-4 py-4`}>
													<Text className={`${helperText} text-xs font-bold uppercase`}>Variação prevista</Text>
													<Text
											className={`mt-2 text-xl font-extrabold tabular-nums ${forecast.finalBalanceInCents - forecast.openingBalanceInCents >= 0 ? LUMUS_CLASS_NAMES.incomeText : LUMUS_CLASS_NAMES.expenseText}`}
													>
														{formatSignedCurrencyBRL(
															forecast.finalBalanceInCents - forecast.openingBalanceInCents,
														)}
													</Text>
												</View>
											</HStack>

											{(!forecast.accountListIncomplete && forecast.accountCount === 0) ||
												forecast.unverifiedAccountNames.length > 0 ? (
												<View className="rounded-card border border-lumus-accent/60 bg-lumus-accent-soft px-4 py-3.5 dark:border-lumus-accent-dark/40 dark:bg-lumus-accent-dark/10">
													<VStack className="gap-3">
														<HStack className="items-start gap-2">
															<Info size={17} color={runtimeColors.accentStrong} className="mt-px" />
															<Text className={`${bodyText} flex-1 text-xs leading-5`}>
												{forecast.accountCount === 0
													? 'Nenhuma conta ativa foi encontrada. O saldo inicial da previsão parte de R$ 0,00.'
													: `O saldo de ${forecast.unverifiedAccountNames.join(', ')} não foi incluído porque não pôde ser verificado.`}
															</Text>
														</HStack>
													</VStack>
												</View>
											) : null}
							{forecast.creditCardOutstandingInCents !== null && forecast.creditCardOutstandingInCents > 0 ? (
								<InfoCard
									title="Compras pendentes no cartão"
									description={`Total em compras pendentes: ${formatCurrencyBRL(forecast.creditCardOutstandingInCents)}. A consulta não informa o vencimento da fatura, então esse valor não entra na distribuição mensal.`}
								/>
							) : null}
							{forecast.creditCardOutstandingError ? (
								<Text className={LUMUS_CLASS_NAMES.helper}>
									Não foi possível consultar as compras pendentes no cartão. A previsão bancária não inclui esse valor.
								</Text>
							) : null}
											<View className={`${sectionCardClassName} w-full min-w-0 px-4 py-4`}>
												<VStack className="gap-3">
													<Heading className={`${webDashboardClassNames.sectionHeadingText} ${bodyText}`} size="lg">
														Evolução do saldo
													</Heading>
													<Text className={`${helperText} text-xs`}>
														Saldo inicial e fechamento estimado por mês.
													</Text>
													<View style={{ height: 280 }}>
														<FinancialForecastChart
															data={chartData}
															isDarkMode={isDarkMode}
															shouldHideValues={shouldHideValues}
															dom={{
																focusable: false,
																scrollEnabled: true,
																style: {
																	height: 280,
																	backgroundColor: 'transparent',
																},
															}}
														/>
													</View>
												</VStack>
											</View>
										</VStack>

										<View className={`${sectionCardClassName} w-full min-w-0 px-4 py-4`}>
											<VStack className="gap-4">
												<Heading className={`${webDashboardClassNames.sectionHeadingText} ${bodyText}`} size="lg">
													Detalhamento mensal
												</Heading>
												<Text className={`${helperText} text-xs`}>
													Entradas, saídas e compromissos previstos em cada mês.
												</Text>
												<Accordion type="multiple" variant="unfilled" value={expandedMonthKeys} onValueChange={setExpandedMonthKeys} className="w-full gap-0">
													{forecast.months.map(month => {
													const isExpanded = expandedMonthKeys.includes(month.key);
													const isPositiveMonth = month.netChangeInCents >= 0;
													return (
															<AccordionItem key={month.key} value={month.key} className="w-full border-0 border-b border-slate-200 bg-transparent dark:border-slate-800">
																<AccordionHeader className="w-full"><AccordionTrigger className="min-h-touch w-full px-1 py-4 focus-visible:ring-2 focus-visible:ring-lumus-focus">
																<HStack className="w-full flex-1 items-center justify-between gap-3">
																	<VStack className="flex-1">
																		<Text className={`${headingText} text-sm font-bold`}>
																			{month.label}
																		</Text>
																	</VStack>
																	<HStack className="ml-auto items-center gap-3">
																		<Text
																			className={`text-sm font-bold ${month.closingBalanceInCents >= 0 ? LUMUS_CLASS_NAMES.incomeText : LUMUS_CLASS_NAMES.expenseText}`}
																		>
																			{formatCurrencyBRL(month.closingBalanceInCents)}
																		</Text>
																		{isExpanded ? (
																			<ChevronUp size={18} color={runtimeColors.textMuted} />
																		) : (
																			<ChevronDown size={18} color={runtimeColors.textMuted} />
																		)}
																	</HStack>
																</HStack>
															</AccordionTrigger></AccordionHeader>

															<AccordionContent className="px-1 pb-4 pt-1">
																<VStack className="gap-4">
																	<HStack className="gap-2">
																		<View className={`${notTintedCardClassName} flex-1 px-3 py-3`}>
																			<Text className={`${helperText} text-2xs font-bold uppercase`}>
																				Entradas
																			</Text>
																			<Text
																				className={`mt-1 text-sm font-bold ${LUMUS_CLASS_NAMES.incomeText}`}
																			>
																				{formatCurrencyBRL(month.gainsInCents)}
																			</Text>
																		</View>
																		<View className={`${notTintedCardClassName} flex-1 px-3 py-3`}>
																			<Text className={`${helperText} text-2xs font-bold uppercase`}>
																				Saídas
																			</Text>
																			<Text
																				className={`mt-1 text-sm font-bold ${LUMUS_CLASS_NAMES.expenseText}`}
																			>
																				{formatCurrencyBRL(month.expensesInCents)}
																			</Text>
																		</View>
																		<View className={`${notTintedCardClassName} flex-1 px-3 py-3`}>
																			<Text className={`${helperText} text-2xs font-bold uppercase`}>
																				Variação
																			</Text>
																			<Text
																				className={`mt-1 text-sm font-bold ${isPositiveMonth ? LUMUS_CLASS_NAMES.incomeText : LUMUS_CLASS_NAMES.expenseText}`}
																			>
																				{formatSignedCurrencyBRL(month.netChangeInCents)}
																			</Text>
																		</View>
																	</HStack>

																{month.commitments.length > 0 ? (
																		<VStack className="gap-3">
																			{(showAllCommitmentsFor.includes(month.key) ? month.commitments : month.commitments.slice(0, 3)).map(commitment => {
																				const isIncoming = isIncomingCommitment(commitment.kind);
																				const toneClassNames = getCommitmentToneClassNames(
																					commitment.kind,
																				);
																				return (
																					<HStack key={commitment.id} className="items-center gap-3">
																						<View
																							className={`h-2.5 w-2.5 rounded-full ${toneClassNames.background}`}
																						/>
																						<VStack className="flex-1">
																							<Text
																								numberOfLines={1}
																								className={`${headingText} text-sm font-bold`}
																							>
																								{commitment.name}
																							</Text>
																							<Text
																								numberOfLines={1}
																								className={`${helperText} text-xs`}
																							>
																								{getCommitmentKindLabel(commitment.kind)} ·{' '}
																								{getCommitmentDetail(commitment)}
																							</Text>
																						</VStack>
																						<Text
																							className={`${toneClassNames.text} text-sm font-bold`}
																						>
																							{commitment.kind === 'investment-liquidity'
																								? formatCurrencyBRL(commitment.valueInCents)
																								: `${isIncoming ? '+' : '-'}${formatCurrencyBRL(commitment.valueInCents)}`}
																						</Text>
																					</HStack>
																				);
																			})}
																										{month.commitments.length > 3 ? (
																				<Button
																					variant="link"
																					action="primary"
																					className="min-h-touch self-start"
																					onPress={() => setShowAllCommitmentsFor(current => current.includes(month.key) ? current.filter(key => key !== month.key) : [...current, month.key])}
																				>
																					<ButtonText>
																						{showAllCommitmentsFor.includes(month.key) ? 'Mostrar menos compromissos' : `Mostrar mais ${month.commitments.length - 3} compromissos`}
																					</ButtonText>
																				</Button>
																			) : null}
																		</VStack>
																	) : (
																		<View className="rounded-control border border-slate-200 bg-slate-50 px-3.5 py-3.5 dark:border-slate-800 dark:bg-slate-950">
																			<Text className={`${helperText} text-xs leading-5`}>
																				Nenhum compromisso foi projetado para este mês com os dados
																				disponíveis.
																			</Text>
																		</View>
																	)}
																</VStack>
															</AccordionContent>
														</AccordionItem>
													);
												})}
											</Accordion>
											</VStack>
										</View>
									</VStack>
								) : null}
							</VStack>
						</ScrollView>

						<View className="pb-0">
							<Navigator defaultValue={0} />
						</View>
					</View>
				</View>
			</View>
		</SafeAreaView>
	);
}
