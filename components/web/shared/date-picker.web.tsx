import React from 'react';
import { Pressable, View } from 'react-native';

import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { Text } from '@/components/ui/text';
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button';
import { Input, InputField } from '@/components/ui/input';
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
import { ArrowLeftIcon, ArrowRightIcon } from '@/components/ui/icon';
import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import { cn } from '@/lib/utils';

type DatePickerFieldProps = {
	label?: string;
	accessibilityLabel?: string;
	value?: string | null;
	onChange: (formattedValue: string, date: Date) => void;
	placeholder?: string;
	isDisabled?: boolean;
	containerClassName?: string;
	labelClassName?: string;
	triggerClassName?: string;
	inputClassName?: string;
};

// Domingo, Segunda, Terça, Quarta, Quinta, Sexta, Sábado (sem acentos para manter ASCII)
const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sab'];
const CELL_PERCENT = '14.2857%';
const WEEKDAY_CELL_HEIGHT = 40;
const DAY_CELL_HEIGHT = 52;

const getTriggerClassName = (baseClassName: string, isOpen: boolean, isDarkMode: boolean, isHovered = false) =>
	cn(
		baseClassName,
		isOpen
			? isDarkMode
				? 'border-yellow-300 web:border-lumus-accent-dark web:ring-2 web:ring-lumus-accent-dark'
				: 'border-[#FFE000] web:border-lumus-accent web:ring-2 web:ring-lumus-accent'
			: '',
		isHovered ? LUMUS_CLASS_NAMES.inputHoverState : '',
	);

const formatDateToBR = (date: Date) => {
	const day = String(date.getDate()).padStart(2, '0');
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const year = date.getFullYear();
	return `${day}/${month}/${year}`;
};

const formatDateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const parseBRDate = (value?: string | null) => {
	if (!value) {
		return null;
	}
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

const buildCalendarDays = (reference: Date) => {
	const firstDay = new Date(reference.getFullYear(), reference.getMonth(), 1);
	const totalDays = new Date(reference.getFullYear(), reference.getMonth() + 1, 0).getDate();
	const startOffset = firstDay.getDay(); // 0 = Sunday
	const prevMonthTotalDays = new Date(reference.getFullYear(), reference.getMonth(), 0).getDate();

	const days: Array<{ day: number; date: Date }> = [];
	for (let i = 0; i < totalDays; i += 1) {
		const dayNumber = i + 1;
		days.push({ day: dayNumber, date: new Date(reference.getFullYear(), reference.getMonth(), dayNumber) });
	}

	const prevPlaceholders = Array.from({ length: startOffset }).map((_, index) => ({
		day: prevMonthTotalDays - startOffset + index + 1,
	}));

	const totalCells = startOffset + totalDays;
	const trailing = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
	const nextPlaceholders = Array.from({ length: trailing }).map((_, index) => ({
		day: index + 1,
	}));

	return { days, prevPlaceholders, nextPlaceholders };
};

type DateCalendarGridProps = {
	visibleMonth: Date;
	selectedStart: string | null;
	selectedEnd: string | null;
	helperText: string;
	bodyText: string;
	neutralDayClassName: string;
	onSelect: (date: Date) => void;
	minDate?: string;
	maxDate?: string;
};

function DateCalendarGrid({
	visibleMonth,
	selectedStart,
	selectedEnd,
	helperText,
	bodyText,
	neutralDayClassName,
	onSelect,
	minDate,
	maxDate,
}: DateCalendarGridProps) {
	const { days, prevPlaceholders, nextPlaceholders } = React.useMemo(
		() => buildCalendarDays(visibleMonth),
		[visibleMonth],
	);

	return (
		<VStack className="gap-2 px-6 pb-2 pt-4">
			<View className="flex-row w-full">
				{WEEKDAY_LABELS.map((labelItem, index) => (
					<View
						key={`${labelItem}-${index}`}
						className="items-center justify-center"
						style={{ width: CELL_PERCENT, height: WEEKDAY_CELL_HEIGHT }}
					>
						<Text className={`text-center text-xs font-semibold uppercase ${helperText}`}>
							{labelItem}
						</Text>
					</View>
				))}
			</View>
			<View className="flex-row flex-wrap w-full">
				{prevPlaceholders.map(item => (
					<View
						key={`prev-${item.day}`}
						style={{
							width: CELL_PERCENT,
							height: DAY_CELL_HEIGHT,
							alignItems: 'center',
							justifyContent: 'center',
						}}
					>
						<Text className={`text-center ${helperText}`}>{item.day}</Text>
					</View>
				))}
				{days.map(({ day, date }) => {
					const dateKey = formatDateKey(date);
					const isStart = dateKey === selectedStart;
					const isEnd = !!selectedEnd && dateKey === selectedEnd;
					const isSelected = isStart || isEnd;
					const isInRange =
						!!selectedStart &&
						!!selectedEnd &&
						dateKey > selectedStart &&
						dateKey < selectedEnd;
					const isDisabled = (minDate && dateKey < minDate) || (maxDate && dateKey > maxDate);

					return (
						<View
							key={dateKey}
							style={{
								width: CELL_PERCENT,
								height: DAY_CELL_HEIGHT,
								alignItems: 'center',
								justifyContent: 'center',
							}}
						>
							<Pressable
								className={`h-10 w-10 items-center justify-center rounded-full ${
									isSelected
									? 'bg-[#FFE000]'
									: isInRange
										? 'bg-lumus-accent/15'
										: neutralDayClassName
								} ${LUMUS_CLASS_NAMES.inputInteraction}`}
								onPress={() => onSelect(date)}
								accessibilityRole="button"
								accessibilityLabel={new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full' }).format(date)}
								accessibilityState={{ selected: isSelected, disabled: !!isDisabled }}
								disabled={!!isDisabled}
							>
								<Text
									className={`text-center font-medium ${
										isSelected ? 'font-semibold text-slate-900' : bodyText
									}`}
								>
									{day}
								</Text>
							</Pressable>
						</View>
					);
				})}
				{nextPlaceholders.map(item => (
					<View
						key={`next-${item.day}`}
						style={{
							width: CELL_PERCENT,
							height: DAY_CELL_HEIGHT,
							alignItems: 'center',
							justifyContent: 'center',
						}}
					>
						<Text className={`text-center ${helperText}`}>{item.day}</Text>
					</View>
				))}
			</View>
		</VStack>
	);
}

export function DatePickerField({
	label,
	accessibilityLabel,
	value,
	onChange,
	placeholder = 'DD/MM/AAAA',
	isDisabled,
	containerClassName,
	labelClassName,
	triggerClassName,
	inputClassName,
}: DatePickerFieldProps) {
	const {
		isDarkMode,
		headingText,
		labelText,
		bodyText,
		helperText,
		inputField: defaultInputClassName,
		fieldContainerClassName,
		modalContentClassName,
		submitButtonClassName,
		submitButtonCancelClassName,
	} = useScreenStyles();
	const [isOpen, setIsOpen] = React.useState(false);
	const [isHovered, setIsHovered] = React.useState(false);
	const [visibleMonth, setVisibleMonth] = React.useState<Date>(() => parseBRDate(value) ?? new Date());

	const selectedDate = React.useMemo(() => parseBRDate(value), [value]);
	const monthLabel = React.useMemo(
		() =>
			new Intl.DateTimeFormat('pt-BR', {
				month: 'long',
				year: 'numeric',
			}).format(visibleMonth),
		[visibleMonth],
	);

	const handleSelect = React.useCallback(
		(date: Date) => {
			const formatted = formatDateToBR(date);
			onChange(formatted, date);
			setIsOpen(false);
		},
		[onChange],
	);

	const goToPrevMonth = React.useCallback(() => {
		setVisibleMonth(current => {
			const next = new Date(current);
			next.setMonth(current.getMonth() - 1);
			return next;
		});
	}, []);

	const goToNextMonth = React.useCallback(() => {
		setVisibleMonth(current => {
			const next = new Date(current);
			next.setMonth(current.getMonth() + 1);
			return next;
		});
	}, []);

	const handleOpen = React.useCallback(() => {
		if (isDisabled) {
			return;
		}
		setVisibleMonth(parseBRDate(value) ?? new Date());
		setIsOpen(true);
	}, [isDisabled, value]);

	const handleClose = React.useCallback(() => {
		setIsOpen(false);
	}, []);

	const handleSelectToday = React.useCallback(() => {
		handleSelect(new Date());
	}, [handleSelect]);

	const resolvedTriggerClassName = getTriggerClassName(triggerClassName ?? fieldContainerClassName, isOpen, isDarkMode, isHovered && !isDisabled);
	const resolvedInputClassName = inputClassName ?? defaultInputClassName;
	const monthNavigationContainerClassName = isDarkMode
		? 'w-full border-y border-slate-800'
		: 'w-full border-y border-slate-200';
	const neutralDayClassName = isDarkMode ? 'bg-slate-900' : 'bg-slate-100';

	return (
		<VStack className={containerClassName ? `w-full ${containerClassName}` : 'w-full'}>
			{label ? (
				<Text
					className={
						labelClassName
							? `mb-2 font-semibold ${labelText} ${labelClassName}`
							: `mb-2 font-semibold ${labelText}`
					}
				>
					{label}
				</Text>
			) : null}
			<Pressable
				onPress={handleOpen}
				onHoverIn={() => setIsHovered(true)}
				onHoverOut={() => setIsHovered(false)}
				disabled={isDisabled}
				hitSlop={8}
				accessibilityRole="button"
				accessibilityLabel={accessibilityLabel ?? label ?? 'Selecionar data'}
			>
				<View pointerEvents="none">
					<Input isDisabled={isDisabled} className={resolvedTriggerClassName}>
						<InputField
							value={value ?? ''}
							placeholder={placeholder}
							editable={false}
							className={resolvedInputClassName}
						/>
					</Input>
				</View>
			</Pressable>

			<Modal isOpen={isOpen} onClose={handleClose}>
				<ModalBackdrop />
				<ModalContent className={`max-w-[360px] ${modalContentClassName}`}>
					<ModalHeader>
						<ModalTitle>Selecionar data</ModalTitle>
						<ModalCloseButton onPress={handleClose} />
					</ModalHeader>
					<View className={monthNavigationContainerClassName}>
						<HStack className="w-full items-center px-4 py-3">
							<Button variant="link" size="md" onPress={goToPrevMonth} className="h-10 w-10 rounded-2xl px-0">
								<ButtonIcon as={ArrowLeftIcon} className={headingText} />
							</Button>
							<View className="flex-1 items-center justify-center px-2">
								<Text className={`text-base font-semibold capitalize ${headingText}`}>{monthLabel}</Text>
							</View>
							<Button variant="link" size="md" onPress={goToNextMonth} className="h-10 w-10 rounded-2xl px-0">
								<ButtonIcon as={ArrowRightIcon} className={headingText} />
							</Button>
						</HStack>
					</View>
					<ModalBody className="px-0 pt-0">
						<DateCalendarGrid
							visibleMonth={visibleMonth}
							selectedStart={selectedDate ? formatDateKey(selectedDate) : null}
							selectedEnd={selectedDate ? formatDateKey(selectedDate) : null}
							helperText={helperText}
							bodyText={bodyText}
							neutralDayClassName={neutralDayClassName}
							onSelect={handleSelect}
						/>
					</ModalBody>
					<ModalFooter className="gap-3">
						<Button variant="outline" onPress={handleClose} className={submitButtonCancelClassName}>
							<ButtonText>Cancelar</ButtonText>
						</Button>
						<Button variant="solid" onPress={handleSelectToday} className={submitButtonClassName}>
							<ButtonText>Hoje</ButtonText>
						</Button>
					</ModalFooter>
				</ModalContent>
			</Modal>
		</VStack>
	);
}

type DateRangeValue = [string | null, string | null];

type DateRangePickerFieldProps = {
	label: string;
	value: DateRangeValue;
	onChange: (range: DateRangeValue) => void;
	minDate?: string;
	maxDate?: string;
	containerClassName?: string;
	labelClassName?: string;
};

const parseISODate = (value?: string | null) => {
	if (!value) return null;
	const [year, month, day] = value.split('-').map(Number);
	if (!year || !month || !day) return null;
	const date = new Date(year, month - 1, day);
	return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
		? date
		: null;
};

const formatISODateToBR = (value: string | null) => {
	const date = parseISODate(value);
	return date ? formatDateToBR(date) : '';
};

export function DateRangePickerField({
	label,
	value,
	onChange,
	minDate,
	maxDate,
	containerClassName,
	labelClassName,
}: DateRangePickerFieldProps) {
	const {
		isDarkMode,
		headingText,
		labelText,
		bodyText,
		helperText,
		inputField: defaultInputClassName,
		fieldContainerClassName,
		modalContentClassName,
		submitButtonClassName,
		submitButtonCancelClassName,
	} = useScreenStyles();
	const [isOpen, setIsOpen] = React.useState(false);
	const [isHovered, setIsHovered] = React.useState(false);
	const [draftRange, setDraftRange] = React.useState<DateRangeValue>(value);
	const [visibleMonth, setVisibleMonth] = React.useState<Date>(() =>
		parseISODate(value[0]) ?? parseISODate(minDate) ?? new Date(),
	);
	const monthLabel = React.useMemo(
		() => new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(visibleMonth),
		[visibleMonth],
	);
	const formattedRange = value
		.map(formatISODateToBR)
		.filter(Boolean)
		.join(' – ');
	const previousMonthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
	const nextMonthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
	const minimumMonth = parseISODate(minDate);
	const maximumMonth = parseISODate(maxDate);
	const canGoToPreviousMonth = !minimumMonth || previousMonthStart >= new Date(minimumMonth.getFullYear(), minimumMonth.getMonth(), 1);
	const canGoToNextMonth = !maximumMonth || nextMonthStart <= new Date(maximumMonth.getFullYear(), maximumMonth.getMonth(), 1);
	const neutralDayClassName = isDarkMode ? 'bg-slate-900' : 'bg-slate-100';

	const handleOpen = () => {
		const referenceDate = parseISODate(value[0]) ?? parseISODate(minDate) ?? new Date();
		setDraftRange(value);
		setVisibleMonth(new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 1));
		setIsOpen(true);
	};

	const handleSelect = (date: Date) => {
		const dateKey = formatDateKey(date);
		if ((minDate && dateKey < minDate) || (maxDate && dateKey > maxDate)) return;

		const nextRange: DateRangeValue = !draftRange[0] || draftRange[1]
			? [dateKey, null]
			: dateKey < draftRange[0]
				? [dateKey, draftRange[0]]
				: [draftRange[0], dateKey];

		setDraftRange(nextRange);
		if (nextRange[1]) {
			onChange(nextRange);
			setIsOpen(false);
		}
	};

	const handleSelectToday = () => {
		const today = formatDateKey(new Date());
		if ((minDate && today < minDate) || (maxDate && today > maxDate)) return;
		const todayRange: DateRangeValue = [today, today];
		setDraftRange(todayRange);
		onChange(todayRange);
		setIsOpen(false);
	};

	const goToPrevMonth = React.useCallback(() => {
		setVisibleMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1));
	}, []);

	const goToNextMonth = React.useCallback(() => {
		setVisibleMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1));
	}, []);

	const resolvedTriggerClassName = getTriggerClassName(fieldContainerClassName, isOpen, isDarkMode, isHovered);

	return (
		<VStack className={containerClassName ? `w-full ${containerClassName}` : 'w-full'}>
			<Text
				className={
					labelClassName
						? `mb-2 font-semibold ${labelText} ${labelClassName}`
						: `mb-2 font-semibold ${labelText}`
				}
			>
				{label}
			</Text>
			<Pressable
				onPress={handleOpen}
				onHoverIn={() => setIsHovered(true)}
				onHoverOut={() => setIsHovered(false)}
				hitSlop={8}
				accessibilityRole="button"
				accessibilityLabel={label}
			>
				<View pointerEvents="none">
					<Input className={resolvedTriggerClassName}>
						<InputField
							value={formattedRange}
							placeholder="DD/MM/AAAA – DD/MM/AAAA"
							editable={false}
							className={defaultInputClassName}
						/>
					</Input>
				</View>
			</Pressable>

			<Modal isOpen={isOpen} onClose={() => setIsOpen(false)}>
				<ModalBackdrop />
				<ModalContent className={`max-w-[360px] ${modalContentClassName}`}>
					<ModalHeader>
						<ModalTitle>Selecionar data</ModalTitle>
						<ModalCloseButton onPress={() => setIsOpen(false)} />
					</ModalHeader>
					<View className={isDarkMode ? 'w-full border-y border-slate-800' : 'w-full border-y border-slate-200'}>
						<HStack className="w-full items-center px-4 py-3">
							<Button
								variant="link"
								size="md"
								onPress={goToPrevMonth}
								isDisabled={!canGoToPreviousMonth}
								className="h-10 w-10 rounded-2xl px-0"
							>
								<ButtonIcon as={ArrowLeftIcon} className={headingText} />
							</Button>
							<View className="flex-1 items-center justify-center px-2">
								<Text className={`text-base font-semibold capitalize ${headingText}`}>{monthLabel}</Text>
							</View>
							<Button
								variant="link"
								size="md"
								onPress={goToNextMonth}
								isDisabled={!canGoToNextMonth}
								className="h-10 w-10 rounded-2xl px-0"
							>
								<ButtonIcon as={ArrowRightIcon} className={headingText} />
							</Button>
						</HStack>
					</View>
					<ModalBody className="px-0 pt-0">
						<DateCalendarGrid
							visibleMonth={visibleMonth}
							selectedStart={draftRange[0]}
							selectedEnd={draftRange[1]}
							helperText={helperText}
							bodyText={bodyText}
							neutralDayClassName={neutralDayClassName}
							onSelect={handleSelect}
							minDate={minDate}
							maxDate={maxDate}
						/>
					</ModalBody>
					<ModalFooter className="gap-3">
						<Button variant="outline" onPress={() => setIsOpen(false)} className={submitButtonCancelClassName}>
							<ButtonText>Cancelar</ButtonText>
						</Button>
						<Button variant="solid" onPress={handleSelectToday} className={submitButtonClassName}>
							<ButtonText>Hoje</ButtonText>
						</Button>
					</ModalFooter>
				</ModalContent>
			</Modal>
		</VStack>
	);
}

export default DatePickerField;
