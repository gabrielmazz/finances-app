import React from 'react';
import { LUMUS_SELECTOR_SNAP_POINTS } from '@/design-system/tokens';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDays, Check, ChevronDown } from 'lucide-react-native';
import {
  Actionsheet,
  ActionsheetBackdrop,
  ActionsheetContent,
  ActionsheetDragIndicator,
  ActionsheetDragIndicatorWrapper,
  ActionsheetScrollView,
} from '@/components/ui/actionsheet';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import { Input, InputField } from '@/components/ui/input';
import { VStack } from '@/components/ui/vstack';
import { useAppTheme } from '@/contexts/ThemeContext';
import { type QuickTemplate } from '@/domain/quickEntries';
import { formatCents } from '@/domain/money';
import { LUMUS_CLASS_NAMES as ui, LUMUS_FORM_CLASS_NAMES, LUMUS_RUNTIME_COLORS } from '@/design-system/tokens';
import { WEB_DASHBOARD_CLASS_NAMES as movementUi } from '@/design-system/web-dashboard';
import { cn } from '@/lib/utils';
import { normalizeCategorySearch } from '@/utils/categorySearch';

type QuickCommitmentSelectorProps = {
  label: string;
  type: 'expense' | 'gain';
  value: string;
  cycleKey: string | null;
  allowAdvance?: boolean;
  options: readonly QuickTemplate[];
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
};

type CommitmentAvailability = {
  disabled: boolean;
  completed: boolean;
  effected: boolean;
  status?: string;
  canAdvance: boolean;
};


function timelineLabel(template: QuickTemplate) {
  const due = `Dia ${template.dueDay}${template.usesBusinessDays ? ' útil' : ''}`;
  if (template.installmentTotal === null) return `${due} · Compromisso mensal`;
  const current = Math.min(template.installmentsCompleted + 1, template.installmentTotal);
  return `${due} · Parcela ${current} de ${template.installmentTotal}`;
}

function getAvailability(template: QuickTemplate, cycleKey: string | null, allowAdvance: boolean): CommitmentAvailability {
  const completed = template.installmentTotal !== null && template.installmentsCompleted >= template.installmentTotal;
  const registeredInCycle = !!cycleKey && template.lastCycle === cycleKey && !!template.lastMovementDate;
  const registeredAfterCycle = !!cycleKey && !!template.lastCycle && template.lastCycle > cycleKey && !!template.lastMovementDate;
  const canAdvance = registeredInCycle && allowAdvance && template.installmentTotal !== null && !completed;
  const inactive = !template.isActive;
  const disabled = inactive || completed || registeredAfterCycle || registeredInCycle && !canAdvance;
  const status = completed ? 'Parcelamento concluído'
    : registeredAfterCycle ? 'Já registrado em ciclo posterior'
      : registeredInCycle ? canAdvance ? 'Registrado neste ciclo · adiantamento disponível' : 'Já registrado neste ciclo'
        : inactive ? 'Compromisso inativo' : undefined;
  return { disabled, completed, effected: registeredInCycle || registeredAfterCycle || completed, status, canAdvance };
}

