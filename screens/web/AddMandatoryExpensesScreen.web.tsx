import { useInlineCategory } from '@/hooks/useInlineCategory';
import { showFeatureUnavailable } from '@/components/app/feature-unavailable';
import MovementFormStatus from '@/components/uiverse/transactions/movement-form-status';
import { useBankMovementsRequest } from '@/hooks/useBankMovementsRequest';
import { errorMessage } from '@/application/errors';
import { civilDay } from '@/domain/mandatory';
import { useMandatoryTemplate } from '@/hooks/useMandatoryTemplate';
import { movementCategorySelection } from '@/hooks/useMovementOptions';
import { usePostSubmitBehavior } from '@/hooks/usePostSubmitBehavior';
import { financialMovementExtensionsEnabled, selectedFinancialProject } from '@/firebase/config';

import { getMantineNumberInputClassNames } from '@/design-system/mantine';
import { cn } from '@/lib/utils';
import { MantineProvider,NumberInput } from '@mantine/core';
import '@mantine/core/styles.css';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import {
KeyboardAvoidingView,
Platform,
Pressable,
Image as RNImage,
ScrollView,
StatusBar,
Text,
TextInput,
View,
useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
Accordion,
AccordionContent,
AccordionHeader,
AccordionIcon,
AccordionItem,
AccordionTitleText,
AccordionTrigger,
} from '@/components/ui/accordion';
import { Button,ButtonSpinner,ButtonText } from '@/components/ui/button';
import { HStack } from '@/components/ui/hstack';
import { ChevronDownIcon,ChevronUpIcon } from '@/components/ui/icon';
import { Input,InputField } from '@/components/ui/input';
import { Popover,PopoverBackdrop,PopoverBody,PopoverContent } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Textarea,TextareaInput } from '@/components/ui/textarea';
import { VStack } from '@/components/ui/vstack';
import TagActionsheetSelector,{ type TagActionsheetOption } from '@/components/uiverse/categories/tag-actionsheet-selector';
import { showNotifierAlert } from '@/components/uiverse/feedback/notifier-alert';
import Navigator from '@/components/uiverse/navigation/navigator';
import TimePickerField from '@/components/uiverse/recurring/time-picker-field';
import DatePickerField from '@/components/uiverse/shared/date-picker';
import WebSelectField from '@/components/web/shared/web-select-field';

import { APP_ROUTE_PATHS,navigateToHomeDashboard } from '@/utils/navigation';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import { MAX_MONTHLY_BUSINESS_DAY } from '@/utils/businessCalendar';
import {
MAX_MANDATORY_INSTALLMENTS,
getMandatoryInstallmentEndDateFromTotal,
getMandatoryInstallmentTotalFromDateRange,
normalizeMandatoryInstallmentDate,
normalizeMandatoryInstallmentTotal,
sanitizeMandatoryInstallmentInput
} from '@/utils/mandatoryInstallments';

// Importação do SVG
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';
import { ScreenDismissKeyboard } from '@/components/uiverse/shared/screen-dismiss-keyboard';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import type { TagIconFamily,TagIconStyle } from '@/hooks/useTagIcons';
import {
MANDATORY_REMINDER_CONFIG_VERSION,
isMandatoryReminderConfigured,
normalizeMandatoryReminderDaysBefore
} from '@/utils/mandatoryReminderConfig';
import {
DEFAULT_MANDATORY_REMINDER_HOUR,
DEFAULT_MANDATORY_REMINDER_MINUTE,
DEFAULT_MANDATORY_REMINDER_TIME,
formatMandatoryReminderTime,
isMandatoryReminderTimeValid,
parseMandatoryReminderTime,
} from '@/utils/mandatoryReminderTime';
import { Info } from 'lucide-react-native';
import AddMandatoryExpensesListIllustration from '../../assets/UnDraw/addMandatoryExpensesScreen.svg';

type TagOption = {
	id: string;
	name: string;
	iconFamily?: TagIconFamily | null;
	iconName?: string | null;
	iconStyle?: TagIconStyle | null;
};
type FocusableInputKey = 'expense-name' | 'expense-value' | 'due-day' | 'installments' | 'description';

const formatCurrencyBRL = (valueInCents: number) =>
	new Intl.NumberFormat('pt-BR', {
		style: 'currency',
		currency: 'BRL',
	}).format(valueInCents / 100);

