import React from 'react';
import { Autocomplete, MantineProvider, Select, TextInput } from '@mantine/core';
import { Textarea, TextareaInput } from '@/components/ui/textarea';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LUMUS_CLASS_NAMES, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { cn } from '@/lib/utils';
import type { QuickFieldProviderProps, QuickSelectProps, QuickTextareaProps, QuickTextProps } from './fields.types';

export function QuickFieldProvider({ children }: QuickFieldProviderProps) {
  const { isDarkMode } = useAppTheme();
  return <MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>{children}</MantineProvider>;
}

const classNames = {
  root: 'min-w-0 flex-1',
  label: cn(LUMUS_FORM_CLASS_NAMES.inlineLabel, 'mb-1 block'),
  input: cn(LUMUS_FORM_CLASS_NAMES.input, 'w-full bg-white text-sm outline-none dark:bg-slate-950 disabled:opacity-50'),
  dropdown: LUMUS_FORM_CLASS_NAMES.selectMenu,
  option: cn(LUMUS_FORM_CLASS_NAMES.selectOption, 'text-sm'),
  empty: cn('px-3 py-2 text-sm', LUMUS_CLASS_NAMES.helper),
};

export function QuickText({ label, accessibilityLabel, value, onChange, placeholder, disabled, invalid, inputMode = 'text',
  maxLength, suggestions, autoFocus, onSuggestion, stacked }: QuickTextProps) {
  const styles = { ...classNames, root: stacked ? 'w-full min-w-0 flex-none' : classNames.root,
    input: cn(classNames.input, invalid && 'border-error-700') };
  const props = { label, 'aria-label': accessibilityLabel, value, placeholder, disabled, error: invalid, inputMode,
    maxLength, autoFocus, classNames: styles, unstyled: true as const };
  if (suggestions) {
    return <Autocomplete {...props} data={[...suggestions]} limit={6} onChange={onChange}
      onOptionSubmit={onSuggestion} comboboxProps={{ withinPortal: true }} />;
  }
  return <TextInput {...props} onChange={event => onChange(event.currentTarget.value)} />;
}

export function QuickTextarea({ label, accessibilityLabel = label, value, onChange, placeholder, disabled, invalid, maxLength }: QuickTextareaProps) {
  return (
    <div className={classNames.root}>
      <label className={classNames.label}>{label}</label>
      <Textarea className={cn(LUMUS_FORM_CLASS_NAMES.textarea, invalid && 'border-error-700')} isDisabled={disabled} isInvalid={invalid}>
        <TextareaInput accessibilityLabel={accessibilityLabel} value={value} onChangeText={onChange} placeholder={placeholder}
          maxLength={maxLength} editable={!disabled} className={cn(LUMUS_CLASS_NAMES.inputText, 'pt-2')} />
      </Textarea>
    </div>
  );
}

export function QuickSelect({ label, accessibilityLabel, value, onChange, options, placeholder = 'Selecionar', disabled, invalid,
  maxDropdownHeight }: QuickSelectProps) {
  const selected = options.some(item => item.value === value) ? value : null;
  const id = React.useId();
  return (
    <div className={classNames.root}>
      <label className={classNames.label} htmlFor={id}>{label}</label>
      <Select id={id} size="lg" radius="lg" aria-label={accessibilityLabel} data={[...options]} value={selected}
        onChange={next => onChange(next ?? '')} allowDeselect={false} searchable limit={20} maxDropdownHeight={maxDropdownHeight}
        nothingFoundMessage="Nenhuma opção disponível." placeholder={placeholder} error={invalid} disabled={disabled}
        classNames={invalid ? { ...classNames, input: cn(classNames.input, 'border-error-700') } : classNames}
        comboboxProps={{ withinPortal: true }} />
    </div>
  );
}
