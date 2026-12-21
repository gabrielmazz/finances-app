'use dom';

import '@/global.css';
import '@mantine/core/styles.css';
import React from 'react';

import { MantineProvider, Pill, TagsInput, type OptionsFilter } from '@mantine/core';
import { useDOMImperativeHandle, type DOMImperativeFactory, type DOMProps } from 'expo/dom';
import { LUMUS_RUNTIME_COLORS } from '@/design-system/tokens';
import {
	MANTINE_SELECTED_PILL_STYLES,
	MANTINE_TAGS_INPUT_CLASS_NAMES,
	MANTINE_TAGS_INPUT_CLEAR_BUTTON_STYLE,
	getMantineTagsInputStyles,
} from '@/design-system/mantine';
import { TagIcon, type TagIconSelection } from '@/hooks/useTagIcons';
import { Tags as TagsIcon } from 'lucide-react-native';

export type MovementCategoryFilterOption = {
	id: string;
	label: string;
	icon: TagIconSelection | null;
	movementCount: number;
};

export interface BankMovementsCategoryTagsInputRef extends DOMImperativeFactory {
	closeDropdown: () => void;
}

type BankMovementsCategoryTagsInputProps = {
	ref?: React.Ref<BankMovementsCategoryTagsInputRef>;
	options: MovementCategoryFilterOption[];
	selectedIds: string[];
	onChange: (values: string[]) => Promise<void>;
	placeholder?: string;
	disabled: boolean;
	isDarkMode: boolean;
	dom?: DOMProps;
};

export default function BankMovementsCategoryTagsInput({
	ref,
	options,
	selectedIds,
	onChange,
	placeholder,
	disabled,
	isDarkMode,
}: BankMovementsCategoryTagsInputProps) {
	const [dropdownOpened, setDropdownOpened] = React.useState(false);
	const [searchValue, setSearchValue] = React.useState('');
	const inputRef = React.useRef<HTMLInputElement>(null);
	const closeDropdown = React.useCallback(() => {
		setDropdownOpened(false);
		inputRef.current?.blur();
	}, []);
	useDOMImperativeHandle(ref ?? null, () => ({ closeDropdown }), [closeDropdown]);
	const optionsById = React.useMemo(() => new Map(options.map(option => [option.id, option])), [options]);
	const normalizedSearch = searchValue.trim().toLocaleLowerCase();
	const dropdownOptions = React.useMemo(
		() => options
			.filter(option => !selectedIds.includes(option.id))
			.filter(option => option.label.trim().toLocaleLowerCase().includes(normalizedSearch))
			.map(option => ({ value: option.id, label: option.label })),
		[normalizedSearch, options, selectedIds],
	);
	const dropdownSpacerClassName = !dropdownOpened || dropdownOptions.length === 0
		? 'h-0'
		: dropdownOptions.length === 1
			? 'h-14'
			: dropdownOptions.length === 2
				? 'h-24'
				: dropdownOptions.length === 3
					? 'h-36'
					: dropdownOptions.length === 4
						? 'h-48'
						: dropdownOptions.length === 5
							? 'h-56'
							: 'h-60';
	const tagInputStyles = React.useMemo(() => getMantineTagsInputStyles(isDarkMode), [isDarkMode]);
	const tagInputFilter = React.useCallback<OptionsFilter>(
		({ options: filteredOptions }) => filteredOptions,
		[],
	);

	return (
		<div className={isDarkMode ? 'dark w-full' : 'w-full'}>
			<style>{'html, body, #root { height: auto; min-height: 0; background-color: transparent; }'}</style>
			<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
				<TagsInput
					ref={inputRef}
					aria-label="Filtrar movimentações por categoria"
					data={dropdownOptions}
					value={selectedIds}
					onChange={onChange}
					searchValue={searchValue}
					onSearchChange={setSearchValue}
					acceptValueOnBlur={false}
					clearable
					clearButtonProps={{
						'aria-label': 'Limpar todas as categorias',
						style: MANTINE_TAGS_INPUT_CLEAR_BUTTON_STYLE,
					}}
					filter={tagInputFilter}
					dropdownOpened={dropdownOpened}
					onDropdownOpen={() => setDropdownOpened(true)}
					onDropdownClose={() => setDropdownOpened(false)}
					maxDropdownHeight={240}
					comboboxProps={{ withinPortal: false }}
					disabled={disabled}
					placeholder={placeholder}
					classNames={MANTINE_TAGS_INPUT_CLASS_NAMES}
					styles={tagInputStyles}
					renderOption={({ option }) => {
						const category = optionsById.get(String(option.value));
						const iconColor = LUMUS_RUNTIME_COLORS.light.surface;

						return (
							<span className="flex w-full items-center justify-between gap-2.5">
								<span className="inline-flex items-center gap-2">
									{category?.icon?.iconName ? (
										<TagIcon
											iconFamily={category.icon.iconFamily}
											iconName={category.icon.iconName}
											iconStyle={category.icon.iconStyle}
											size={14}
											color={iconColor}
										/>
									) : (
										<TagsIcon size={14} color={iconColor} />
									)}
									<span>{category?.label ?? String(option.value)}</span>
								</span>
								<span className="text-xs text-white">
									{category?.movementCount ?? 0}
								</span>
							</span>
						);
					}}
					renderPill={({ option, onRemove, disabled: isDisabled }) => {
						const category = optionsById.get(String(option.value));

						return (
							<Pill
								withRemoveButton={!isDisabled}
								onRemove={onRemove}
								disabled={isDisabled}
								size="sm"
								removeButtonProps={{
									'aria-label': `Remover a categoria ${category?.label ?? String(option.value)}`,
								}}
								styles={MANTINE_SELECTED_PILL_STYLES}
							>
								{category?.label ?? String(option.value)}
							</Pill>
						);
					}}
				/>
				<div aria-hidden="true" className={dropdownSpacerClassName} />
			</MantineProvider>
		</div>
	);
}
