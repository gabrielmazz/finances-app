import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button, ButtonText } from '@/components/ui/button';
import { Input, InputField } from '@/components/ui/input';
import { Textarea, TextareaInput } from '@/components/ui/textarea';
import { Icon, ChevronDownIcon } from '@/components/ui/icon';
import { LUMUS_CLASS_NAMES, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { cn } from '@/lib/utils';
import type { QuickFieldProviderProps, QuickSelectProps, QuickTextareaProps, QuickTextProps } from './fields.types';

export function QuickFieldProvider({ children }: QuickFieldProviderProps) { return children; }

export function QuickText({ label, accessibilityLabel = label, value, onChange, placeholder, disabled, invalid,
  inputMode = 'text', maxLength, suggestions, onSuggestion, stacked }: QuickTextProps) {
  const [focused, setFocused] = React.useState(false);
  return (
    <View className={cn("min-w-0 gap-1", stacked ? "w-full flex-none" : "flex-1")}>
      <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>{label}</Text>
      <Input size="lg" isDisabled={disabled} isInvalid={invalid}>
        <InputField accessibilityLabel={accessibilityLabel} value={value} onChangeText={onChange} placeholder={placeholder}
          inputMode={inputMode} maxLength={maxLength} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      </Input>
      {focused && suggestions && suggestions.length > 0 && (
        <View className="flex-row flex-wrap gap-1">
          {suggestions.slice(0, 4).map(text => (
            <Button key={text} action="default" variant="outline" size="sm" onPress={() => onSuggestion?.(text)}>
              <ButtonText className={LUMUS_CLASS_NAMES.body}>{text}</ButtonText>
            </Button>
          ))}
        </View>
      )}
    </View>
  );
}

export function QuickTextarea({ label, accessibilityLabel = label, value, onChange, placeholder, disabled, invalid, maxLength }: QuickTextareaProps) {
  return (
    <View className="min-w-0 flex-1 gap-1">
      <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>{label}</Text>
      <Textarea className={LUMUS_FORM_CLASS_NAMES.textarea} isDisabled={disabled} isInvalid={invalid}>
        <TextareaInput accessibilityLabel={accessibilityLabel} value={value} onChangeText={onChange} placeholder={placeholder}
          maxLength={maxLength} editable={!disabled} className={cn(LUMUS_CLASS_NAMES.inputText, 'pt-2')} />
      </Textarea>
    </View>
  );
}

export function QuickSelect({ label, accessibilityLabel = label, options, value, onChange, placeholder = 'Selecionar', disabled, invalid }: QuickSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const selected = options.find(item => item.value === value);
  const filter = search.trim().toLocaleLowerCase('pt-BR');
  const matches = options.filter(item => item.label.toLocaleLowerCase('pt-BR').includes(filter));
  return (
    <View className="min-w-0 flex-1 gap-1">
      <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityValue={{ text: selected?.label }}
        accessibilityState={{ expanded: open && !disabled, disabled }} disabled={disabled}
        className={cn(LUMUS_CLASS_NAMES.control, 'min-h-control flex-row items-center justify-between gap-2 px-3 active:bg-slate-100 dark:active:bg-slate-800',
          disabled && 'opacity-50', invalid && 'border-error-700')}
        onPress={() => { setOpen(!open); setSearch(''); }}>
        <Text className={cn('min-w-0 flex-1 text-base', selected ? LUMUS_CLASS_NAMES.heading : LUMUS_CLASS_NAMES.helper)} numberOfLines={1}>{selected?.label ?? placeholder}</Text>
        <Icon as={ChevronDownIcon} size="sm" className={LUMUS_CLASS_NAMES.helper} />
      </Pressable>
      {open && !disabled && (
        <View className={LUMUS_FORM_CLASS_NAMES.selectMenu}>
          {options.length > 5 && (
            <Input size="lg" className="mb-1">
              <InputField accessibilityLabel={`Buscar ${label.toLowerCase()}`} value={search} onChangeText={setSearch}
                placeholder="Buscar…" autoCorrect={false} />
            </Input>
          )}
          {matches.slice(0, 8).map(item => (
            <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: value === item.value }}
              className={cn(LUMUS_FORM_CLASS_NAMES.selectOption, value === item.value && LUMUS_FORM_CLASS_NAMES.selectOptionSelected)}
              onPress={() => { onChange(item.value); setOpen(false); }}>
              <Text className={cn('text-base', LUMUS_CLASS_NAMES.body)}>{item.label}</Text>
            </Pressable>
          ))}
          {!matches.length && <Text className={cn('px-3 py-2 text-sm', LUMUS_CLASS_NAMES.helper)}>Nenhuma opção disponível.</Text>}
          {matches.length > 8 && <Text className={cn('px-3 py-2 text-sm', LUMUS_CLASS_NAMES.helper)}>Use a busca para encontrar mais opções.</Text>}
        </View>
      )}
    </View>
  );
}
