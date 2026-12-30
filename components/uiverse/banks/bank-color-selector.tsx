import React from 'react';
import BankActionsheetSelector, { type BankActionsheetOption } from '@/components/uiverse/banks/bank-actionsheet-selector';
import { LUMUS_BANK_COLOR_PRESETS, LUMUS_CLASS_NAMES } from '@/design-system/tokens';

type Props = {
  value: string | null;
  onChange: (value: string | null) => void;
  iconKey: string;
  disabled?: boolean;
  isDarkMode: boolean;
  triggerClassName: string;
};

/** Optional visual color is independent of the financial institution. */
export default function BankColorSelector({ value, onChange, iconKey, disabled, isDarkMode, triggerClassName }: Props) {
  const options = React.useMemo<BankActionsheetOption[]>(() => {
    const items: BankActionsheetOption[] = [
      { id: 'no-color', name: 'Cor padrão', description: 'Sem personalização', iconKey, colorHex: null },
      ...LUMUS_BANK_COLOR_PRESETS.map(color => ({ id: color.value, name: color.label,
        description: color.value, iconKey, colorHex: color.value })),
    ];
    if (value && !items.some(item => item.id === value)) {
      items.push({ id: value, name: 'Cor atual', description: value, iconKey, colorHex: value });
    }
    return items;
  }, [iconKey, value]);
  return <BankActionsheetSelector
    options={options}
    selectedId={value ?? 'no-color'}
    onSelect={option => onChange(option.id === 'no-color' ? null : option.id)}
    isDisabled={disabled}
    isDarkMode={isDarkMode}
    bodyTextClassName={LUMUS_CLASS_NAMES.body}
    helperTextClassName={LUMUS_CLASS_NAMES.helper}
    triggerClassName={triggerClassName}
    placeholder="Cor padrão"
    sheetTitle="Escolha a cor do banco"
    triggerHint="Escolha uma cor para personalizar a conta."
    disabledHint="Aguarde a conclusão do cadastro."
    accessibilityLabel="Cor do banco"
  />;
}