const formatDateToBR = (date: Date) => {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${day}/${month}/${year}`;
};

const parseDateFromBR = (value: string) => {
	const [dayStr, monthStr, yearStr] = value.split('/');
	const day = Number(dayStr);
	const month = Number(monthStr);
	const year = Number(yearStr);

	if (!day || !month || !year) {
		return null;
	}

	const candidate = new Date(year, month - 1, day);
	if (
		candidate.getFullYear() !== year ||
		candidate.getMonth() !== month - 1 ||
		candidate.getDate() !== day
	) {
		return null;
	}

	return candidate;
};

const formatValueInput = (value: string) => value.replace(/\D/g, '');
const sanitizeDueDay = (value: string) => value.replace(/\D/g, '').slice(0, 2);
const MANDATORY_REMINDER_DAY_OPTIONS: Array<{ value: string; label: string }> = [
	{ value: '0', label: 'Somente no vencimento' },
	{ value: '1', label: '1 dia antes (1 aviso)' },
	{ value: '2', label: '2 dias antes (2 avisos)' },
	{ value: '3', label: '3 dias antes (3 avisos)' },
];
export default function AddMandatoryExpensesScreen() {
	const { width } = useWindowDimensions();
	const compact = width < 720;
	const {
		isDarkMode,
		surfaceBackground,
		cardBackground,
		bodyText,
		helperText,
		inputField,
		fieldContainerClassName,
		fieldContainerCardClassName,
		textareaContainerClassName,
		submitButtonClassName,
		heroHeight,
		insets,
		infoCardStyle,
		switchTrackColor,
		switchThumbColor,
		switchActiveThumbColor,
		switchIosBackgroundColor,
		webDashboardClassNames,
		webExpenseClassNames,
	} = useScreenStyles();
	const params = useLocalSearchParams<{ expenseId?: string | string[] }>();
	const editingExpenseId = React.useMemo(() => {
		const raw = Array.isArray(params.expenseId) ? params.expenseId[0] : params.expenseId;
		return raw && raw.trim().length > 0 ? raw : null;
	}, [params.expenseId]);

	const entry = useMandatoryTemplate('expense', editingExpenseId);
	const supportsCreditPayments = financialMovementExtensionsEnabled(selectedFinancialProject());
	const tagOptions = entry.tagOptions as TagOption[];
	const applyPostSubmit = usePostSubmitBehavior('addMandatoryExpenses');
	const [selectedTagId, setSelectedTagId] = React.useState<string | null>(null);
	const [pinnedCategory, setPinnedCategory] = React.useState<TagActionsheetOption | null>(null);
	const [selectedTagName, setSelectedTagName] = React.useState<string | null>(null);
	const isLoadingTags = entry.tags.loading && !tagOptions.length;

	const [expenseName, setExpenseName] = React.useState('');
	const [valueDisplay, setValueDisplay] = React.useState('');
	const [valueInCents, setValueInCents] = React.useState<number | null>(null);
	const [dueDay, setDueDay] = React.useState('');
	const [usesBusinessDays, setUsesBusinessDays] = React.useState(false);
	const [creditPaymentEnabled, setCreditPaymentEnabled] = React.useState(false);
	const [installmentsEnabled, setInstallmentsEnabled] = React.useState(false);
	const [installmentTotal, setInstallmentTotal] = React.useState('');
	const [installmentTotalValueDisplay, setInstallmentTotalValueDisplay] = React.useState('');
	const [installmentTotalValueInCents, setInstallmentTotalValueInCents] = React.useState<number | null>(null);
	const [installmentStartDate, setInstallmentStartDate] = React.useState(() => formatDateToBR(new Date()));
	const [installmentEndDate, setInstallmentEndDate] = React.useState('');
	const [settledInstallmentsCount, setSettledInstallmentsCount] = React.useState(0);
	const [description, setDescription] = React.useState('');
	// Segue [[Despesas Fixas]]: o lembrete só é liberado quando o template base estiver completo.
	const [reminderEnabled, setReminderEnabled] = React.useState(false);
	const [reminderTime, setReminderTime] = React.useState(DEFAULT_MANDATORY_REMINDER_TIME);
	const [reminderDaysBefore, setReminderDaysBefore] = React.useState<0 | 1 | 2 | 3>(1);
	const [reminderOnDueDate, setReminderOnDueDate] = React.useState(false);
	const [openDueSection, setOpenDueSection] = React.useState<string | null>(null);
	const [openOptionalSection, setOpenOptionalSection] = React.useState<string | null>(null);
	const [, setSelectedExpenseId] = React.useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = React.useState(false);

	const [, setLastPaymentCycle] = React.useState<string | null>(null);
	const submitLockRef = React.useRef<object | null>(null);
	const { personId, cancelRequest: cancelTagsRequest } = useBankMovementsRequest('mandatory-expense-form');

	const isPrefilling = entry.loading;
	const currentFormScope = JSON.stringify([personId, editingExpenseId]);
	const formScopeRef = React.useRef(currentFormScope); formScopeRef.current = currentFormScope;
	const tagsError = entry.tags.error;
	const [submitError, setSubmitError] = React.useState<string | null>(null);
	const mounted = React.useRef(true);
	React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
	const selectedTagLabel = React.useMemo(() => {
		if (!selectedTagId) {
			return null;
		}
		return tagOptions.find(tag => tag.id === selectedTagId)?.name ?? selectedTagName ?? null;
	}, [selectedTagId, selectedTagName, tagOptions]);

	const expenseNameInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);
	const expenseValueInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);
	const dueDayInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);
	const installmentsInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);
	const descriptionInputRef = React.useRef<import('react').ComponentRef<typeof TextInput> | null>(null);
	const keyboardScrollOffset = React.useCallback(
		(key: FocusableInputKey) => {
			if (key === 'description') {
				return 180;
			}

			return 120;
		},
		[],
	);

	const handleValueChange = React.useCallback((input: string) => {
		const digitsOnly = formatValueInput(input);
		if (!digitsOnly) {
			setValueDisplay('');
			setValueInCents(null);
			return;
		}

		const centsValue = parseInt(digitsOnly, 10);
		setValueInCents(centsValue);
		setValueDisplay(formatCurrencyBRL(centsValue));
	}, []);

	const handleDueDayChange = React.useCallback((input: string) => {
		setDueDay(sanitizeDueDay(input));
	}, []);

	const handleInstallmentTotalChange = React.useCallback((input: string) => {
		const sanitizedValue = sanitizeMandatoryInstallmentInput(input);
		setInstallmentTotal(sanitizedValue);

		const normalizedTotal = normalizeMandatoryInstallmentTotal(Number(sanitizedValue));
		const parsedStartDate = parseDateFromBR(installmentStartDate);
		const computedEndDate = getMandatoryInstallmentEndDateFromTotal(parsedStartDate, normalizedTotal);
		setInstallmentEndDate(computedEndDate ? formatDateToBR(computedEndDate) : '');

		if (normalizedTotal !== null && installmentTotalValueInCents !== null) {
			const monthlyValueInCents = Math.floor(installmentTotalValueInCents / normalizedTotal);
			setValueInCents(monthlyValueInCents > 0 ? monthlyValueInCents : null);
			setValueDisplay(monthlyValueInCents > 0 ? formatCurrencyBRL(monthlyValueInCents) : '');
		}
	}, [installmentStartDate, installmentTotalValueInCents]);

	const handleInstallmentTotalValueChange = React.useCallback((input: string) => {
		const digitsOnly = formatValueInput(input);
		if (!digitsOnly) {
			setInstallmentTotalValueDisplay('');
			setInstallmentTotalValueInCents(null);
			return;
		}

		const totalValueInCents = parseInt(digitsOnly, 10);
		setInstallmentTotalValueInCents(totalValueInCents);
		setInstallmentTotalValueDisplay(formatCurrencyBRL(totalValueInCents));

		const normalizedTotal = normalizeMandatoryInstallmentTotal(Number(installmentTotal));
		if (normalizedTotal !== null) {
			const monthlyValueInCents = Math.floor(totalValueInCents / normalizedTotal);
			setValueInCents(monthlyValueInCents > 0 ? monthlyValueInCents : null);
			setValueDisplay(monthlyValueInCents > 0 ? formatCurrencyBRL(monthlyValueInCents) : '');
		}
	}, [installmentTotal]);

	const handleInstallmentsToggle = React.useCallback((value: boolean) => {
		setOpenOptionalSection('optional');
		setInstallmentsEnabled(value);
		if (value) {
			const todayLabel = formatDateToBR(new Date());
			const nextStartDate = installmentStartDate || todayLabel;
			const nextTotal = normalizeMandatoryInstallmentTotal(Number(installmentTotal)) ?? Math.max(1, settledInstallmentsCount);
			setInstallmentStartDate(nextStartDate);
			setInstallmentTotal(String(nextTotal));
			const nextTotalValueInCents = installmentTotalValueInCents ?? valueInCents;
			setInstallmentTotalValueInCents(nextTotalValueInCents);
			setInstallmentTotalValueDisplay(nextTotalValueInCents ? formatCurrencyBRL(nextTotalValueInCents) : '');
			if (nextTotalValueInCents !== null) {
				const monthlyValueInCents = Math.floor(nextTotalValueInCents / nextTotal);
				setValueInCents(monthlyValueInCents > 0 ? monthlyValueInCents : null);
				setValueDisplay(monthlyValueInCents > 0 ? formatCurrencyBRL(monthlyValueInCents) : '');
			}
			const computedEndDate = getMandatoryInstallmentEndDateFromTotal(parseDateFromBR(nextStartDate), nextTotal);
			setInstallmentEndDate(computedEndDate ? formatDateToBR(computedEndDate) : '');
		} else {
			setInstallmentEndDate('');
			setInstallmentTotalValueDisplay('');
			setInstallmentTotalValueInCents(null);
		}
	}, [installmentStartDate, installmentTotal, installmentTotalValueInCents, settledInstallmentsCount, valueInCents]);

	const handleInstallmentStartDateChange = React.useCallback((formattedValue: string, date: Date) => {
		setInstallmentStartDate(formattedValue);
		const normalizedTotal = normalizeMandatoryInstallmentTotal(Number(installmentTotal));
		const computedEndDate = getMandatoryInstallmentEndDateFromTotal(date, normalizedTotal);
		setInstallmentEndDate(computedEndDate ? formatDateToBR(computedEndDate) : '');
	}, [installmentTotal]);

	const handleInstallmentEndDateChange = React.useCallback((formattedValue: string, date: Date) => {
		setInstallmentEndDate(formattedValue);
		const totalFromRange = getMandatoryInstallmentTotalFromDateRange(parseDateFromBR(installmentStartDate), date);
		if (totalFromRange !== null) {
			setInstallmentTotal(String(totalFromRange));
		}
	}, [installmentStartDate]);

	const handleReminderDaysBeforeChange = React.useCallback((value: string) => {
		setReminderDaysBefore(normalizeMandatoryReminderDaysBefore(value));
		if (value === '0') setReminderOnDueDate(true);
	}, []);

	const isDueDayValid = React.useMemo(() => {
		if (!dueDay) {
			return false;
		}
		const parsed = Number(dueDay);
		const maxDueDay = usesBusinessDays ? MAX_MONTHLY_BUSINESS_DAY : 31;
		return !Number.isNaN(parsed) && parsed >= 1 && parsed <= maxDueDay;
	}, [dueDay, usesBusinessDays]);
	const normalizedInstallmentTotal = React.useMemo(() => {
		if (!installmentsEnabled || installmentTotal.trim().length === 0) {
			return null;
		}

		return normalizeMandatoryInstallmentTotal(Number(installmentTotal));
	}, [installmentTotal, installmentsEnabled]);

	const parsedInstallmentStartDate = React.useMemo(
		() => parseDateFromBR(installmentStartDate),
		[installmentStartDate],
	);
	const parsedInstallmentEndDate = React.useMemo(
		() => parseDateFromBR(installmentEndDate),
		[installmentEndDate],
	);
	const isInstallmentTotalValid = !installmentsEnabled || normalizedInstallmentTotal !== null;
	const isInstallmentTotalValueValid =
		!installmentsEnabled ||
		(installmentTotalValueInCents !== null &&
			normalizedInstallmentTotal !== null &&
			installmentTotalValueInCents >= normalizedInstallmentTotal);
	const isInstallmentStartDateValid = !installmentsEnabled || parsedInstallmentStartDate !== null;
	const isInstallmentEndDateUnlocked = installmentsEnabled && normalizedInstallmentTotal !== null;
	const isInstallmentEndDateValid = !isInstallmentEndDateUnlocked || parsedInstallmentEndDate !== null;
	const resolvedSettledInstallmentsCount = 0;
	const isInstallmentTotalBelowSettled =
		installmentsEnabled &&
		normalizedInstallmentTotal !== null &&
		normalizedInstallmentTotal < resolvedSettledInstallmentsCount;

	const handleReminderToggle = () => showFeatureUnavailable();
	const isReminderTimeValid = React.useMemo(() => isMandatoryReminderTimeValid(reminderTime), [reminderTime]);

	const getInputRef = React.useCallback(
		(key: FocusableInputKey) => {
			switch (key) {
				case 'expense-name':
					return expenseNameInputRef;
				case 'expense-value':
					return expenseValueInputRef;
				case 'due-day':
					return dueDayInputRef;
				case 'installments':
					return installmentsInputRef;
				case 'description':
					return descriptionInputRef;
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

	const hasExpenseName = expenseName.trim().length > 0;
	const hasExpenseValue = valueInCents !== null && Number.isSafeInteger(valueInCents) && valueInCents > 0;
	const isFormBusy = isSubmitting || isPrefilling || !entry.ready || false;
	const isCoreTemplateReady = hasExpenseName && hasExpenseValue && isDueDayValid;
	const isInstallmentConfigReady =
		!installmentsEnabled ||
		(isInstallmentTotalValid &&
			isInstallmentTotalValueValid &&
			isInstallmentStartDateValid &&
			isInstallmentEndDateValid &&
			!isInstallmentTotalBelowSettled);
	const isTemplateReady = isCoreTemplateReady && Boolean(selectedTagId) && isInstallmentConfigReady;
	const isValueFieldDisabled = !hasExpenseName || isFormBusy || installmentsEnabled;
	const isDueDayFieldDisabled = !hasExpenseName || !hasExpenseValue || isFormBusy;
	const isContractLocked = false;
	const isInstallmentFieldDisabled = !hasExpenseName || !isDueDayValid || isFormBusy || isContractLocked;
	const isTagSelectDisabled = isLoadingTags || !isCoreTemplateReady || isFormBusy;
	const isAddTagButtonDisabled = isFormBusy;
	const isDescriptionDisabled = !isCoreTemplateReady || isFormBusy;
	const isReminderTimeFieldDisabled = !reminderEnabled || isFormBusy;
	const tagHelperMessage = isLoadingTags
		? 'Carregando categorias obrigatórias...'
		: tagOptions.length === 0
			? 'Cadastre uma tag de despesa marcada como obrigatória para continuar.'
			: !isCoreTemplateReady
				? 'Preencha nome, valor e dia do vencimento para liberar a categoria.'
				: 'Selecione a categoria obrigatória que identifica este template.';

	const dueDayFieldLabel = usesBusinessDays ? 'Número do dia útil do vencimento' : 'Dia do vencimento';
	const dueDayPlaceholder = usesBusinessDays
		? `Informe um número entre 1 e ${MAX_MONTHLY_BUSINESS_DAY}`
		: 'Informe um dia entre 1 e 31';
	const dueDayErrorMessage = usesBusinessDays
		? `Informe um dia útil válido entre 1 e ${MAX_MONTHLY_BUSINESS_DAY}.`
		: 'Informe um dia válido entre 1 e 31.';

	const resetForm = React.useCallback((options?: { keepTag?: boolean;  }) => {
setSelectedExpenseId(null);
setExpenseName('');
setValueDisplay('');
setValueInCents(null);
setDueDay('');
setUsesBusinessDays(false);
setCreditPaymentEnabled(false);
setInstallmentsEnabled(false);
setInstallmentTotal('');
setInstallmentTotalValueDisplay('');
setInstallmentTotalValueInCents(null);
setInstallmentStartDate(formatDateToBR(new Date()));
setInstallmentEndDate('');
setSettledInstallmentsCount(0);
setDescription('');
setReminderEnabled(false);
setReminderTime(DEFAULT_MANDATORY_REMINDER_TIME);
setReminderDaysBefore(1);
setReminderOnDueDate(false);
setOpenDueSection(null);
setOpenOptionalSection(null);
setSelectedTagId(current => {
			if (options?.keepTag && current) {
				return current;
			}
			return null;
		});
setLastPaymentCycle(null);
}, []);

	React.useEffect(() => { submitLockRef.current = null; setIsSubmitting(false); resetForm({ }); setSubmitError(null); }, [personId, editingExpenseId, resetForm]);

	// Segue [[Despesas Fixas]] e [[Gerenciamento de Tags]]: a categoria obrigatória pode ser criada inline e voltar já elegível neste filtro.

	const handleSelectTag = React.useCallback((tag: TagActionsheetOption) => {
		setSelectedTagId(tag.id);
		setSelectedTagName(tag.name);
		setPinnedCategory(tag);
	}, []);
	const openInlineCategory = useInlineCategory('mandatory-expense', APP_ROUTE_PATHS.addMandatoryExpenses, category => {
		handleSelectTag({ ...category, id: category.source + ':' + category.id });
	});
	const handleOpenAddTagScreen = React.useCallback(() => {
		if (isAddTagButtonDisabled) {
			return;
		}

		openInlineCategory();
	}, [openInlineCategory, isAddTagButtonDisabled]);

	const loadTags = entry.tags.reload;

	const handleBackToHome = React.useCallback(() => {
		navigateToHomeDashboard();
		return true;
	}, []);

	React.useEffect(() => {
		if (!entry.ready) return;
		if (!editingExpenseId) { resetForm({ keepTag: true, }); return; }
				const data = entry.record;
				if (!data) return;

				const name = typeof data.name === 'string' ? data.name : '';
				const value = typeof data.valueInCents === 'number' ? data.valueInCents : 0;
				const dueDayValue = typeof data.dueDay === 'number' ? data.dueDay : 1;
				const usesBusinessDaysValue = data.usesBusinessDays === true;
				const tagId = typeof data.tagId === 'string' ? data.tagId : null;
				const descriptionValue = typeof data.description === 'string' ? data.description : '';
				const installmentTotalValue = normalizeMandatoryInstallmentTotal(data.installmentTotal);
				const installmentStartDateValue =
					installmentTotalValue !== null
						? normalizeMandatoryInstallmentDate(data.installmentStartDate) ?? new Date()
						: null;
				const installmentEndDateValue =
					installmentTotalValue !== null
						? normalizeMandatoryInstallmentDate(data.installmentEndDate) ??
						getMandatoryInstallmentEndDateFromTotal(installmentStartDateValue, installmentTotalValue)
						: null;
				const hasCurrentReminderConfig =
					data.reminderConfigVersion === MANDATORY_REMINDER_CONFIG_VERSION;
				const reminderFlag = isMandatoryReminderConfigured(data);
				const reminderDaysBeforeValue = hasCurrentReminderConfig
					? normalizeMandatoryReminderDaysBefore(data.reminderDaysBefore)
					: 1;
				const reminderOnDueDateValue = hasCurrentReminderConfig && data.reminderOnDueDate === true;
				const reminderHour =
					typeof data.reminderHour === 'number' ? data.reminderHour : DEFAULT_MANDATORY_REMINDER_HOUR;
				const reminderMinute =
					typeof data.reminderMinute === 'number' ? data.reminderMinute : DEFAULT_MANDATORY_REMINDER_MINUTE;
				const lastPaymentCycle =
					typeof data.lastPaymentCycle === 'string' && data.lastPaymentCycle.length > 0
						? data.lastPaymentCycle
						: null;
				const installmentTotalValueInCents =
					installmentTotalValue !== null
						? typeof data.installmentTotalValueInCents === 'number' &&
							Number.isSafeInteger(data.installmentTotalValueInCents) &&
							data.installmentTotalValueInCents > 0
							? data.installmentTotalValueInCents
							: value * installmentTotalValue
						: null;
				const installmentsCompletedValue = (typeof data.installmentsCompleted === 'number' ? data.installmentsCompleted : 0);

				setSelectedExpenseId(editingExpenseId);
				setExpenseName(name);
				setValueInCents(value);
				setValueDisplay(value ? formatCurrencyBRL(value) : '');
				setDueDay(String(dueDayValue).padStart(2, '0'));
				setUsesBusinessDays(usesBusinessDaysValue);
				setCreditPaymentEnabled(data.paymentMethod === 'credit');
				setInstallmentsEnabled(installmentTotalValue !== null);
				setInstallmentTotal(installmentTotalValue !== null ? String(installmentTotalValue) : '');
				setInstallmentTotalValueInCents(installmentTotalValueInCents);
				setInstallmentTotalValueDisplay(installmentTotalValueInCents ? formatCurrencyBRL(installmentTotalValueInCents) : '');
				setInstallmentStartDate(installmentStartDateValue ? formatDateToBR(installmentStartDateValue) : formatDateToBR(new Date()));
				setInstallmentEndDate(installmentEndDateValue ? formatDateToBR(installmentEndDateValue) : '');
				setSettledInstallmentsCount(installmentsCompletedValue);
				setSelectedTagId(tagId);
		setPinnedCategory(entry.categoryOption);
				setDescription(descriptionValue);
				setReminderEnabled(reminderFlag);
				setReminderTime(formatMandatoryReminderTime(reminderHour, reminderMinute));
				setReminderDaysBefore(reminderDaysBeforeValue);
				setReminderOnDueDate(reminderOnDueDateValue);
				setOpenOptionalSection(installmentTotalValue !== null || reminderFlag ? 'optional' : null);
				setLastPaymentCycle(lastPaymentCycle);
	}, [entry.ready, entry.record, editingExpenseId, resetForm]);

	const handleSubmit = async () => {
		if (submitLockRef.current || !entry.ready || !isTemplateReady || valueInCents === null || !selectedTagId) return;
		const category = movementCategorySelection(selectedTagId);
		if (!category) return;
		const lock = {}, submittedScope = formScopeRef.current;
		submitLockRef.current = lock; setIsSubmitting(true); setSubmitError(null);
		try {
			await entry.save({ name: expenseName, valueInCents, dueDay: Number(dueDay), usesBusinessDays,
				paymentMethod: creditPaymentEnabled && supportsCreditPayments ? 'credit' : undefined,
				categoryId: category.categoryId, categorySource: category.categorySource, description,
				installmentTotal: installmentsEnabled ? normalizedInstallmentTotal : null,
				installmentTotalValueInCents: installmentsEnabled ? installmentTotalValueInCents : null,
				installmentStartDate: installmentsEnabled && parsedInstallmentStartDate ? civilDay(parsedInstallmentStartDate) : null });
			if (mounted.current && formScopeRef.current === submittedScope) {
				showNotifierAlert({ type: 'success', description: 'Gasto obrigatório salvo.', isDarkMode });
				applyPostSubmit({ resetForm, isEditing: !!editingExpenseId });
			}
		} catch (error) {
			if (mounted.current && formScopeRef.current === submittedScope) setSubmitError(errorMessage(error));
		} finally {
			if (submitLockRef.current === lock) {
				submitLockRef.current = null;
				if (mounted.current) setIsSubmitting(false);
			}
		}
	};

	const isSaveDisabled =
		!isTemplateReady || isSubmitting || !entry.ready || (!selectedTagId || !(tagOptions.some(tag => tag.id === selectedTagId) || pinnedCategory?.id === selectedTagId || entry.record?.tagId === selectedTagId)) || (reminderEnabled && !isReminderTimeValid) || (creditPaymentEnabled && !supportsCreditPayments);
	// Mantém o formulário visível durante o prefill, conforme o fluxo progressivo descrito em [[Despesas Fixas]].
	const isEditingMode = Boolean(editingExpenseId);
	const screenTitle = isEditingMode ? 'Atualize seu gasto obrigatório' : 'Registro de gasto obrigatório';
	const inputClassName = `${fieldContainerClassName} ${webExpenseClassNames.fieldInput}`;
	const cardClassName = `${fieldContainerCardClassName} ${webExpenseClassNames.fieldCard}`;
	return (
		<ScreenDismissKeyboard>
			<SafeAreaView
				className={webDashboardClassNames.screen}
				style={{ backgroundColor: surfaceBackground }}
				edges={['left', 'right', 'bottom']}
			>
				<StatusBar barStyle="light-content" />
				<KeyboardAvoidingView className={webDashboardClassNames.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
					<ScrollView
						ref={scrollViewRef}
						className={webDashboardClassNames.fill}
						contentContainerStyle={{
							flexGrow: 1,
							paddingBottom: Math.max(110, contentBottomPadding),
						}}
						showsVerticalScrollIndicator={false}
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
						onScroll={handleScroll}
						scrollEventThrottle={scrollEventThrottle}
					>
						<View
							className={webDashboardClassNames.fill}
							style={{
								backgroundColor: surfaceBackground,
								position: 'relative',
							}}
						>
							<View
								className={webDashboardClassNames.hero}
								style={{
									height: heroHeight,
									backgroundColor: surfaceBackground,
								}}
							>
								<RNImage
									source={LoginWallpaper}
									accessibilityLabel="Background da tela de gasto obrigatório"
									className={webDashboardClassNames.heroImage}
									style={{
										position: 'absolute',
										top: 0,
										left: 0,
										right: 0,
										bottom: 0,
										width: '100%',
										height: '100%',
										zIndex: 0,
									}}
									resizeMode="cover"
								/>
								<WebScreenHero
									title={screenTitle}
									Illustration={AddMandatoryExpensesListIllustration}
									isDarkMode={isDarkMode}
									topPadding={insets.top + 24}
								/>
							</View>
							<View
								className={`${webDashboardClassNames.sheet} ${compact ? webDashboardClassNames.sheetCompact : ''}`}
								style={{
									marginTop: heroHeight - 64,
									backgroundColor: surfaceBackground,
									position: 'relative',
									zIndex: 3,
								}}
							>
								<View className={webDashboardClassNames.sheetInner}>
									<View
										className={`${webExpenseClassNames.formSurface} ${cardBackground} rounded-[28px]`}
										style={{
											display: 'flex',
											flex: 1,
											flexDirection: 'column',
										}}
									>
										<View className={webExpenseClassNames.formScroll}>
											<View className="w-full">
												<VStack className="gap-5">
													<View className={webExpenseClassNames.fieldGrid}>
														<MovementFormStatus loading={entry.loading} error={entry.error} onRetry={entry.retry} />
<MovementFormStatus loading={isLoadingTags} error={tagsError} onRetry={loadTags} />
{submitError ? <Text className="text-error-600 dark:text-error-400" accessibilityRole="alert">{submitError}</Text> : null}
{null}
{isContractLocked && installmentsEnabled ? <Text className={helperText}>Para mudar o valor total ou o prazo do parcelamento, use Renegociar na lista.</Text> : null}
<VStack className={webExpenseClassNames.fieldHalf}>
															<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Nome da despesa</Text>
															<Input className={inputClassName} isDisabled={isFormBusy}>
																<InputField
																	accessibilityLabel="Nome da despesa"
																	ref={expenseNameInputRef}
																	placeholder="Ex.: Aluguel, luz ou internet…"
																	autoComplete="off"
																	value={expenseName}
																	onChangeText={setExpenseName}
																	autoCapitalize="sentences"
																	returnKeyType="next"
																	className={inputField}
																	onFocus={() => handleInputFocus('expense-name')}
																	onSubmitEditing={() => expenseValueInputRef.current?.focus?.()}
																/>
															</Input>
														</VStack>

														<VStack className={webExpenseClassNames.fieldHalf}>
															<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Valor mensal</Text>
															<Input className={inputClassName} isDisabled={isValueFieldDisabled}>
																<InputField
																	accessibilityLabel="Valor mensal"
																	ref={expenseValueInputRef}
																	placeholder="Ex.: R$ 700,00…"
																	value={valueDisplay}
																	onChangeText={handleValueChange}
																	keyboardType="numeric"
																	inputMode="numeric"
																	returnKeyType="next"
																	className={inputField}
																	onFocus={() => handleInputFocus('expense-value')}
																	onSubmitEditing={() => setOpenDueSection('due')}
																/>
															</Input>
														</VStack>
													</View>

													<VStack className={webExpenseClassNames.fieldFull}>
														<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>{dueDayFieldLabel}</Text>
														<Input className={inputClassName} isDisabled={isDueDayFieldDisabled}>
															<InputField
																accessibilityLabel={dueDayFieldLabel}
																ref={dueDayInputRef}
																placeholder={`${dueDayPlaceholder}…`}
																value={dueDay}
																onChangeText={handleDueDayChange}
																keyboardType="numeric"
																inputMode="numeric"
																returnKeyType="done"
																className={inputField}
																onFocus={() => handleInputFocus('due-day')}
															/>
														</Input>
														{dueDay.length > 0 && !isDueDayValid ? (
															<Text accessibilityRole="alert" className="mt-2 text-sm text-red-500 dark:text-red-400">
																{dueDayErrorMessage}
															</Text>
														) : null}
													</VStack>

								<View className={`${cardClassName} flex-row items-center justify-between gap-4 rounded-2xl px-4 py-3`}>
									<VStack className="min-w-0 flex-1 gap-1">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText} mb-0 ml-0`}>Registrar esta despesa no crédito</Text>
										<Text className={`${helperText} text-xs leading-5`}>Ao registrar o pagamento mensal, a despesa entrará na fatura da conta selecionada. O saldo só diminui quando você quitar a compra no Bank Movement.</Text>
										{!supportsCreditPayments && !creditPaymentEnabled ? <Text className={`${helperText} text-xs`}>Crédito indisponível neste ambiente.</Text> : null}
									</VStack>
									<Switch
										value={creditPaymentEnabled}
										onValueChange={setCreditPaymentEnabled}
										disabled={isFormBusy || (!supportsCreditPayments && !creditPaymentEnabled)}
										trackColor={switchTrackColor}
										thumbColor={switchThumbColor}
										activeThumbColor={switchActiveThumbColor}
										ios_backgroundColor={switchIosBackgroundColor}
										accessibilityLabel="Registrar despesa obrigatória no crédito"
									/>
								</View>

								<Accordion
														size="md"
														variant="unfilled"
														type="single"
														isCollapsible
														value={openDueSection ? [openDueSection] : []}
														onValueChange={value => setOpenDueSection(value[0] ?? null)}
														className="w-full"
													>
														<AccordionItem value="due" className={cn(cardClassName, 'overflow-hidden p-0')}>
															<AccordionHeader>
																<AccordionTrigger className="px-4 py-3">
																	{({ isExpanded }: { isExpanded: boolean }) => (
																		<View className="relative w-full">
																			<AccordionTitleText className={`${helperText} self-center text-xs`}>
																				Mais opções do vencimento
																			</AccordionTitleText>
																			<AccordionIcon
																				as={isExpanded ? ChevronUpIcon : ChevronDownIcon}
																				className={`${helperText} absolute right-0 top-0`}
																			/>
																		</View>
																	)}
																</AccordionTrigger>
															</AccordionHeader>
															<AccordionContent className="px-4 pb-3 pt-2">
																<HStack className="items-center justify-between gap-4">
																	<VStack className="min-w-0 flex-1 gap-1">
																		<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText} mb-0 ml-0`}>
																			Contar por dia útil
																		</Text>
																	</VStack>
																	<Switch
																		value={usesBusinessDays}
																		onValueChange={setUsesBusinessDays}
																		disabled={isFormBusy}
																		trackColor={switchTrackColor}
																		thumbColor={switchThumbColor}
																		activeThumbColor={switchActiveThumbColor}
																		ios_backgroundColor={switchIosBackgroundColor}
																		accessibilityLabel="Contar vencimento por dia útil"
																	/>
																</HStack>
															</AccordionContent>
														</AccordionItem>
													</Accordion>

													<VStack className={webExpenseClassNames.fieldFull}>
														<View className={`${webExpenseClassNames.sectionLabel} mb-2`}>
															<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>Observações</Text>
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
																		accessibilityLabel="Informações sobre as observações"
																	>
																		<Info size={14} color={isDarkMode ? '#94A3B8' : '#64748B'} />
																	</Pressable>
																)}
															>
																<PopoverBackdrop className="bg-transparent" />
																<PopoverContent className="max-w-[280px]" style={infoCardStyle}>
																	<PopoverBody className="px-3 py-3">
																		<Text className={`${bodyText} text-xs leading-5`}>
																			Campo opcional. Use para explicar o contexto desse compromisso mensal.
																		</Text>
																	</PopoverBody>
																</PopoverContent>
															</Popover>
														</View>
														<Textarea
															className={`${textareaContainerClassName} ${webExpenseClassNames.fieldTextarea}`}
															isDisabled={isDescriptionDisabled}
														>
															<TextareaInput
																accessibilityLabel="Observações do gasto obrigatório"
																ref={descriptionInputRef}
																placeholder="Adicione um contexto rápido para este gasto…"
																multiline
																value={description}
																onChangeText={setDescription}
																className={inputField + ' pt-2'}
																onFocus={() => handleInputFocus('description')}
																editable={!isDescriptionDisabled}
															/>
														</Textarea>
													</VStack>

													<VStack className={webExpenseClassNames.fieldFull}>
														<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Categoria obrigatória</Text>
														<TagActionsheetSelector
															options={tagOptions}
															selectedId={selectedTagId}
										selectedOption={tagOptions.find(tag => tag.id === selectedTagId) ?? (pinnedCategory?.id === selectedTagId ? pinnedCategory : null)}
															selectedLabel={selectedTagLabel}
															onSelect={handleSelectTag}
															isDisabled={isTagSelectDisabled}
															isDarkMode={isDarkMode}
															bodyTextClassName={bodyText}
															helperTextClassName={helperText}
															triggerClassName={fieldContainerCardClassName}
															placeholder="Selecione a categoria da despesa…"
															sheetTitle="Escolha a categoria obrigatória"
															emptyMessage="Nenhuma categoria obrigatória de despesa disponível."
															triggerHint={tagHelperMessage}
															disabledHint={tagHelperMessage}
															accessibilityLabel="Escolher categoria obrigatória de despesa"
															onCreatePress={handleOpenAddTagScreen}
															createActionLabel="Adicionar categoria obrigatória de despesa"
															isCreateDisabled={isAddTagButtonDisabled}
														/>
													</VStack>

													<Accordion
														size="md"
														variant="unfilled"
														type="single"
														isCollapsible
														value={openOptionalSection ? [openOptionalSection] : []}
														onValueChange={value => setOpenOptionalSection(value[0] ?? null)}
														className="w-full"
													>
														<AccordionItem value="optional" className={cn(cardClassName, 'overflow-hidden p-0')}>
															<AccordionHeader>
																<AccordionTrigger className="px-4 py-3">
																	{({ isExpanded }: { isExpanded: boolean }) => (
																		<View className="relative w-full">
																			<AccordionTitleText className={`${helperText} self-center text-xs`}>
																				Mais opções
																			</AccordionTitleText>
																			<AccordionIcon
																				as={isExpanded ? ChevronUpIcon : ChevronDownIcon}
																				className={`${helperText} absolute right-0 top-0`}
																			/>
																		</View>
																	)}
																</AccordionTrigger>
															</AccordionHeader>
															<AccordionContent className="px-4 pb-4 pt-2">
																<VStack className="gap-5">
																	<VStack className="gap-3">
																		<HStack className="items-center justify-between gap-4">
																			<VStack className="min-w-0 flex-1 gap-1">
																				<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText} mb-0 ml-0`}>
																					Parcelamento
																				</Text>
																			</VStack>
																			<Switch
																				value={installmentsEnabled}
																				onValueChange={handleInstallmentsToggle}
																				disabled={!isCoreTemplateReady || isFormBusy || isContractLocked}
																				trackColor={switchTrackColor}
																				thumbColor={switchThumbColor}
																				activeThumbColor={switchActiveThumbColor}
																				ios_backgroundColor={switchIosBackgroundColor}
																				accessibilityLabel="Ativar parcelamento"
																			/>
																		</HStack>
																		{installmentsEnabled ? (
																			<VStack className="w-full gap-2">
																				<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>Quantidade de parcelas</Text>
																				<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
																					<NumberInput
																						value={installmentTotal === '' ? '' : Number(installmentTotal)}
																						onChange={value => handleInstallmentTotalChange(String(value))}
																						min={1}
																						max={MAX_MANDATORY_INSTALLMENTS}
																						allowDecimal={false}
																						allowNegative={false}
																						clampBehavior="strict"
																						disabled={isInstallmentFieldDisabled}
																						aria-label="Quantidade de parcelas"
																						classNames={getMantineNumberInputClassNames(inputClassName, inputField)}
																						onFocus={() => handleInputFocus('installments')}
																					/>
																				</MantineProvider>
																				<VStack className="w-full gap-2">
																					<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>
																						Valor total do parcelamento
																					</Text>
																					<Input className={inputClassName} isDisabled={isInstallmentFieldDisabled}>
																						<InputField
																							accessibilityLabel="Valor total do parcelamento"
																							placeholder="Ex.: R$ 500,00…"
																							value={installmentTotalValueDisplay}
																							onChangeText={handleInstallmentTotalValueChange}
																							keyboardType="numeric"
																							inputMode="numeric"
																							className={inputField}
																						/>
																					</Input>
																				</VStack>
																				<HStack className="w-full gap-3 web:flex-row">
																					<VStack className="min-w-0 flex-1 gap-2">
																						<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>Início</Text>
																						<DatePickerField
																							value={installmentStartDate}
																							onChange={handleInstallmentStartDateChange}
																							triggerClassName={inputClassName}
																							inputClassName={inputField}
																							placeholder="Data inicial…"
																							isDisabled={isInstallmentFieldDisabled}
																							accessibilityLabel="Selecionar início das parcelas"
																						/>
																					</VStack>
																					<VStack className="min-w-0 flex-1 gap-2">
																						<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>Fim</Text>
																						<DatePickerField
																							value={installmentEndDate}
																							onChange={handleInstallmentEndDateChange}
																							triggerClassName={inputClassName}
																							inputClassName={inputField}
																							placeholder={isInstallmentEndDateUnlocked ? 'Data final…' : 'Informe a quantidade primeiro…'}
																							isDisabled={!isInstallmentEndDateUnlocked || isInstallmentFieldDisabled}
																							accessibilityLabel="Selecionar final das parcelas"
																						/>
																					</VStack>
																				</HStack>
																			</VStack>
																		) : null}
																	</VStack>

																	<VStack className="gap-3">
																		<HStack className="items-center justify-between gap-4">
																			<VStack className="min-w-0 flex-1 gap-1">
																				<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText} mb-0 ml-0`}>
																					Lembrete do vencimento
																				</Text>
																			</VStack>
																			<Switch
																				value={reminderEnabled}
																				onValueChange={handleReminderToggle}
																				disabled
																				trackColor={switchTrackColor}
																				thumbColor={switchThumbColor}
																				activeThumbColor={switchActiveThumbColor}
																				ios_backgroundColor={switchIosBackgroundColor}
																				accessibilityLabel="Ativar lembrete do vencimento"
																			/>
																		</HStack>
																		{reminderEnabled ? (
																			<VStack className="gap-4">
																				<VStack className="gap-2">
																					<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>Começar a lembrar</Text>
																					<WebSelectField
																						options={MANDATORY_REMINDER_DAY_OPTIONS}
																						value={String(reminderDaysBefore)}
																						onChange={handleReminderDaysBeforeChange}
																						isDisabled={isFormBusy}
																						placeholder="Escolha quando começar…"
																						accessibilityLabel="Antecedência do lembrete"
																					/>
																				</VStack>

																				<HStack className="items-center justify-between gap-4">
																					<VStack className="min-w-0 flex-1 gap-1">
																						<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText} mb-0 ml-0`}>
																							Avisar também no vencimento
																						</Text>
																					</VStack>
																					<Switch
																						value={reminderOnDueDate}
																						onValueChange={setReminderOnDueDate}
																						disabled={isFormBusy || reminderDaysBefore === 0}
																						trackColor={switchTrackColor}
																						thumbColor={switchThumbColor}
																						activeThumbColor={switchActiveThumbColor}
																						ios_backgroundColor={switchIosBackgroundColor}
																						accessibilityLabel="Avisar também no vencimento"
																					/>
																				</HStack>

																				<VStack className="w-full gap-2">
																					<HStack className="items-center gap-1">
																						<Text className={`${webExpenseClassNames.fieldInlineLabel} ${bodyText}`}>Horário preferido</Text>
																						<Popover
																							placement="bottom"
																							size="md"
																							offset={0}
																							shouldFlip
																							focusScope={false}
																							trapFocus={false}
																							trigger={(triggerProps) => (
																								<Pressable
																									{...triggerProps}
																									hitSlop={8}
																									accessibilityRole="button"
																									accessibilityLabel="Informações sobre o horário preferido do lembrete"
																								>
																									<Info size={14} color={isDarkMode ? '#94A3B8' : '#64748B'} style={{ marginLeft: 4 }} />
																								</Pressable>
																							)}
																						>
																							<PopoverBackdrop className="bg-transparent" />
																							<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
																								<PopoverBody className="px-3 py-3">
																									<Text className={bodyText + ' text-xs leading-5'}>
																										Use o padrão 24h. O navegador guarda a preferência; a entrega acontece no aplicativo
																										instalado.
																									</Text>
																								</PopoverBody>
																							</PopoverContent>
																						</Popover>
																					</HStack>
																					<TimePickerField
																						value={reminderTime}
																						onChange={setReminderTime}
																						isDisabled={isReminderTimeFieldDisabled}
																						triggerClassName={inputClassName}
																						inputClassName={inputField}
																						accessibilityLabel="Selecionar horário preferido do lembrete de vencimento"
																					/>
																					{!isReminderTimeValid ? (
																						<Text accessibilityRole="alert" className="ml-1 text-sm text-red-500 dark:text-red-400">
																							Informe um horário válido entre 00:00 e 23:59.
																						</Text>
																					) : null}
																				</VStack>
																			</VStack>
																		) : null}
																	</VStack>
																</VStack>
															</AccordionContent>
														</AccordionItem>
													</Accordion>

													<Button
														className={submitButtonClassName + ' web:h-12 web:rounded-2xl'}
														onPress={handleSubmit}
														isDisabled={isSaveDisabled}
													>
														{isSubmitting ? (
															<>
																<ButtonSpinner />
																<ButtonText>{isEditingMode ? 'Atualizando…' : 'Registrando…'}</ButtonText>
															</>
														) : (
															<ButtonText>{isEditingMode ? 'Atualizar gasto' : 'Registrar gasto'}</ButtonText>
														)}
													</Button>
												</VStack>
											</View>
										</View>
									</View>
								</View>
							</View>
						</View>
					</ScrollView>
					<Navigator defaultValue={1} onHardwareBack={handleBackToHome} />
				</KeyboardAvoidingView>
			</SafeAreaView>
		</ScreenDismissKeyboard>
	);
}
