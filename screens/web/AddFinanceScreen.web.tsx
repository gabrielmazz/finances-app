import { usePostSubmitBehavior } from '@/hooks/usePostSubmitBehavior';
import { reaisToCents } from '@/domain/money';
import { MovementReferenceDialog } from '@/components/uiverse/banks/movement-reference-dialog';
import { useInvestmentBankOptions } from '@/hooks/useInvestmentBankOptions';
import { useInvestmentSubmit } from '@/hooks/useInvestmentSubmit';
import { investmentAssetOptions, investmentAssetTypeLabels, investmentDateFromInput, investmentMoneyInput, type InvestmentAssetType } from '@/utils/investmentPortfolio';
import { financialDateKey, toFinancialCivilDate } from '@/utils/financialCivilDate';
import { validCents } from '@/domain/money';
import MovementFormStatus from '@/components/uiverse/transactions/movement-form-status';

import React from 'react';
import {
KeyboardAvoidingView,
Platform,
Image as RNImage,
ScrollView,
StatusBar,
Text,
useWindowDimensions,
View,
} from 'react-native';
import { SafeAreaView,useSafeAreaInsets } from 'react-native-safe-area-context';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import { Button,ButtonSpinner,ButtonText } from '@/components/ui/button';
import { HStack } from '@/components/ui/hstack';
import { Input,InputField } from '@/components/ui/input';
import { VStack } from '@/components/ui/vstack';
import BankActionsheetSelector from '@/components/uiverse/banks/bank-actionsheet-selector';
import BankBalanceAttachedPanel from '@/components/uiverse/banks/bank-balance-attached-panel';
import Navigator from '@/components/uiverse/navigation/navigator';
import DatePickerField from '@/components/uiverse/shared/date-picker';
import AnimatedContent from '@/components/web/motion/AnimatedContent';
import WebSelectField from '@/components/web/shared/web-select-field';
import Grainient from '@/components/web/visuals/Grainient';
import StrokeText from '@/components/web/visuals/StrokeText';
import {
LUMUS_CLASS_NAMES,
LUMUS_FONT_STACKS,
LUMUS_FORM_CLASS_NAMES,
LUMUS_HERO_COLORS,
LUMUS_LAYOUT_TOKENS,
LUMUS_RUNTIME_COLORS,
} from '@/design-system/tokens';
import { WEB_DASHBOARD_CLASS_NAMES } from '@/design-system/web-dashboard';
import { WEB_EXPENSE_CLASS_NAMES } from '@/design-system/web-forms';
import AddFinancialIllustration from '../../assets/UnDraw/addFinancialScreen.svg';

import { useAppTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import { redemptionTermLabels,type RedemptionTerm } from '@/utils/finance';
import { parsePercentageToBasisPoints } from '@/utils/investmentPortfolio';
import { APP_ROUTE_PATHS,navigateBackOrRoute,navigateToRoute } from '@/utils/navigation';

const redemptionOptions: ReadonlyArray<{ value: RedemptionTerm; label: string }> = [
	{ value: 'anytime', label: redemptionTermLabels.anytime },
	{ value: '1m', label: redemptionTermLabels['1m'] },
	{ value: '3m', label: redemptionTermLabels['3m'] },
	{ value: '6m', label: redemptionTermLabels['6m'] },
	{ value: '1y', label: redemptionTermLabels['1y'] },
	{ value: '2y', label: redemptionTermLabels['2y'] },
	{ value: '3y', label: redemptionTermLabels['3y'] },
];

type FocusableInputKey = 'investment-name' | 'initial-value' | 'cdi';

const formatCurrencyBRL = (valueInCents: number) =>
	new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valueInCents / 100);

