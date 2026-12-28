import { errorMessage } from '@/application/errors';
import { useMovementSubmit } from '@/hooks/useMovementSubmit';
import { usePostSubmitBehavior } from '@/hooks/usePostSubmitBehavior';
import { useFocusEffect } from 'expo-router';
import React from 'react';
import {
BackHandler,
KeyboardAvoidingView,
Platform,
ScrollView,
StatusBar,
TextInput,
View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button,ButtonSpinner,ButtonText } from '@/components/ui/button';
import { Image } from '@/components/ui/image';
import { Input,InputField } from '@/components/ui/input';
import { HStack } from '@/components/ui/hstack';
import { Text } from '@/components/ui/text';
import { Textarea,TextareaInput } from '@/components/ui/textarea';
import { VStack } from '@/components/ui/vstack';

import BankActionsheetSelector,{ type BankActionsheetOption } from '@/components/uiverse/banks/bank-actionsheet-selector';
import BankBalanceAttachedPanel from '@/components/uiverse/banks/bank-balance-attached-panel';
import { showNotifierAlert,type NotifierAlertType } from '@/components/uiverse/feedback/notifier-alert';
import Navigator from '@/components/uiverse/navigation/navigator';
import { PaymentChoiceCard } from '@/components/uiverse/transactions/payment-choice-card';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';
import { navigateToHomeDashboard } from '@/utils/navigation';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import DatePickerField from '@/components/uiverse/shared/date-picker';

import AddRescueIllustration from '../../assets/UnDraw/addRescue.svg';

import { LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { PAYMENT_CHOICE_CLASS_NAMES } from '@/design-system/transactions';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import { cn } from '@/lib/utils';

import MovementFormStatus from '@/components/uiverse/transactions/movement-form-status';
import { useRescueFormData } from '@/hooks/useRescueFormData';
import { toFinancialCivilDate } from '@/utils/financialCivilDate';

type FocusableInputKey = 'rescue-value' | 'rescue-description';
type RescueOperation = 'withdrawal' | 'deposit';

const RESCUE_OPERATION_OPTIONS = [
	{ value: 'withdrawal', label: 'Saque' },
	{ value: 'deposit', label: 'Depósito bancário' },
] as const;

const formatCurrencyBRL = (valueInCents: number) =>
	new Intl.NumberFormat('pt-BR', {
		style: 'currency',
		currency: 'BRL',
	}).format(valueInCents / 100);

const parseDateFromBR = (value: string) => {
	const [day, month, year] = value.split('/');
	if (!day || !month || !year) {
		return null;
	}

	const parsedDay = Number(day);
	const parsedMonth = Number(month);
	const parsedYear = Number(year);

	if (
		Number.isNaN(parsedDay) ||
		Number.isNaN(parsedMonth) ||
		Number.isNaN(parsedYear) ||
		parsedDay <= 0 ||
		parsedMonth <= 0 ||
		parsedMonth > 12 ||
		parsedYear < 1900
	) {
		return null;
	}

	const dateInstance = new Date(parsedYear, parsedMonth - 1, parsedDay);
	if (
		dateInstance.getDate() !== parsedDay ||
		dateInstance.getMonth() + 1 !== parsedMonth ||
		dateInstance.getFullYear() !== parsedYear
	) {
		return null;
	}

	return dateInstance;
};

const formatDateToBR = (date: Date) => {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${day}/${month}/${year}`;
};

export default function AddRescueScreen() {
	const {
		isDarkMode,
		surfaceBackground,
		cardBackground,
		bodyText,
		helperText,
		inputField,
		fieldBankContainerClassName,
		fieldContainerClassName,
		textareaContainerClassName,
		submitButtonClassName,
		heroHeight,
		insets,
		webDashboardClassNames,
	} = useScreenStyles();

	const [selectedBankId, setSelectedBankId] = React.useState<string | null>(null);
	const [selectedDestinationBankId, setSelectedDestinationBankId] = React.useState<string | null>(null);
	const [rescueOperation, setRescueOperation] = React.useState<RescueOperation>('withdrawal');
	const [rescueValueDisplay, setRescueValueDisplay] = React.useState('');
	const [rescueValueInCents, setRescueValueInCents] = React.useState<number | null>(null);
	const [rescueDate, setRescueDate] = React.useState(formatDateToBR(toFinancialCivilDate(new Date())));
	const [rescueDescription, setRescueDescription] = React.useState<string | null>(null);
	const { submit, isSubmitting, resetBankOperation, referenceDialog } = useMovementSubmit();
	const applyPostSubmit = usePostSubmitBehavior('addRescue');
	const parsedRescueDate = React.useMemo(() => parseDateFromBR(rescueDate), [rescueDate]);
	const { personId, banks, destinationBanks, mayAlreadyBeIncluded, isLoadingBanks, banksError,
		currentBankBalanceInCents, isLoadingBankBalance, destinationBalanceInCents, isLoadingDestinationBalance,
		error: rescueDataError, needsBank, reload: reloadRescueData, hasMore, loadMore } = useRescueFormData(
		selectedBankId, parsedRescueDate, rescueOperation, selectedDestinationBankId,
	);
	const mounted = React.useRef(true);
	React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
	const rescueValueInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);
	const rescueDescriptionInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);

	const keyboardScrollOffset = React.useCallback(
		(key: FocusableInputKey) => (key === 'rescue-description' ? 180 : 120),
		[],
	);

	const showScreenAlert = React.useCallback(
		(description: string, type: NotifierAlertType = 'error') => {
			showNotifierAlert({
				description,
				type,
				isDarkMode,
			});
		},
		[isDarkMode],
	);

	const getInputRef = React.useCallback(
		(key: FocusableInputKey) => {
			switch (key) {
				case 'rescue-value':
					return rescueValueInputRef;
				case 'rescue-description':
					return rescueDescriptionInputRef;
				default:
					return null;
			}
		},
		[],
	);

	const {
		scrollViewRef,
		contentBottomPadding,
		handleInputFocus,
		handleScroll,
		scrollEventThrottle,
	} = useKeyboardAwareScroll<FocusableInputKey>({
		getInputRef,
		keyboardScrollOffset,
	});

	useFocusEffect(
		React.useCallback(() => {
			const handleBackPress = () => {
				navigateToHomeDashboard();
				return true;
			};
			const subscription = BackHandler.addEventListener('hardwareBackPress', handleBackPress);
			return () => {
				subscription.remove();
			};
		}, []),
	);

	const handleValueChange = React.useCallback((input: string) => {
		const digitsOnly = input.replace(/\D/g, '');
		if (!digitsOnly) {
			setRescueValueDisplay('');
			setRescueValueInCents(null);
			return;
		}

		const centsValue = parseInt(digitsOnly, 10);
		setRescueValueDisplay(formatCurrencyBRL(centsValue));
		setRescueValueInCents(centsValue);
	}, []);

	const resetRescueForm = React.useCallback(() => {
		resetBankOperation();
		setSelectedBankId(null);
		setSelectedDestinationBankId(null);
		setRescueOperation('withdrawal');
		setRescueValueDisplay('');
		setRescueValueInCents(null);
		setRescueDate(formatDateToBR(toFinancialCivilDate(new Date())));
		setRescueDescription(null);
	}, [resetBankOperation]);

	const handleOperationChange = React.useCallback((operation: RescueOperation) => {
		setRescueOperation(operation);
		setSelectedBankId(null);
		setSelectedDestinationBankId(null);
	}, []);

	React.useEffect(() => { resetRescueForm(); }, [personId, resetRescueForm]);

	const hasInsufficientBalance =
		!mayAlreadyBeIncluded &&
		typeof currentBankBalanceInCents === 'number' &&
		typeof rescueValueInCents === 'number' &&
		rescueValueInCents > currentBankBalanceInCents;
	const hasUnavailableBalance =
		!mayAlreadyBeIncluded &&
		typeof currentBankBalanceInCents === 'number' && currentBankBalanceInCents <= 0;
	const isBalanceValidationUnavailable =
		selectedBankId !== null && !isLoadingBankBalance && typeof currentBankBalanceInCents !== 'number';

	const handleDateSelect = React.useCallback((formatted: string) => {
		setRescueDate(formatted);
	}, [showScreenAlert]);

	const selectedBankLabel = React.useMemo(
		() => banks.find(bank => bank.id === selectedBankId)?.name ?? null,
		[banks, selectedBankId],
	);
	const selectedBankOption = React.useMemo(
		() => banks.find(bank => bank.id === selectedBankId) ?? null,
		[banks, selectedBankId],
	);
	const selectedDestinationBankOption = React.useMemo(
		() => destinationBanks.find(bank => bank.id === selectedDestinationBankId) ?? null,
		[destinationBanks, selectedDestinationBankId],
	);
	const hasRescueValue = rescueValueInCents !== null && Number.isSafeInteger(rescueValueInCents) && rescueValueInCents > 0;
	const requiresOverdraftReason =
		(false);
	const isFormLocked = isSubmitting || false || isLoadingBanks || Boolean(banksError);
	const isOverdraftReasonInvalid = requiresOverdraftReason && (!rescueDescription || rescueDescription.trim().length < 3 || (false));
	const isBankSelectDisabled = isFormLocked || banks.length === 0;
	const isDestinationBankSelectDisabled = isFormLocked || destinationBanks.length === 0;
	const isRescueValueDisabled = isFormLocked || !selectedBankId;
	const isRescueDateDisabled = isFormLocked || !selectedBankId || !hasRescueValue;
	const isRescueDescriptionDisabled = isFormLocked || !selectedBankId || !hasRescueValue || !parsedRescueDate;
	const isSubmitDisabled =
		isSubmitting ||
		isLoadingBanks ||
		!selectedBankId ||
		(rescueOperation === 'deposit' && !selectedDestinationBankId) ||
		!hasRescueValue ||
		!parsedRescueDate ||
		((isLoadingBankBalance || Boolean(rescueDataError) || isOverdraftReasonInvalid || ((false)))) ||
		((hasUnavailableBalance || hasInsufficientBalance)) ||
		(isBalanceValidationUnavailable);

	const handleSubmit = async () => {
		if (isSubmitDisabled || !selectedBankId || rescueValueInCents === null || (rescueOperation === 'deposit' && !selectedDestinationBankId)) return;
		const [day, month, year] = rescueDate.split('/');
		try {
			const date = `${year}-${month}-${day}`;
			const saved = rescueOperation === 'deposit'
				? await submit({ operation: 'cash-deposit', accountId: selectedBankId, destinationAccountId: selectedDestinationBankId!, amountCents: rescueValueInCents, date, explanation: rescueDescription ?? '' })
				: await submit({ operation: 'cash-withdrawal', accountId: selectedBankId, amountCents: rescueValueInCents, date, explanation: rescueDescription ?? '' });
			if (!saved) return;
			if (!mounted.current) return;
			showScreenAlert(rescueOperation === 'deposit' ? 'Depósito bancário registrado.' : 'Saque registrado.', 'success');
			applyPostSubmit({ resetForm: resetRescueForm });
		} catch (error) {
			if (mounted.current) showScreenAlert(errorMessage(error));
		}
	};
	const isCashDeposit = rescueOperation === 'deposit';

	return (
		<SafeAreaView
			className="flex-1 web:w-screen"
			edges={['left', 'right', 'bottom']}
			style={{ backgroundColor: surfaceBackground }}
		>
			{referenceDialog}
			<StatusBar
				barStyle={isDarkMode ? 'light-content' : 'dark-content'}
			/>

			<View className="flex-1 web:w-screen" style={{ backgroundColor: surfaceBackground }}>
				<KeyboardAvoidingView
					behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
					keyboardVerticalOffset={Platform.OS === 'ios' ? 120 : 0}
					className="flex-1"
				>
					<View className="flex-1 web:w-screen" style={{ backgroundColor: surfaceBackground }}>
						<View
							className={`absolute top-0 left-0 right-0 web:w-screen ${cardBackground}`}
							style={{ height: heroHeight }}
						>
							<Image
								source={LoginWallpaper}
									alt={isCashDeposit ? 'Background do depósito bancário' : 'Background da tela de saque em dinheiro'}
								className="w-full h-full rounded-b-3xl absolute"
								resizeMode="cover"
							/>

							<WebScreenHero
										title={isCashDeposit ? 'Depósito bancário' : 'Saque em dinheiro'}
					Illustration={AddRescueIllustration}
					isDarkMode={isDarkMode}
					topPadding={insets.top + 24}
				/>
						</View>

						<ScrollView
							ref={scrollViewRef}
							keyboardShouldPersistTaps="handled"
							keyboardDismissMode="on-drag"
										className={`flex-1 rounded-t-3xl ${cardBackground} px-6 pb-1 ${webDashboardClassNames.webSheet}`}
							style={{ marginTop: heroHeight - 64 }}
							contentContainerStyle={{ paddingBottom: Math.max(32, contentBottomPadding - 108) }}
							onScroll={handleScroll}
							scrollEventThrottle={scrollEventThrottle}
						>
									<VStack className={`justify-between mt-4 ${webDashboardClassNames.webContentFrame} ${webDashboardClassNames.webContentPadding}`}>
									<MovementFormStatus loading={isLoadingBanks || isLoadingBankBalance || isLoadingDestinationBalance} error={rescueDataError} onRetry={reloadRescueData} />
								{hasMore ? <Button variant="outline" isDisabled={isLoadingBanks || isSubmitting} onPress={loadMore}><ButtonText>Carregar mais contas</ButtonText></Button> : null}
									{needsBank && !isCashDeposit ? <VStack className="mb-4 gap-2"><Text className={helperText}>Cadastre um banco ativo para registrar o saque.</Text><Button variant="outline" onPress={reloadRescueData}><ButtonText>Atualizar bancos</ButtonText></Button></VStack> : null}
									<VStack className="mb-4">
										<Text className={LUMUS_FORM_CLASS_NAMES.label}>Tipo de operação</Text>
										<PaymentChoiceCard accessibilityLabel="Tipo de operação de dinheiro" value={rescueOperation} onChange={handleOperationChange}
											options={RESCUE_OPERATION_OPTIONS} indicatorClassName={PAYMENT_CHOICE_CLASS_NAMES.indicator}
											iconClassName={PAYMENT_CHOICE_CLASS_NAMES.icon} isDisabled={isFormLocked} />
									</VStack>
								<HStack className={isCashDeposit ? 'w-full flex-col gap-4 md:flex-row' : 'w-full flex-col'}>
								<VStack className={isCashDeposit ? 'mb-4 min-w-0 w-full md:w-0 md:flex-1' : 'mb-4 w-full'}>
										<Text className={LUMUS_FORM_CLASS_NAMES.label}>{isCashDeposit ? 'Conta com dinheiro' : 'Banco de origem'}</Text>
									<BankActionsheetSelector
										options={banks}
										selectedId={selectedBankId}
										selectedLabel={selectedBankLabel}
										selectedOption={selectedBankOption}
										onSelect={(bank: BankActionsheetOption) => setSelectedBankId(bank.id)}
										isDisabled={isBankSelectDisabled}
										isDarkMode={isDarkMode}
										bodyTextClassName={bodyText}
										helperTextClassName={helperText}
										triggerClassName={cn(fieldBankContainerClassName, 'w-full relative z-10')}
										placeholder={isCashDeposit ? 'Selecione a conta de onde saiu o dinheiro' : 'Selecione o banco do qual o valor foi retirado'}
										sheetTitle={isCashDeposit ? 'Escolha a conta com dinheiro' : 'Escolha o banco de origem'}
										emptyMessage="Nenhum banco disponível."
										triggerHint={isCashDeposit ? 'Escolha a conta que contém o dinheiro depositado.' : 'Escolha de onde o dinheiro saiu.'}
										disabledHint={
											isLoadingBanks
												? 'Carregando bancos disponíveis...'
												: banks.length === 0
												? (isCashDeposit ? '' : 'Cadastre um banco para registrar o saque.')
													: 'Banco indisponível no momento.'
										}
										accessibilityLabel={isCashDeposit ? 'Selecionar conta com dinheiro para o depósito' : 'Selecionar banco de origem do saque'}
									/>
									{selectedBankId && (
										<BankBalanceAttachedPanel className="mx-2 px-2 md:mx-7 md:px-4">
											{typeof currentBankBalanceInCents === 'number' && (
												<Text className={`${helperText} text-sm text-center`}>
														{isCashDeposit ? 'Saldo disponível na conta com dinheiro:' : 'Saldo disponível no banco de origem:'}{' '}
													{isLoadingBankBalance
														? 'carregando...'
														: formatCurrencyBRL(currentBankBalanceInCents)}
												</Text>
											)}
											{isLoadingBankBalance && typeof currentBankBalanceInCents !== 'number' && (
												<Text className={`${helperText} text-sm text-center`}>
														{isCashDeposit ? 'Carregando saldo da conta com dinheiro...' : 'Carregando saldo do banco de origem...'}
												</Text>
											)}
											{!isLoadingBankBalance && typeof currentBankBalanceInCents !== 'number' && (
												<Text className="text-sm text-amber-600 dark:text-amber-400 text-center">
														{isCashDeposit ? 'Não foi possível confirmar o saldo da conta com dinheiro.' : 'Não foi possível confirmar o saldo do banco. Tente carregar novamente.'}
												</Text>
											)}
										</BankBalanceAttachedPanel>
									)}
									</VStack>
									{isCashDeposit && <VStack className="mb-4 min-w-0 w-full md:w-0 md:flex-1">
										<Text className={LUMUS_FORM_CLASS_NAMES.label}>Banco de destino</Text>
										<BankActionsheetSelector options={destinationBanks} selectedId={selectedDestinationBankId}
											selectedLabel={selectedDestinationBankOption?.name ?? null} selectedOption={selectedDestinationBankOption}
											onSelect={(bank: BankActionsheetOption) => setSelectedDestinationBankId(bank.id)} isDisabled={isDestinationBankSelectDisabled}
											isDarkMode={isDarkMode} bodyTextClassName={bodyText} helperTextClassName={helperText}
										triggerClassName={cn(fieldBankContainerClassName, 'w-full relative z-10')} placeholder="Selecione o banco que recebeu o depósito"
											sheetTitle="Escolha o banco de destino" emptyMessage="Nenhum banco disponível."
											triggerHint="Escolha a conta bancária que recebeu o depósito."
										disabledHint={isLoadingBanks ? 'Carregando bancos disponíveis...' : ''}
											accessibilityLabel="Selecionar banco de destino do depósito" />
										{selectedDestinationBankId && (
											<BankBalanceAttachedPanel className="mx-2 px-2 md:mx-7 md:px-4">
												{typeof destinationBalanceInCents === 'number' && (
													<Text className={`${helperText} text-sm text-center`}>
														Saldo disponível no banco de destino:{' '}
														{isLoadingDestinationBalance ? 'carregando...' : formatCurrencyBRL(destinationBalanceInCents)}
													</Text>
												)}
												{isLoadingDestinationBalance && typeof destinationBalanceInCents !== 'number' && (
													<Text className={`${helperText} text-sm text-center`}>Carregando saldo do banco de destino...</Text>
												)}
												{!isLoadingDestinationBalance && typeof destinationBalanceInCents !== 'number' && (
													<Text className="text-sm text-amber-600 dark:text-amber-400 text-center">Não foi possível confirmar o saldo da conta.</Text>
												)}
											</BankBalanceAttachedPanel>
										)}
									</VStack>}
									</HStack>

								<VStack className="mb-4">
										<Text className={LUMUS_FORM_CLASS_NAMES.label}>{isCashDeposit ? 'Valor do depósito' : 'Valor do saque'}</Text>
									<Input className={fieldContainerClassName} isDisabled={isRescueValueDisabled}>
										<InputField
											ref={rescueValueInputRef as any}
											placeholder="Ex: R$ 150,00"
											value={rescueValueDisplay}
											onChangeText={handleValueChange}
											keyboardType="numeric"
											className={inputField}
											editable={!isRescueValueDisabled}
											onFocus={() => handleInputFocus('rescue-value')}
										/>
									</Input>
								</VStack>

								<VStack className="mb-4">
										<Text className={LUMUS_FORM_CLASS_NAMES.label}>{isCashDeposit ? 'Data do depósito' : 'Data do saque'}</Text>
									<DatePickerField
										value={rescueDate}
										onChange={handleDateSelect}
										triggerClassName={fieldContainerClassName}
										inputClassName={inputField}
										placeholder={isCashDeposit ? 'Selecione a data do depósito' : 'Selecione a data do saque'}
										isDisabled={isRescueDateDisabled}
									/>
								</VStack>

								<VStack className="mb-4">
									<Text className={LUMUS_FORM_CLASS_NAMES.label}>Observações</Text>
									<Textarea className={textareaContainerClassName} isDisabled={isRescueDescriptionDisabled}>
										<TextareaInput
											ref={rescueDescriptionInputRef as any}
											placeholder={isCashDeposit ? '(Opcional) Informe detalhes relevantes sobre este depósito...' : '(Opcional) Informe detalhes relevantes sobre este saque...'}
											value={rescueDescription ?? ''}
											onChangeText={setRescueDescription}
											className={`${inputField} pt-2`}
											editable={!isRescueDescriptionDisabled}
											onFocus={() => handleInputFocus('rescue-description')}
										/>
									</Textarea>
									{requiresOverdraftReason && true ? <Text className="mt-2 text-sm text-warning-600 dark:text-warning-400" accessibilityLiveRegion="polite">{'Este saque deixa o banco negativo. Justifique nas observações (mínimo de 3 caracteres).'}</Text> : null}
								</VStack>

								<Button
									className={`${submitButtonClassName} web:mt-2 web:h-12`}
									onPress={handleSubmit}
									isDisabled={isSubmitDisabled}
								>
										{isSubmitting ? <ButtonSpinner /> : <ButtonText>{isCashDeposit ? 'Registrar depósito' : 'Registrar saque'}</ButtonText>}
								</Button>
							</VStack>
						</ScrollView>
					</View>
				</KeyboardAvoidingView>

				<View
					style={{
						marginHorizontal: -18,
						paddingBottom: 0,
						flexShrink: 0,
					}}
				>
					<Navigator defaultValue={1} />
				</View>
			</View>
		</SafeAreaView>
	);
}
