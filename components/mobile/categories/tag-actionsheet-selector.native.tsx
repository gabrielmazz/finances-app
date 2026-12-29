import React from 'react';
import { LUMUS_SELECTOR_SNAP_POINTS } from '@/design-system/tokens';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronDown, PlusCircle } from 'lucide-react-native';

import {
	Actionsheet,
	ActionsheetBackdrop,
	ActionsheetContent,
	ActionsheetDragIndicator,
	ActionsheetDragIndicatorWrapper,
	ActionsheetItem,
	ActionsheetItemText,
	ActionsheetScrollView,
} from '@/components/ui/actionsheet';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { Input, InputField } from '@/components/ui/input';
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
	SelectTrigger,
} from '@/components/ui/select';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import { LUMUS_CLASS_NAMES, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { TagIcon } from '@/hooks/useTagIcons';
import type { TagIconFamily, TagIconStyle } from '@/hooks/useTagIcons';
import type { TagUsageType } from '@/utils/tagUsage';
import { normalizeCategorySearch } from '@/utils/categorySearch';
import { cn } from '@/lib/utils';

type CategoryTypeFilter = TagUsageType | 'all' | 'unknown';
const categoryTypeLabels: Record<CategoryTypeFilter, string> = {
	all: 'Todas', expense: 'Despesas', gain: 'Ganhos', both: 'Despesas e ganhos', unknown: 'Sem tipo definido',
};

export type TagActionsheetOption = {
	id: string;
	name: string;
	description?: string | null;
	usageType?: TagUsageType | null;
	iconFamily?: TagIconFamily | string | null;
	iconName?: string | null;
	iconStyle?: TagIconStyle | string | null;
};

type TagActionsheetSelectorProps = {
	options: TagActionsheetOption[];
	selectedId: string | null;
	selectedLabel?: string | null;
	selectedOption?: TagActionsheetOption | null;
	onSelect: (tag: TagActionsheetOption) => void;
	isDisabled?: boolean;
	isDarkMode: boolean;
	bodyTextClassName: string;
	helperTextClassName: string;
	triggerClassName: string;
	placeholder: string;
	sheetTitle: string;
	emptyMessage?: string;
	triggerHint?: string;
	disabledHint?: string;
	accessibilityLabel: string;
	rightAccessory?: React.ReactNode;
	onCreatePress?: () => void;
	createActionLabel?: string;
	isCreateDisabled?: boolean;
};


export default function TagActionsheetSelector({
	options,
	selectedId,
	selectedLabel,
	selectedOption,
	onSelect,
	isDisabled = false,
	isDarkMode,
	bodyTextClassName,
	helperTextClassName,
	triggerClassName,
	placeholder,
	sheetTitle,
	emptyMessage = 'Nenhuma categoria disponível.',
	triggerHint = 'Toque para escolher uma categoria.',
	disabledHint = 'Categoria indisponível no momento.',
	accessibilityLabel,
	rightAccessory,
	onCreatePress,
	createActionLabel = 'Adicionar categoria',
	isCreateDisabled = false,
}: TagActionsheetSelectorProps) {
	const [isOpen, setIsOpen] = React.useState(false);
	const [nameSearch, setNameSearch] = React.useState('');
	const [categoryTypeFilter, setCategoryTypeFilter] = React.useState<CategoryTypeFilter>('all');
	const insets = useSafeAreaInsets();

	const sortedOptions = React.useMemo(
		() =>
			[...options].sort((a, b) =>
				a.name.localeCompare(b.name, 'pt-BR', {
					sensitivity: 'base',
				}),
			),
		[options],
	);
	const hasCategoryMetadata = options.some(option => Object.prototype.hasOwnProperty.call(option, 'usageType')) ||
		Boolean(selectedOption && Object.prototype.hasOwnProperty.call(selectedOption, 'usageType'));
	const visibleOptions = React.useMemo(() => {
		const search = normalizeCategorySearch(nameSearch.trim());
		return sortedOptions.filter(option => {
			const nameMatches = !search || normalizeCategorySearch(option.name).includes(search);
			const typeMatches = categoryTypeFilter === 'all' || (categoryTypeFilter === 'unknown'
				? !option.usageType
				: option.usageType === categoryTypeFilter);
			return nameMatches && typeMatches;
		});
	}, [categoryTypeFilter, nameSearch, sortedOptions]);

	const resolvedSelectedOption = React.useMemo(() => {
		if (selectedOption) {
			return selectedOption;
		}

		const matchedOption = selectedId ? options.find(option => option.id === selectedId) : null;
		if (matchedOption) {
			return matchedOption;
		}

		if (selectedId && selectedLabel) {
			return {
				id: selectedId,
				name: selectedLabel,
			};
		}

		return null;
	}, [options, selectedId, selectedLabel, selectedOption]);

	const iconColor = isDarkMode ? '#FCD34D' : '#D97706';
	const iconSurfaceClassName = isDarkMode
		? 'border border-slate-800 bg-slate-900'
		: 'border border-slate-200 bg-white';
	const selectedItemClassName = isDarkMode ? 'bg-slate-900 rounded-2xl' : 'bg-amber-50 rounded-2xl';
	const headingClassName = isDarkMode ? 'text-slate-100' : 'text-slate-900';
	const itemTextClassName = isDarkMode ? 'mx-0 text-slate-100' : 'mx-0 text-slate-900';
	const chevronColor = isDisabled ? '#94A3B8' : isDarkMode ? '#FCD34D' : '#D97706';
	const triggerFocusClassName = isOpen ? 'border-2 border-lumus-accent' : '';
	const selectedName = resolvedSelectedOption?.name ?? selectedLabel ?? null;
	const selectedDescription = resolvedSelectedOption?.description ?? null;

	const canOpenSheet = !isDisabled;

	const handleOpen = React.useCallback(() => {
		if (!canOpenSheet) {
			return;
		}

		setNameSearch('');
		setCategoryTypeFilter('all');
		setIsOpen(true);
	}, [canOpenSheet]);

	const handleSelect = React.useCallback(
		(tag: TagActionsheetOption) => {
			if (isDisabled) {
				return;
			}

			onSelect(tag);
			setIsOpen(false);
		},
		[isDisabled, onSelect],
	);

	const handleCreatePress = React.useCallback(() => {
		if (!onCreatePress || isCreateDisabled) {
			return;
		}

		setIsOpen(false);
		onCreatePress();
	}, [isCreateDisabled, onCreatePress]);

	React.useEffect(() => {
		if (!canOpenSheet && isOpen) {
			setIsOpen(false);
		}
	}, [canOpenSheet, isOpen]);

	return (
		<>
			<HStack className="items-center gap-3">
				<View className="w-full flex-1">
					<Pressable
						onPress={handleOpen}
						disabled={!canOpenSheet}
						accessibilityRole="button"
						accessibilityLabel={accessibilityLabel}
						accessibilityState={{ disabled: !canOpenSheet, expanded: isOpen }}
						className={cn('w-full', triggerClassName, triggerFocusClassName, LUMUS_CLASS_NAMES.inputInteraction, 'px-4 py-3', !canOpenSheet && 'opacity-60')}
					>
						<HStack className="items-center justify-between gap-3">
							<HStack className="min-w-0 flex-1 items-center gap-3">
								<View className={`h-11 w-11 items-center justify-center rounded-2xl ${iconSurfaceClassName}`}>
									<TagIcon
										iconFamily={resolvedSelectedOption?.iconFamily}
										iconName={resolvedSelectedOption?.iconName}
										iconStyle={resolvedSelectedOption?.iconStyle}
										size={20}
										color={iconColor}
									/>
								</View>
								<VStack className="min-w-0 flex-1">
									<Text
										className={`${selectedName ? bodyTextClassName : helperTextClassName} text-sm font-medium`}
										numberOfLines={1}
									>
										{selectedName ?? placeholder}
									</Text>
									<Text className={`${helperTextClassName} text-xs`} numberOfLines={1}>
										{isDisabled
											? disabledHint
											: selectedDescription ?? (selectedName ? 'Toque para alterar a categoria.' : triggerHint)}
									</Text>
								</VStack>
							</HStack>
							<ChevronDown size={18} color={chevronColor} />
						</HStack>
					</Pressable>
				</View>
				{rightAccessory}
			</HStack>

			<Actionsheet
				isOpen={isOpen && canOpenSheet}
				onClose={() => setIsOpen(false)}
				snapPoints={LUMUS_SELECTOR_SNAP_POINTS}
			>
				<ActionsheetBackdrop />
				<ActionsheetContent className={isDarkMode ? 'bg-slate-950' : 'bg-white'}>
					<ActionsheetDragIndicatorWrapper>
						<ActionsheetDragIndicator />
					</ActionsheetDragIndicatorWrapper>

					<VStack className="w-full px-4 pb-3 pt-6 gap-1">
						<Heading size="lg" className={headingClassName}>
							{sheetTitle}
						</Heading>
						<Text className={`${helperTextClassName} text-sm`}>
							{selectedName ? `Selecionada: ${selectedName}` : placeholder}
						</Text>
					</VStack>

					<ActionsheetScrollView
						className="w-full flex-1"
						keyboardShouldPersistTaps="handled"
						contentContainerStyle={{ paddingBottom: Math.max(96, insets.bottom + 72) }}
					>
						<VStack className="w-full px-2 pb-2">
							{hasCategoryMetadata ? (
								<HStack className="w-full items-start gap-3 px-2 pb-3">
									<VStack className="min-w-0 flex-1 gap-1">
										<Text className={`${LUMUS_FORM_CLASS_NAMES.inlineLabel} ml-1`}>Buscar categoria por nome</Text>
										<Input className="w-full">
											<InputField
												accessibilityLabel="Buscar categoria por nome"
												placeholder="Buscar por nome"
												value={nameSearch}
												onChangeText={setNameSearch}
											/>
										</Input>
									</VStack>
									<VStack className="min-w-0 flex-1 gap-1">
										<Text className={`${LUMUS_FORM_CLASS_NAMES.inlineLabel} ml-1`}>Filtrar categorias por tipo</Text>
										<Select selectedValue={categoryTypeFilter} onValueChange={value => setCategoryTypeFilter(value as CategoryTypeFilter)}>
											<SelectTrigger variant="outline" size="md" className="w-full">
												<SelectInput accessibilityLabel="Filtrar categorias por tipo" value={categoryTypeLabels[categoryTypeFilter]} />
												<SelectIcon />
											</SelectTrigger>
											<SelectPortal>
												<SelectBackdrop />
												<SelectContent>
													<SelectDragIndicatorWrapper><SelectDragIndicator /></SelectDragIndicatorWrapper>
													<SelectItem label="Todas" value="all" />
													<SelectItem label="Despesas" value="expense" />
													<SelectItem label="Ganhos" value="gain" />
													<SelectItem label="Despesas e ganhos" value="both" />
													<SelectItem label="Sem tipo definido" value="unknown" />
												</SelectContent>
											</SelectPortal>
										</Select>
									</VStack>
								</HStack>
							) : null}
							{visibleOptions.length === 0 ? (
								<VStack className="items-center px-4 py-8">
									<Text className={`${bodyTextClassName} text-center text-sm`}>
										{hasCategoryMetadata && (nameSearch || categoryTypeFilter !== 'all') ? 'Nenhuma categoria corresponde aos filtros.' : emptyMessage}
									</Text>
								</VStack>
							) : null}

							{visibleOptions.map(tag => {
								const isSelected = tag.id === selectedId;

								return (
									<ActionsheetItem
										key={tag.id}
										onPress={() => handleSelect(tag)}
										className={isSelected ? selectedItemClassName : ''}
									>
										<HStack className="items-center gap-3 w-full">
											<View className={`h-11 w-11 items-center justify-center rounded-2xl ${iconSurfaceClassName}`}>
												<TagIcon
													iconFamily={tag.iconFamily}
													iconName={tag.iconName}
													iconStyle={tag.iconStyle}
													size={20}
													color={iconColor}
												/>
											</View>
											<VStack className="min-w-0 flex-1 items-start justify-center">
												<ActionsheetItemText className={itemTextClassName}>
													{tag.name}
												</ActionsheetItemText>
												{tag.description || isSelected ? (
													<Text
														className={
															isSelected
																? 'text-xs text-amber-500 dark:text-amber-300'
																: `${helperTextClassName} text-xs`
														}
													>
														{tag.description ?? 'Selecionada atualmente'}
													</Text>
												) : null}
											</VStack>
											{isSelected ? <Check size={18} color={iconColor} /> : null}
										</HStack>
									</ActionsheetItem>
								);
							})}
							{onCreatePress ? (
								<Pressable
									onPress={handleCreatePress}
									disabled={isCreateDisabled}
									accessibilityRole="button"
									accessibilityLabel={createActionLabel}
									className={`mx-2 mb-3 mt-6 rounded-2xl border px-4 py-4 ${
										isDarkMode
											? 'border-amber-300/40'
											: 'border-amber-200'
									} ${isCreateDisabled ? 'opacity-60' : ''}`}
								>
									<HStack className="items-center gap-3">
										<View className={`h-11 w-11 items-center justify-center rounded-2xl ${iconSurfaceClassName}`}>
											<PlusCircle size={20} color={iconColor} />
										</View>
										<VStack className="min-w-0 flex-1">
											<Text className={`${bodyTextClassName} text-sm font-semibold`} numberOfLines={1}>
												{createActionLabel}
											</Text>
										</VStack>
									</HStack>
								</Pressable>
							) : null}
						</VStack>
					</ActionsheetScrollView>
				</ActionsheetContent>
			</Actionsheet>
		</>
	);
}