const formatDateToBR = (date: Date) => {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${day}/${month}/${year}`;
};

export default function AddFinanceScreenWeb() {

	const { width, height } = useWindowDimensions();
	const compact = width < 720;
	const isDesktop = width >= 1024;
	const { isDarkMode } = useAppTheme();
	const insets = useSafeAreaInsets();
	const runtimeColors = isDarkMode ? LUMUS_RUNTIME_COLORS.dark : LUMUS_RUNTIME_COLORS.light;
	const surfaceBackground = runtimeColors.canvas;
	const heroHeight = Math.max(
		Math.max(height * LUMUS_LAYOUT_TOKENS.heroViewportRatio, LUMUS_LAYOUT_TOKENS.heroMinimumHeight),
		LUMUS_LAYOUT_TOKENS.heroMinimumHeight,
	) + insets.top;
	const cardBackground = 'bg-white dark:bg-slate-950';
	const bodyText = LUMUS_CLASS_NAMES.body;
	const helperText = LUMUS_CLASS_NAMES.helper;
	const inputField = LUMUS_CLASS_NAMES.inputText;
	const fieldContainerClassName = LUMUS_FORM_CLASS_NAMES.input;
	const fieldBankContainerClassName = `${LUMUS_CLASS_NAMES.control} ${LUMUS_CLASS_NAMES.focusRing}`;
	const submitButtonClassName = LUMUS_CLASS_NAMES.primaryButton;
	const submitButtonTextClassName = LUMUS_CLASS_NAMES.primaryButtonText;
	const [investmentName, setInvestmentName] = React.useState('');
	const [initialValueInput, setInitialValueInput] = React.useState('');
	const [initialValueInCents, setInitialValueInCents] = React.useState<number | null>(null);
	const [cdiInput, setCdiInput] = React.useState('');
	const [investmentDate, setInvestmentDate] = React.useState(formatDateToBR(toFinancialCivilDate(new Date())));
	const [selectedRedemptionTerm, setSelectedRedemptionTerm] = React.useState<RedemptionTerm>('anytime');
	const submission = useInvestmentSubmit();
	const applyPostSubmit = usePostSubmitBehavior('addFinance');
	const { pending: isSaving, error: submitError } = submission;
	const [assetType, setAssetType] = React.useState<InvestmentAssetType>('fixed_income');
	const [recordOpening, setRecordOpening] = React.useState(false);
	const [openingValue, setOpeningValue] = React.useState('');
	const [hasSavedOnce, setHasSavedOnce] = React.useState(false);
	const [selectedBankId, setSelectedBankId] = React.useState<string | null>(null);
	const bankData = useInvestmentBankOptions(selectedBankId);
	const { banks: bankOptions, isLoadingBanks, originBalanceInCents: currentBankBalanceInCents, isLoadingBankBalance, reload: loadBanks } = bankData;

	const investmentNameInputRef = React.useRef<any>(null);
	const initialValueInputRef = React.useRef<any>(null);
	const cdiInputRef = React.useRef<any>(null);

	const getInputRef = React.useCallback((key: FocusableInputKey) => {
		if (key === 'investment-name') return investmentNameInputRef;
		if (key === 'initial-value') return initialValueInputRef;
		return cdiInputRef;
	}, []);
	const keyboardScrollOffset = React.useCallback((key: FocusableInputKey) => (key === 'cdi' ? 140 : 120), []);
	const { scrollViewRef, contentBottomPadding, handleInputFocus, handleScroll, scrollEventThrottle } =
		useKeyboardAwareScroll<FocusableInputKey>({
			getInputRef,
			keyboardScrollOffset,
			minBottomPadding: 32,
		});

	const investmentDateISO = investmentDateFromInput(investmentDate);
	const parsedCdiInBasisPoints = cdiInput.trim() ? parsePercentageToBasisPoints(cdiInput) : 0;
	const hasInvestmentName = Boolean(investmentName.trim());
	const hasInitialValue = validCents(initialValueInCents) && initialValueInCents > 0;
	const hasValidInvestmentDate = Boolean(investmentDateISO) &&
		investmentDateISO <= new Date(financialDateKey(new Date())).toISOString().slice(0, 10);
	const hasValidCdi = assetType !== 'fixed_income' || (parsedCdiInBasisPoints !== null && parsedCdiInBasisPoints <= 100_000);
	const isFormBusy = isSaving || isLoadingBanks || !submission.canWrite;
	const isInitialValueDisabled = !hasInvestmentName || isFormBusy;
	const isInvestmentDateDisabled = !hasInitialValue || isFormBusy;
	const isCdiDisabled = isFormBusy;
	const isRedemptionTermDisabled = isFormBusy;
	const isBankSelectionDisabled = bankOptions.length === 0 || isFormBusy;
	const isFormValid = hasInvestmentName && hasInitialValue && hasValidInvestmentDate &&
		hasValidCdi && Boolean(selectedBankId) && (!recordOpening || Boolean(openingValue));

	const resetForm = React.useCallback(() => {
setInvestmentName('');
setInitialValueInput('');
setInitialValueInCents(null);
setCdiInput('');
setInvestmentDate(formatDateToBR(toFinancialCivilDate(new Date())));
setSelectedRedemptionTerm('anytime');
setSelectedBankId(null);
setRecordOpening(false);
setOpeningValue('');
setAssetType('fixed_income');
}, []);
	const handleInitialValueChange = React.useCallback((value: string) => {
		const digitsOnly = value.replace(/\D/g, '');
		if (!digitsOnly) {
			setInitialValueInput('');
			setInitialValueInCents(null);
			setHasSavedOnce(false);
			return;
		}
		const valueInCents = Number.parseInt(digitsOnly, 10);
		setInitialValueInCents(valueInCents);
		setInitialValueInput(formatCurrencyBRL(valueInCents));
		setHasSavedOnce(false);
	}, []);


	React.useEffect(() => { resetForm(); setHasSavedOnce(false); }, [submission.key, resetForm]);

	const handleSaveInvestment = async () => {
		if (!isFormValid || initialValueInCents === null || !selectedBankId) return;
		try {
			const position = {
				bankId: selectedBankId, amount: initialValueInCents, date: investmentDateISO,
				details: { name: investmentName, assetType, redemptionTerm: selectedRedemptionTerm, description: '',
					cdiPercentageInBasisPoints: assetType === 'fixed_income' ? parsedCdiInBasisPoints ?? 0 : 0 },
			};
			const saved = await submission.save(recordOpening
				? { ...position, kind: 'opening', currentValue: reaisToCents(openingValue) }
				: { ...position, kind: 'initial-deposit' });
			if (saved) { setHasSavedOnce(true); applyPostSubmit({ resetForm }); }
		} catch {
			submission.setError('Informe um saldo atual válido em reais.');
		}
	};

	const selectedBankOption = bankOptions.find(bank => bank.id === selectedBankId) ?? null;
	const bankHint = isLoadingBanks
		? 'Carregando bancos disponíveis...'
		: bankOptions.length === 0
			? 'Cadastre um banco para vincular o investimento.'
			: isBankSelectionDisabled
				? 'Selecione a conta vinculada à posição.'
				: 'Escolha a conta vinculada à posição.';
	const fieldColumn = isDesktop ? WEB_EXPENSE_CLASS_NAMES.fieldHalf : WEB_EXPENSE_CLASS_NAMES.fieldFull;
	const inputClassName = `${fieldContainerClassName} ${WEB_EXPENSE_CLASS_NAMES.fieldInput}`;

	return (
		<SafeAreaView className={WEB_DASHBOARD_CLASS_NAMES.screen} style={{ backgroundColor: surfaceBackground }} edges={['left', 'right', 'bottom']}>
			<StatusBar barStyle="light-content" />
			<KeyboardAvoidingView className={WEB_DASHBOARD_CLASS_NAMES.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
				<ScrollView
					ref={scrollViewRef}
					className={WEB_DASHBOARD_CLASS_NAMES.fill}
					contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(110, contentBottomPadding) }}
					showsVerticalScrollIndicator={false}
					keyboardShouldPersistTaps="handled"
					keyboardDismissMode="on-drag"
					onScroll={handleScroll}
					scrollEventThrottle={scrollEventThrottle}
				>
					<View className={WEB_DASHBOARD_CLASS_NAMES.fill} style={{ backgroundColor: surfaceBackground, position: 'relative' }}>
						<View className={WEB_DASHBOARD_CLASS_NAMES.hero} style={{ height: heroHeight, backgroundColor: surfaceBackground }}>
							<RNImage source={LoginWallpaper} accessibilityLabel="Background da tela de investimento" className={WEB_DASHBOARD_CLASS_NAMES.heroImage} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', zIndex: 0 }} resizeMode="cover" />
							<View className="pointer-events-none" style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: heroHeight, opacity: 0.62, zIndex: 1 }}>
								<Grainient className="add-finance-hero-grainient" timeSpeed={0.12} colorBalance={isDarkMode ? 0.08 : -0.12} warpStrength={0.8} warpFrequency={3.5} warpSpeed={1.8} warpAmplitude={100} blendSoftness={0.18} grainAmount={0.08} grainScale={3} grainAnimated contrast={1.08} zoom={0.9} color1={isDarkMode ? LUMUS_HERO_COLORS.dark[0] : LUMUS_HERO_COLORS.light[0]} color2={isDarkMode ? LUMUS_HERO_COLORS.dark[1] : LUMUS_HERO_COLORS.light[1]} color3={isDarkMode ? LUMUS_HERO_COLORS.dark[2] : LUMUS_HERO_COLORS.light[2]} />
							</View>
							<View className={WEB_DASHBOARD_CLASS_NAMES.heroContent} style={{ paddingTop: insets.top + 24, zIndex: 2 }}>
								<StrokeText text="Novo investimento" strokeColor={LUMUS_HERO_COLORS.text} fillColor={LUMUS_HERO_COLORS.text} strokeWidth={1.5} drawDuration={2} fillDelay={1} fontSize={40} fontWeight={600} letterSpacing={-0.5} fontFamily={LUMUS_FONT_STACKS.sans} ease="power3.out" trigger="mount" className={WEB_DASHBOARD_CLASS_NAMES.heroTitle} />
								<AnimatedContent distance={100} direction="vertical" reverse={false} duration={2} ease="power3.out" initialOpacity={0} animateOpacity scale={1} threshold={0.1} delay={0} className={WEB_DASHBOARD_CLASS_NAMES.heroIllustrationAnimation}>
									<AddFinancialIllustration width="40%" height="100%" className="opacity-90" />
								</AnimatedContent>
							</View>
						</View>
						<View className={`${WEB_DASHBOARD_CLASS_NAMES.sheet} ${compact ? WEB_DASHBOARD_CLASS_NAMES.sheetCompact : ''}`} style={{ marginTop: heroHeight - 64, backgroundColor: surfaceBackground, position: 'relative', zIndex: 3 }}>
							<View className={WEB_DASHBOARD_CLASS_NAMES.sheetInner}>
								<View className={`${WEB_EXPENSE_CLASS_NAMES.formSurface} ${cardBackground} rounded-card`} style={{ display: 'flex', flex: 1, flexDirection: 'column' }}>
									<View className={WEB_EXPENSE_CLASS_NAMES.formScroll}>
										<MovementFormStatus loading={isLoadingBanks || isLoadingBankBalance} error={submission.canWrite ? bankData.error : 'A carteira deste contexto está disponível para consulta.'} onRetry={loadBanks} />
										{!isLoadingBanks && !bankData.banksError && bankOptions.length === 0 ? <Text className={helperText}>Cadastre um banco para registrar investimentos.</Text> : null}
										{submitError ? <Text className="text-error-600 dark:text-error-400" accessibilityRole="alert">{submitError}</Text> : null}
										{null}
										<View className={WEB_EXPENSE_CLASS_NAMES.fieldGrid}>
											<VStack className={fieldColumn}>
												<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>Nome do investimento</Text>
												<Input isDisabled={isFormBusy} className={inputClassName}><InputField accessibilityLabel="Nome do investimento" maxLength={100} ref={investmentNameInputRef} placeholder="Ex.: CDB Banco X…" autoComplete="off" value={investmentName} onChangeText={value => { setInvestmentName(value); setHasSavedOnce(false); }} onFocus={() => handleInputFocus('investment-name')} onSubmitEditing={() => initialValueInputRef.current?.focus?.()} autoCapitalize="sentences" autoCorrect={false} returnKeyType="next" className={inputField} /></Input>
											</VStack>
											<VStack className={fieldColumn}>
												<Text className={WEB_EXPENSE_CLASS_NAMES.fieldLabel}>Tipo de investimento</Text>
												<WebSelectField options={investmentAssetOptions} value={assetType}
													onChange={value => setAssetType(value as InvestmentAssetType)}
													isDisabled={isFormBusy} accessibilityLabel="Tipo de investimento" />
											</VStack>
											<VStack className={fieldColumn}>
												<Text className={WEB_EXPENSE_CLASS_NAMES.fieldLabel}>Como registrar</Text>
												<WebSelectField options={[{ value: 'new', label: 'Novo aporte bancário' }, { value: 'existing', label: 'Posição já existente' }]}
													value={recordOpening ? 'existing' : 'new'} onChange={value => setRecordOpening(value === 'existing')}
													isDisabled={isFormBusy} accessibilityLabel="Como registrar" />
											</VStack>
											<VStack className={fieldColumn}>
												<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>Valor inicial investido</Text>
												<Input isDisabled={isInitialValueDisabled} className={inputClassName}><InputField accessibilityLabel="Valor inicial investido" ref={initialValueInputRef} placeholder="Ex.: R$ 0,00…" autoComplete="off" keyboardType="numeric" value={initialValueInput} onChangeText={handleInitialValueChange} onFocus={() => handleInputFocus('initial-value')} returnKeyType="next" className={inputField} /></Input>
											</VStack>
											{recordOpening && <VStack className={fieldColumn}>
												<Text className={WEB_EXPENSE_CLASS_NAMES.fieldLabel}>Saldo bruto atual</Text>
												<Input isDisabled={isFormBusy} className={inputClassName}>
													<InputField accessibilityLabel="Saldo bruto atual" keyboardType="numeric" className={inputField}
														value={openingValue} onChangeText={value => setOpeningValue(investmentMoneyInput(value))} placeholder="R$ 0,00" />
												</Input>
											</VStack>}
											<VStack className={fieldColumn}>
												<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>{recordOpening ? 'Data do saldo informado' : 'Dia do investimento'}</Text>
												<DatePickerField accessibilityLabel={recordOpening ? 'Selecionar data do saldo informado' : 'Selecionar dia do investimento'} value={investmentDate} onChange={value => { setInvestmentDate(value); setHasSavedOnce(false); }} triggerClassName={`${fieldContainerClassName} ${WEB_EXPENSE_CLASS_NAMES.fieldInput}`} inputClassName={inputField} isDisabled={isInvestmentDateDisabled} />
											</VStack>
											{assetType === 'fixed_income' ? <VStack className={fieldColumn}>
												<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>CDI contratado (%) · opcional</Text>
												<Input isDisabled={isCdiDisabled} className={inputClassName}><InputField accessibilityLabel="Percentual do CDI" ref={cdiInputRef} placeholder="Ex.: 110…" autoComplete="off" keyboardType="decimal-pad" value={cdiInput} onChangeText={value => { setCdiInput(value.replace(/[^\d.,]/g, '')); setHasSavedOnce(false); }} onFocus={() => handleInputFocus('cdi')} returnKeyType="done" className={inputField} /></Input>
											</VStack> : null}
											<VStack className={WEB_EXPENSE_CLASS_NAMES.fieldFull}>
												<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>Prazo para resgate</Text>
												<WebSelectField options={redemptionOptions} value={selectedRedemptionTerm} onChange={value => { setSelectedRedemptionTerm(value as RedemptionTerm); setHasSavedOnce(false); }} isDisabled={isRedemptionTermDisabled} accessibilityLabel="Prazo para resgate" />
											</VStack>
											<VStack className={WEB_EXPENSE_CLASS_NAMES.fieldFull}>
												<Text className={`${WEB_EXPENSE_CLASS_NAMES.fieldLabel} ${bodyText}`}>Banco vinculado</Text>
												<BankActionsheetSelector options={bankOptions} selectedId={selectedBankId} selectedLabel={selectedBankOption?.name ?? ''} selectedOption={selectedBankOption} onSelect={bank => { setSelectedBankId(bank.id); setHasSavedOnce(false); }} isDisabled={isBankSelectionDisabled} isDarkMode={isDarkMode} bodyTextClassName={bodyText} helperTextClassName={helperText} triggerClassName={cn(fieldBankContainerClassName, 'relative z-10')} placeholder={isLoadingBanks ? 'Carregando bancos disponíveis...' : 'Selecione o banco vinculado'} sheetTitle="Escolha o banco do investimento" emptyMessage="Nenhum banco disponível." triggerHint={bankHint} disabledHint={bankHint} accessibilityLabel="Selecionar banco do investimento" />
												{selectedBankId && (
													<BankBalanceAttachedPanel>
														{typeof currentBankBalanceInCents === 'number' && (
															<Text className={`${helperText} text-sm text-center`}>
																Saldo disponível no banco vinculado:{' '}
																{isLoadingBankBalance ? 'carregando...' : formatCurrencyBRL(currentBankBalanceInCents)}
															</Text>
														)}
														{isLoadingBankBalance && typeof currentBankBalanceInCents !== 'number' && (
															<Text className={`${helperText} text-sm text-center`}>
																Carregando saldo do banco vinculado...
															</Text>
														)}
														{!isLoadingBankBalance && typeof currentBankBalanceInCents !== 'number' && (
															<Text className="text-sm text-amber-600 dark:text-amber-400 text-center">
																Não foi possível confirmar o saldo do banco. Tente carregar novamente.
															</Text>
														)}
													</BankBalanceAttachedPanel>
												)}
											</VStack>
											{bankData.hasMore && <Button variant="link" onPress={() => void bankData.loadMore()}><ButtonText>Carregar mais bancos</ButtonText></Button>}

										</View>
										<Button className={`${submitButtonClassName} ${WEB_EXPENSE_CLASS_NAMES.submit}`} onPress={() => void handleSaveInvestment()} isDisabled={isFormBusy || !isFormValid || Boolean(bankData.error)}>
											{isSaving ? <><ButtonSpinner /><ButtonText className={submitButtonTextClassName}>Salvando…</ButtonText></> : <ButtonText className={submitButtonTextClassName}>{'Salvar investimento'}</ButtonText>}
										</Button>
										{hasSavedOnce ? <HStack className="mt-4 items-center justify-between gap-3 rounded-control border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900 dark:bg-emerald-950"><Text className="flex-1 text-sm text-emerald-700 dark:text-emerald-300">Investimento salvo e disponível na sua carteira.</Text><Button variant="link" onPress={() => navigateToRoute(APP_ROUTE_PATHS.financialList)}><ButtonText>Ver carteira</ButtonText></Button></HStack> : null}
									</View>
								</View>
							</View>
						</View>
					</View>
				</ScrollView>
				<Navigator defaultValue={1} onHardwareBack={() => { navigateBackOrRoute(APP_ROUTE_PATHS.financialList); return true; }} />
			</KeyboardAvoidingView>
			{submission.reference && <MovementReferenceDialog accountName={submission.reference.accountName}
				referenceAt={submission.reference.referenceAt} onChoice={submission.chooseReference} />}
		</SafeAreaView>
	);
}
