import React from 'react';
import { Text, View } from 'react-native';
import BankActionsheetSelector, { type BankActionsheetOption } from '@/components/uiverse/banks/bank-actionsheet-selector';
import DatePickerField from '@/components/uiverse/shared/date-picker';
import TagActionsheetSelector, { type TagActionsheetOption } from '@/components/uiverse/categories/tag-actionsheet-selector';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LUMUS_CLASS_NAMES as ui, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { cn } from '@/lib/utils';

type FieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
};

type QuickBankFieldProps = FieldProps & {
  options: readonly BankActionsheetOption[];
  onEndReached?: () => void;
  attachedBalance?: boolean;
  emptyMessage?: string;
};

type QuickCategoryFieldProps = FieldProps & {
  options: readonly TagActionsheetOption[];
  type: 'expense' | 'gain';
};

type QuickDateFieldProps = Omit<FieldProps, 'placeholder'> & {
  accessibilityLabel?: string;
  stacked?: boolean;
};

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>{children}</Text>;
}

export function QuickDateField({ label, value, onChange, disabled, invalid, accessibilityLabel, stacked }: QuickDateFieldProps) {
  return (
    <View className={cn("min-w-0 gap-1", stacked ? "w-full flex-none" : "flex-1")}>
      <FieldLabel>{label}</FieldLabel>
      <DatePickerField
        accessibilityLabel={accessibilityLabel ?? label}
        value={value}
        isDisabled={disabled}
        onChange={onChange}
        containerClassName={stacked ? "w-full min-w-0 flex-none" : "min-w-0 flex-1"}
        triggerClassName={cn(LUMUS_FORM_CLASS_NAMES.input, invalid && 'border-error-700')}
        inputClassName={cn(ui.inputText, 'text-sm')}
        placeholder="Selecionar data"
      />
    </View>
  );
}

export function QuickBankField({ label, value, onChange, options, disabled, invalid, placeholder, onEndReached, attachedBalance, emptyMessage }: QuickBankFieldProps) {
  const { isDarkMode } = useAppTheme();
  const selected = options.find(option => option.id === value);
  return (
    <View className={cn('min-w-0 flex-1 gap-1', attachedBalance && 'relative z-10')}>
      <FieldLabel>{label}</FieldLabel>
      <BankActionsheetSelector
        options={options.map(option => ({ ...option }))}
        selectedId={value || null}
        selectedLabel={selected?.name}
        selectedOption={selected}
        onSelect={option => onChange(option.id)}
        isDisabled={disabled}
        isDarkMode={isDarkMode}
        bodyTextClassName={ui.body}
        helperTextClassName={ui.helper}
        triggerClassName={cn(ui.control, ui.focusRing, 'min-h-control', attachedBalance && 'relative z-10', invalid && 'border-error-700')}
        placeholder={placeholder ?? 'Selecione um banco'}
        sheetTitle={`Escolha ${label.toLocaleLowerCase('pt-BR')}`}
        emptyMessage={emptyMessage ?? 'Nenhum banco disponível.'}
        triggerHint="Selecione a conta usada neste lançamento."
        disabledHint="A seleção de banco está indisponível."
        accessibilityLabel={`Selecionar ${label.toLocaleLowerCase('pt-BR')}`}
        onEndReached={onEndReached}
      />
    </View>
  );
}

export function QuickCategoryField({ label, value, onChange, options, disabled, invalid, type }: QuickCategoryFieldProps) {
  const { isDarkMode } = useAppTheme();
  const selected = options.find(option => option.id === value);
  const movementLabel = type === 'expense' ? 'despesa' : 'ganho';
  return (
    <View className="min-w-0 flex-1 gap-1">
      <FieldLabel>{label}</FieldLabel>
      <TagActionsheetSelector
        options={options.map(option => ({ ...option }))}
        selectedId={value || null}
        selectedLabel={selected?.name}
        selectedOption={selected}
        onSelect={option => onChange(option.id)}
        isDisabled={disabled}
        isDarkMode={isDarkMode}
        bodyTextClassName={ui.body}
        helperTextClassName={ui.helper}
        triggerClassName={cn(ui.control, ui.focusRing, 'min-h-control', invalid && 'border-error-700')}
        placeholder={`Selecione uma categoria de ${movementLabel}`}
        sheetTitle={`Escolha a categoria de ${movementLabel}`}
        emptyMessage={`Nenhuma categoria de ${movementLabel} disponível.`}
        triggerHint={`Escolha a categoria que representa este ${movementLabel}.`}
        disabledHint="A seleção de categoria está indisponível."
        accessibilityLabel={`Selecionar categoria de ${movementLabel}`}
      />
    </View>
  );
}

export default QuickBankField;