export default function QuickCommitmentSelector({ label, type, value, cycleKey, allowAdvance = false, options, onChange, disabled, invalid }: QuickCommitmentSelectorProps) {
  const { isDarkMode } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const selected = options.find(item => item.id === value);
  const title = type === 'expense' ? 'Gastos obrigatórios' : 'Ganhos obrigatórios';
  const iconColor = isDarkMode ? LUMUS_RUNTIME_COLORS.dark.focus : LUMUS_RUNTIME_COLORS.light.focus;
  const lineColor = isDarkMode ? 'bg-slate-700' : 'bg-slate-200';
  const pendingTone = type === 'expense' ? 'bg-orange-700 dark:bg-orange-400' : 'bg-sky-700 dark:bg-sky-400';
  const completedTone = type === 'expense' ? 'bg-lumus-expense-light dark:bg-lumus-expense-dark' : 'bg-lumus-income-light dark:bg-lumus-income-dark';
  const visibleOptions = React.useMemo(() => {
    const normalized = normalizeCategorySearch(search.trim());
    return [...options]
      .filter(item => !normalized || normalizeCategorySearch(item.label).includes(normalized))
      .sort((left, right) => left.dueDay - right.dueDay || left.label.localeCompare(right.label, 'pt-BR'));
  }, [options, search]);

  React.useEffect(() => {
    if (disabled && isOpen) setIsOpen(false);
  }, [disabled, isOpen]);

  const handleSelect = (item: QuickTemplate) => {
    if (disabled || getAvailability(item, cycleKey, allowAdvance).disabled) return;
    onChange(item.id);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <View className="min-w-0 flex-1 gap-1">
      <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} do lançamento`}
        accessibilityValue={{ text: selected?.label ?? 'Nenhum compromisso selecionado' }}
        accessibilityState={{ disabled: !!disabled, expanded: isOpen }}
        disabled={disabled}
        className={cn('min-h-control flex-row items-center justify-between gap-3 rounded-control border bg-white px-3 py-2.5 dark:bg-slate-950',
          ui.inputInteraction, ui.focusRing, isDarkMode ? 'border-slate-800' : 'border-slate-200', disabled && 'opacity-60', invalid && 'border-error-700')}
        onPress={() => { setSearch(''); setIsOpen(true); }}
      >
        <HStack className="min-w-0 flex-1 items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
            <CalendarDays size={18} color={iconColor} />
          </View>
          <VStack className="min-w-0 flex-1 gap-0.5">
            <Text numberOfLines={1} className={cn('text-sm font-medium', selected ? ui.body : ui.helper)}>
              {selected?.label ?? `Selecione ${type === 'expense' ? 'um gasto' : 'um ganho'} obrigatório`}
            </Text>
            <Text numberOfLines={1} className={cn('text-xs', ui.helper)}>
              {selected ? timelineLabel(selected) : 'Escolha um compromisso da timeline'}
            </Text>
          </VStack>
        </HStack>
        <ChevronDown size={18} color={iconColor} />
      </Pressable>

      <Actionsheet isOpen={isOpen && !disabled} onClose={() => setIsOpen(false)} snapPoints={LUMUS_SELECTOR_SNAP_POINTS}>
        <ActionsheetBackdrop />
        <ActionsheetContent className={isDarkMode ? 'bg-slate-950' : 'bg-white'}>
          <ActionsheetDragIndicatorWrapper><ActionsheetDragIndicator /></ActionsheetDragIndicatorWrapper>
          <VStack className="w-full gap-1 px-4 pb-3 pt-6">
            <Heading size="lg" className={ui.heading}>{title}</Heading>
            <Text className={cn('text-sm', ui.helper)}>Escolha o compromisso que será registrado nesta linha.</Text>
            <Text className={cn('mt-2', LUMUS_FORM_CLASS_NAMES.inlineLabel)}>Buscar compromisso</Text>
            <Input size="lg" className="w-full">
              <InputField accessibilityLabel="Buscar compromisso obrigatório" placeholder="Buscar por nome"
                value={search} onChangeText={setSearch} />
            </Input>
          </VStack>
          <ActionsheetScrollView className="w-full flex-1" keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: Math.max(96, insets.bottom + 72) }}>
            {visibleOptions.length === 0 ? (
              <Text className={cn('px-6 py-8 text-center text-sm', ui.helper)}>
                {options.length ? 'Nenhum compromisso corresponde à busca.' : 'Nenhum compromisso disponível.'}
              </Text>
            ) : visibleOptions.map((item, index) => {
              const selectedItem = item.id === value;
              const availability = getAvailability(item, cycleKey, allowAdvance);
              const tone = availability.effected ? completedTone : pendingTone;
              const statusTone = type === 'expense' ? ui.expenseText : ui.incomeText;
              return (
                <View key={item.id} className={movementUi.timelineRow}>
                  <View className={movementUi.timelineRail}>
                    <View className={cn(movementUi.timelineDotRecent, tone)} />
                    {index < visibleOptions.length - 1 && <View className={cn(movementUi.timelineLine, lineColor)} />}
                  </View>
                  <View className={movementUi.timelineBody}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${item.label}, ${timelineLabel(item)}${availability.status ? `, ${availability.status}` : ''}`}
                      accessibilityState={{ selected: selectedItem, disabled: availability.disabled }}
                      disabled={disabled || availability.disabled}
                      onPress={() => handleSelect(item)}
                      className={cn(movementUi.movementHeader, 'min-h-touch cursor-pointer rounded-2xl px-2 py-1.5 web:focus-visible:ring-2 web:focus-visible:ring-lumus-focus',
                        selectedItem && 'bg-amber-50 dark:bg-slate-900', availability.disabled && 'opacity-50',
                        !availability.disabled && 'web:hover:bg-slate-50 dark:web:hover:bg-slate-900')}
                    >
                      <View className={movementUi.movementIdentity}>
                        <View className={cn(movementUi.movementIcon, tone, 'border border-white/10')}>
                          <CalendarDays size={18} color="white" />
                        </View>
                        <View className={movementUi.movementCopy}>
                          <Text numberOfLines={1} className={cn(movementUi.movementName, ui.heading)}>{item.label}</Text>
                          <Text numberOfLines={1} className={cn(movementUi.movementSubtitle, ui.helper)}>{timelineLabel(item)}</Text>
                          {!!availability.status && <Text numberOfLines={2} className={cn('mt-0.5 text-xs font-semibold', statusTone)}>
                            {availability.status}
                          </Text>}
                        </View>
                      </View>
                      <View className={movementUi.movementAmount}>
                        <Text className={cn(movementUi.amount, type === 'expense' ? ui.expenseText : ui.incomeText)}>
                          {formatCents(item.valueInCents)}
                        </Text>
                        {selectedItem && <Check size={16} color={iconColor} />}
                      </View>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </ActionsheetScrollView>
        </ActionsheetContent>
      </Actionsheet>
    </View>
  );
}
