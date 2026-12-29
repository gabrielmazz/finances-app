import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button';
import { ArrowDownIcon, ArrowUpIcon, CalendarDaysIcon, CheckIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, CopyIcon, Icon, TrashIcon } from '@/components/ui/icon';
import { Actionsheet, ActionsheetBackdrop, ActionsheetContent, ActionsheetDragIndicator, ActionsheetDragIndicatorWrapper, ActionsheetScrollView } from '@/components/ui/actionsheet';
import { Drawer, DrawerBackdrop, DrawerBody, DrawerCloseButton, DrawerContent, DrawerHeader } from '@/components/ui/drawer';
import { Heading } from '@/components/ui/heading';
import { EntryRow, displayQuickDate } from '@/components/uiverse/quick-entries/entry-row';
import QuickEntriesHero from '@/components/uiverse/quick-entries/hero';
import { QuickFieldProvider, QuickSelect } from '@/components/uiverse/quick-entries/fields';
import RegisteredMovementDetailCard from '@/components/uiverse/quick-entries/registered-movement-detail-card';
import { RegisteredNativeMovementAction, RegisteredNativeTimelineItem, useCompactRegisteredMovement } from '@/components/uiverse/quick-entries/registered-movement-native';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { HIDDEN_VALUE_PLACEHOLDER, useValueVisibility } from '@/contexts/ValueVisibilityContext';
import { TagIcon, type TagIconSelection } from '@/hooks/useTagIcons';
import {
  LUMUS_BALANCE_ADJUSTMENT_TONE,
  LUMUS_BANK_TRANSFER_TONE,
  LUMUS_CASH_DEPOSIT_TONE,
  LUMUS_CASH_RESCUE_TONE,
  LUMUS_CLASS_NAMES as ui,
  LUMUS_CREDIT_MOVEMENT_TONE,
  LUMUS_FINANCIAL_GRADIENTS,
  LUMUS_INVESTMENT_MOVEMENT_TONES,
  LUMUS_SELECTOR_SNAP_POINTS,
  getLumusMandatoryMovementTone,
} from '@/design-system/tokens';
import { WEB_DASHBOARD_CLASS_NAMES as movementUi } from '@/design-system/web-dashboard';
import { QUICK_CASH_ID, QUICK_ENTRY_TYPES, QUICK_ROW_LIMIT, summarizeQuickEntries, type QuickEntryType, type QuickOptions, type QuickRow } from '@/domain/quickEntries';
import { formatCents } from '@/domain/money';
import { selectedFinancialProject } from '@/firebase/config';
import { useQuickEntries } from '@/hooks/useQuickEntries';
import { cn } from '@/lib/utils';

export default function QuickEntriesContent({ platform }: { platform: 'web' | 'mobile' }) {
  const { scope, scopeError } = useBankAccounts();
  // The draft follows the authenticated user and financial context across restarts.
  const storageKey = scope && `lumus:quick-entries:v1:${selectedFinancialProject()}:${scope.uid}:${scope.kind}:${scope.owners ? 'linked' : scope.id}`;
  return storageKey ? <QuickWorkspace key={storageKey} storageKey={storageKey} platform={platform} />
    : <Text accessibilityLiveRegion="polite" className={cn('flex-1 p-6', ui.body)}>{scopeError || 'Carregando contexto financeiro…'}</Text>;
}

function Summary({ form, platform }: { form: ReturnType<typeof useQuickEntries>; platform: 'web' | 'mobile' }) {
  const { width } = useWindowDimensions();
  const stacked = platform === 'mobile' && width < 360;
  const { shouldHideValues } = useValueVisibility();
  const summary = summarizeQuickEntries(form.previews.values());
  const accounts = form.options?.banks.filter(bank => summary.accounts.has(bank.id)) ?? [];
  const total = form.rows.length;
  const pending = form.rows.filter(row => !row.saved && (row.pending || row.error || form.previews.get(row.id)?.issue)).length;
  const saved = form.rows.filter(row => row.saved).length;
  const metrics = [
    { label: 'Ganhos', value: summary.gains, tone: ui.incomeText, icon: ArrowUpIcon, iconTone: 'text-emerald-500' },
    { label: 'Despesas', value: summary.expenses, tone: ui.expenseText, icon: ArrowDownIcon, iconTone: 'text-rose-500' },
    { label: 'Transferências e depósitos', value: summary.transfers, tone: ui.heading },
    { label: 'Impacto no saldo das contas', value: summary.impact,
      tone: summary.impact > 0 ? ui.incomeText : summary.impact < 0 ? ui.expenseText : ui.heading },
  ];
  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1 px-2">
        <Heading size="lg" className="text-lg uppercase tracking-widest">Resumo da lista</Heading>
        <Text accessibilityLiveRegion="polite" className={cn('text-sm', pending ? ui.warningText : ui.helper)}>
          {total} {total === 1 ? 'lançamento' : 'lançamentos'} · {pending} {pending === 1 ? 'pendência' : 'pendências'}{saved ? ` · ${saved} registrados` : ''}
        </Text>
      </View>
      {[metrics.slice(0, 2), metrics.slice(2)].map((row, index) => (
        <View key={`summary-row-${index}`} className={cn('gap-3', stacked ? 'flex-col' : 'flex-row')}>
          {row.map(item => (
            <View key={item.label} accessibilityLiveRegion="polite" className={cn('min-h-24 min-w-0 flex-1 rounded-section px-4 py-3', ui.surface)}>
              <View className="flex-1 justify-between gap-3">
                <View className="flex-row items-center justify-between gap-2">
                  <Text numberOfLines={platform === 'mobile' ? 3 : 2} className={cn('min-w-0 flex-1 text-xs uppercase tracking-wide', ui.helper)}>{item.label}</Text>
                  {item.icon && <Icon as={item.icon} size="sm" className={item.iconTone} />}
                </View>
                <Heading size="md" className={cn('tabular-nums', item.tone)}>
                  {shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formatCents(item.value)}
                </Heading>
              </View>
            </View>
          ))}
        </View>
      ))}
      {accounts.length > 0 && (
        <View className={cn('min-h-24 flex-row items-center justify-between gap-3 rounded-section px-4 py-3', ui.surface)}>
          <View className="min-w-0 flex-1 gap-1">
            <Text className={cn('text-xs uppercase tracking-wide', ui.helper)}>{accounts.length === 1 ? 'Conta envolvida' : 'Contas envolvidas'}</Text>
            <Text numberOfLines={2} className={cn('text-sm', ui.body)}>{accounts.map(item => item.name).join(', ')}</Text>
          </View>
          <View className="items-end gap-1">
            <Text className={cn('text-xs uppercase tracking-wide', ui.helper)}>Movimentações</Text>
            <Heading size="md" className={ui.heading}>{total}</Heading>
          </View>
        </View>
      )}
    </View>
  );
}

type RegisteredTimelineTone = {
  accentColor: string;
  iconGradient: readonly [string, string];
  cardGradient: readonly [string, string];
  dotClassName: string;
  lineClassName: string;
  iconSurfaceClassName: string;
};

function getRegisteredTimelineTone(type: QuickEntryType, isDarkMode: boolean): RegisteredTimelineTone {
  const isGain = type === 'gain';
  const isGainCycle = type === 'gain-cycle';
  const isExpenseCycle = type === 'expense-cycle';
  const regularGradient = isGain ? LUMUS_FINANCIAL_GRADIENTS.positive : LUMUS_FINANCIAL_GRADIENTS.negative;
  const colors = type === 'withdrawal' || type === 'withdrawal-to-cash' ? LUMUS_CASH_RESCUE_TONE
    : type === 'deposit' ? LUMUS_CASH_DEPOSIT_TONE
      : type === 'transfer' ? LUMUS_BANK_TRANSFER_TONE
        : type === 'credit-payment' ? LUMUS_CREDIT_MOVEMENT_TONE
          : type === 'adjustment' ? LUMUS_BALANCE_ADJUSTMENT_TONE
            : type === 'investment-deposit' ? LUMUS_INVESTMENT_MOVEMENT_TONES.deposit
              : type === 'investment-redemption' ? LUMUS_INVESTMENT_MOVEMENT_TONES.redemption
                : type === 'investment-distribution' ? LUMUS_INVESTMENT_MOVEMENT_TONES.distribution
                  : type === 'investment-valuation' ? LUMUS_INVESTMENT_MOVEMENT_TONES.balanceUpdate
                    : isGainCycle ? getLumusMandatoryMovementTone('gain', isDarkMode)
                      : isExpenseCycle ? getLumusMandatoryMovementTone('expense', isDarkMode)
                        : { accentColor: regularGradient[1], iconGradient: regularGradient, cardGradient: regularGradient };
  const dotClassName = type === 'withdrawal' || type === 'withdrawal-to-cash' ? 'bg-cyan-500'
    : type === 'deposit' ? 'bg-sky-700 dark:bg-sky-400'
      : type === 'transfer' ? 'bg-amber-500'
        : type === 'credit-payment' ? 'bg-pink-600'
          : type === 'adjustment' ? 'bg-orange-800'
            : type.startsWith('investment-') ? 'bg-pink-500'
              : isGainCycle ? 'bg-lime-700 dark:bg-lime-400'
                : isExpenseCycle ? 'bg-rose-700 dark:bg-rose-300'
                  : isGain ? 'bg-emerald-500' : 'bg-red-500';
  const lineClassName = type === 'withdrawal' || type === 'withdrawal-to-cash' ? 'bg-cyan-500/30'
    : type === 'deposit' ? 'bg-sky-500/30 dark:bg-sky-400/30'
      : type === 'transfer' ? 'bg-amber-500/30'
        : type === 'credit-payment' || type.startsWith('investment-') ? 'bg-pink-500/30'
          : type === 'adjustment' ? 'bg-orange-800/30'
            : isGainCycle ? 'bg-lime-700/30 dark:bg-lime-400/30'
              : isExpenseCycle ? 'bg-rose-700/30 dark:bg-rose-300/30'
                : isGain ? 'bg-emerald-500/30' : 'bg-red-500/30';
  const iconSurfaceClassName = type === 'withdrawal' || type === 'withdrawal-to-cash' ? 'bg-cyan-700'
    : type === 'deposit' ? 'bg-sky-800'
      : type === 'transfer' ? 'bg-amber-800'
        : type === 'credit-payment' ? 'bg-pink-800'
          : type === 'adjustment' ? 'bg-orange-800'
            : type.startsWith('investment-') ? 'bg-pink-600'
              : isGainCycle ? 'bg-lime-900'
                : isExpenseCycle ? 'bg-rose-900'
                  : isGain ? 'bg-emerald-800' : 'bg-red-900';
  return { ...colors, dotClassName, lineClassName, iconSurfaceClassName };
}

function getRegisteredMovementIcon(type: QuickEntryType, category?: { iconFamily?: string | null; iconName?: string | null; iconStyle?: string | null }): TagIconSelection {
  if (category?.iconName) return { iconFamily: category.iconFamily, iconName: category.iconName, iconStyle: category.iconStyle };
  if (type === 'adjustment') return { iconFamily: 'ionicons', iconName: 'options-outline' };
  if (type === 'investment-valuation') return { iconFamily: 'ionicons', iconName: 'sync-outline' };
  if (type === 'withdrawal' || type === 'withdrawal-to-cash') return { iconFamily: 'ionicons', iconName: 'cash-outline' };
  if (type === 'deposit') return { iconFamily: 'ionicons', iconName: 'arrow-up-circle-outline' };
  if (type === 'credit-payment') return { iconFamily: 'ionicons', iconName: 'card-outline' };
  if (type === 'transfer') return { iconFamily: 'ionicons', iconName: 'swap-horizontal-outline' };
  if (type === 'investment-deposit') return { iconFamily: 'ionicons', iconName: 'arrow-up-circle-outline' };
  if (type === 'investment-redemption' || type === 'investment-distribution') return { iconFamily: 'ionicons', iconName: 'arrow-down-circle-outline' };
  if (type === 'expense-cycle' || type === 'gain-cycle') return { iconFamily: 'ionicons', iconName: 'shield-checkmark-outline' };
  return { iconFamily: 'ionicons', iconName: type === 'gain' ? 'trending-up-outline' : 'trending-down-outline' };
}

function RegisteredTimelineItem({ row, index, total, expanded, platform, isDarkMode, options, form, onToggle, onClose }: {
  row: QuickRow;
  index: number;
  total: number;
  expanded: boolean;
  platform: 'web' | 'mobile';
  isDarkMode: boolean;
  options: QuickOptions;
  form: ReturnType<typeof useQuickEntries>;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { shouldHideValues } = useValueVisibility();
  const narrow = useCompactRegisteredMovement();
  const isGain = row.type === 'gain' || row.type === 'gain-cycle' || row.type === 'investment-redemption' || row.type === 'investment-distribution';
  const isExpense = row.type === 'expense' || row.type === 'expense-cycle' || row.type === 'withdrawal' || row.type === 'withdrawal-to-cash' || row.type === 'credit-payment' || row.type === 'investment-deposit';
  const tone = getRegisteredTimelineTone(row.type, isDarkMode);
  const sourceBank = options.banks.find(bank => bank.id === row.accountId);
  const destinationBank = options.banks.find(bank => bank.id === row.destinationId);
  const source = row.accountId === QUICK_CASH_ID ? 'Dinheiro sem conta' : sourceBank?.name;
  const destination = destinationBank?.name;
  const template = options.templates.find(item => item.id === row.itemId);
  const creditPurchase = row.type === 'credit-payment' ? options.creditPurchases.find(item => item.id === row.itemId) : undefined;
  const creditPurchaseBank = creditPurchase && options.banks.find(bank => bank.id === creditPurchase.accountId);
  const investment = row.type.startsWith('investment-') ? options.investments.find(item => item.id === row.itemId) : undefined;
  const categoryId = template?.categoryId ?? row.category;
  const category = [...options.categories.expense, ...options.categories.gain]
    .find(item => item.id === categoryId || item.categoryId === categoryId);
  const movementIcon = getRegisteredMovementIcon(row.type, category);
  const typeLabel = QUICK_ENTRY_TYPES[row.type].label;
  const categoryLabel = category?.name ?? (categoryId ? 'Categoria não disponível' : 'Sem categoria associada');
  const subtitle = row.type === 'withdrawal' || row.type === 'withdrawal-to-cash'
    ? `Saque do banco ${source ?? 'selecionado'}`
    : row.type === 'deposit'
      ? `Depósito de dinheiro para ${destination ?? 'banco de destino'}`
      : row.type === 'transfer'
        ? `Transferência para ${destination ?? 'banco de destino'}`
        : row.type === 'credit-payment'
          ? 'Liquidação da compra no crédito'
          : row.type === 'adjustment'
            ? 'Saldo conferido'
            : row.type === 'investment-redemption' || row.type === 'investment-distribution'
              ? `${row.type === 'investment-distribution' ? 'Proventos de' : 'Resgate de'} ${investment?.name ?? 'investimento'}`
              : row.type === 'investment-deposit'
                ? `Aporte em ${investment?.name ?? 'investimento'}`
                : row.type === 'investment-valuation'
                  ? `Atualização de ${investment?.name ?? 'investimento'}`
                  : row.type === 'expense-cycle' || row.type === 'gain-cycle'
                    ? `${row.type === 'gain-cycle' ? 'Recebimento' : 'Pagamento'} obrigatório concluído`
                    : row.accountId === QUICK_CASH_ID ? 'Movimentação em dinheiro' : typeLabel;
  const summary = row.type === 'withdrawal' || row.type === 'withdrawal-to-cash'
    ? `Este registro representa um saque em dinheiro vindo do banco ${source ?? 'selecionado'}.`
    : row.type === 'transfer'
      ? `Transferência registrada de ${source ?? 'banco de origem'} para ${destination ?? 'banco de destino'}.`
      : row.type === 'deposit'
        ? `Depósito em dinheiro registrado para ${destination ?? 'banco de destino'}.`
        : row.type === 'credit-payment'
          ? `Pagamento da compra no crédito debitado do banco ${source ?? 'selecionado'}.`
          : row.type === 'expense-cycle' || row.type === 'gain-cycle'
            ? `${typeLabel} registrado para o compromisso ${template?.name ?? row.name}.`
            : `${typeLabel} registrado${source ? ` na conta ${source}` : ''}.`;
  const metadata = [
    { label: 'Tipo', value: typeLabel },
    { label: 'Data', value: displayQuickDate(row.date) },
    ...(row.type === 'transfer' || row.type === 'deposit'
      ? [
        { label: row.type === 'deposit' ? 'Conta de origem' : 'Banco de origem', value: source ?? 'Sem conta vinculada' },
        { label: 'Banco de destino', value: destination ?? 'Sem conta vinculada' },
      ]
      : source ? [{ label: row.type === 'withdrawal' ? 'Banco de origem' : row.type === 'credit-payment' ? 'Banco de pagamento' : 'Banco', value: source }] : []),
    ...(['expense', 'gain', 'expense-cycle', 'gain-cycle'].includes(row.type)
      ? [{ label: 'Categoria', value: categoryLabel }]
      : []),
    ...(creditPurchase ? [{ label: 'Compra no crédito', value: creditPurchase.name }] : []),
    ...(creditPurchaseBank ? [{ label: 'Conta da compra', value: creditPurchaseBank.name }] : []),
    ...(investment ? [{ label: 'Investimento', value: investment.name }] : []),
    ...(template?.installmentTotal
      ? [{ label: 'Parcelas registradas', value: `${row.installments} de ${template.installmentTotal}` }]
      : []),
    ...(row.type === 'adjustment' && row.amount ? [{ label: 'Saldo informado', value: shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : row.amount }] : []),
    ...(row.fees ? [{ label: 'Taxas', value: shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : row.fees }] : []),
    ...(row.payment ? [{ label: 'Modalidade do pagamento', value: row.payment === 'credit' ? 'Crédito' : 'Débito' }] : []),
    ...(row.gainFormat ? [{ label: 'Formato do ganho', value: row.gainFormat === 'Variable' ? 'Renda variável' : 'Pagamento externo' }] : []),
  ];
  const amountPrefix = isGain ? '+' : isExpense ? '-' : '';
  const amountTone = row.type === 'withdrawal' || row.type === 'withdrawal-to-cash' ? 'text-cyan-500'
    : row.type === 'deposit' ? 'text-emerald-500'
      : row.type === 'transfer' ? 'text-amber-500'
        : isGain ? ui.incomeText : isExpense ? ui.expenseText : ui.heading;
  const formattedAmount = row.amount ? `${amountPrefix}${row.amount}` : '';
  const compact = narrow || formattedAmount.length > 17;

  const detail = expanded ? (
    <RegisteredMovementDetailCard colors={[tone.cardGradient[0], tone.accentColor, tone.cardGradient[1]]}>
    <View className="gap-3">
      <View className={platform === 'mobile' ? (compact ? 'gap-3' : 'flex-row items-start justify-between gap-4') : undefined}>
        <View className={platform === 'mobile' ? (compact ? 'min-w-0' : 'min-w-0 flex-1') : undefined}>
          <Text className={movementUi.detailLabel}>RESUMO</Text>
          <Text className={movementUi.detailText}>{summary}</Text>
        </View>
        {platform === 'mobile' && !!formattedAmount && <View className={compact ? 'items-start' : 'shrink-0 items-end'}>
          <Text className={movementUi.detailLabel}>VALOR</Text>
          <Heading size="sm" className="text-white">{shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formattedAmount}</Heading>
        </View>}
      </View>
      <View className={platform === 'mobile' ? cn('gap-3', compact ? 'flex-col' : 'flex-row flex-wrap') : movementUi.detailGrid}>
        {metadata.map(item => <View key={item.label} className={platform === 'mobile' ? (compact ? 'w-full min-w-0' : 'w-5/12 min-w-0') : movementUi.detailItem}>
          <Text className={movementUi.detailLabel}>{item.label}</Text>
          <Text className={movementUi.detailText}>{item.value}</Text>
        </View>)}
      </View>
      {row.explanation.trim() && <View className={movementUi.detailSection}>
        <Text className={movementUi.detailLabel}>OBSERVAÇÃO</Text>
        <Text className={movementUi.detailText}>{row.explanation.trim()}</Text>
      </View>}
      {platform === 'mobile' ? <View className="flex-row flex-wrap items-center gap-4 pt-0.5">
        <RegisteredNativeMovementAction icon={CopyIcon} label="Duplicar" accessibilityLabel={`Duplicar lançamento registrado ${index + 1}`}
          disabled={form.busy || !form.accounts.canWrite || form.rows.length >= QUICK_ROW_LIMIT}
          onPress={() => { form.add(row.type, row); onClose(); }} />
        <RegisteredNativeMovementAction icon={TrashIcon} label="Remover" accessibilityLabel={`Remover lançamento da lista ${index + 1}`}
          disabled={form.busy} onPress={() => { form.remove(row.id); if (total === 1) onClose(); }} />
      </View> : <View className={movementUi.detailActions}>
        <Pressable accessibilityRole="button" className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
          disabled={form.busy || !form.accounts.canWrite || form.rows.length >= QUICK_ROW_LIMIT}
          accessibilityLabel={`Duplicar lançamento registrado ${index + 1}`}
          onPress={() => { form.add(row.type, row); onClose(); }}>
          <Icon as={CopyIcon} size="sm" className="text-white" />
          <Text className="text-xs font-semibold text-white">Duplicar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
          disabled={form.busy} accessibilityLabel={`Remover lançamento da lista ${index + 1}`}
          onPress={() => { form.remove(row.id); if (total === 1) onClose(); }}>
          <Icon as={TrashIcon} size="sm" className="text-white" />
          <Text className="text-xs font-semibold text-white">Remover</Text>
        </Pressable>
      </View>}
    </View>
  </RegisteredMovementDetailCard>
  ) : null;

  if (platform === 'mobile') return (
    <RegisteredNativeTimelineItem title={row.name || typeLabel} subtitle={subtitle}
      amount={formattedAmount ? (shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formattedAmount) : ''}
      date={displayQuickDate(row.date).slice(0, 5)} icon={movementIcon} colors={tone.iconGradient}
      dotClassName={tone.dotClassName} lineClassName={tone.lineClassName} amountClassName={amountTone}
      expanded={expanded} last={index === total - 1} onToggle={onToggle}>
      {detail}
    </RegisteredNativeTimelineItem>
  );

  return (
    <View className={movementUi.timelineRow}>
      <View className={movementUi.timelineRail}>
        <View className={cn(movementUi.timelineDotRecent, tone.dotClassName)} />
        {index < total - 1 && <View className={cn(movementUi.timelineLine, tone.lineClassName)} />}
      </View>
      <View className={movementUi.timelineBody}>
        <Pressable onPress={onToggle} accessibilityRole="button"
          accessibilityLabel={`${expanded ? 'Recolher' : 'Expandir'} detalhes de ${row.name || typeLabel}`}
          accessibilityState={{ expanded }}
          className={cn(movementUi.movementHeader,
            'cursor-pointer rounded-2xl py-1 focus-visible:ring-2 focus-visible:ring-lumus-focus')}>
          <View className={movementUi.movementIdentity}>
            <View className={cn(movementUi.movementIcon, 'shrink-0 border border-white/10', tone.iconSurfaceClassName)}>
              <TagIcon {...movementIcon} size={18} color="white" />
            </View>
            <View className={movementUi.movementCopy}>
              <Text numberOfLines={1} className={cn(movementUi.movementName, ui.heading)}>{row.name || typeLabel}</Text>
              <Text numberOfLines={1} className={cn(movementUi.movementSubtitle, ui.helper)}>{subtitle}</Text>
            </View>
          </View>
          <View className={movementUi.movementAmount}>
            {!!formattedAmount && <Text className={cn(movementUi.amount, 'tabular-nums', amountTone)}>
              {shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formattedAmount}
            </Text>}
            <View className={movementUi.movementDate}>
              <Icon as={CalendarDaysIcon} size="xs" className={isDarkMode ? 'text-slate-500' : 'text-slate-400'} />
              <Text className={cn(movementUi.dateText, ui.helper)}>{displayQuickDate(row.date).slice(0, 5)}</Text>
              <Icon as={expanded ? ChevronUpIcon : ChevronDownIcon} size="sm" className={isDarkMode ? 'text-slate-400' : 'text-slate-500'} />
            </View>
          </View>
        </Pressable>
        {detail}
      </View>
    </View>
  );
}

export function RegisteredEntriesDrawer({ open, onClose, platform, rows, options, form }: {
  open: boolean;
  onClose: () => void;
  platform: 'web' | 'mobile';
  rows: QuickRow[];
  options: QuickOptions;
  form: ReturnType<typeof useQuickEntries>;
}) {
  const web = platform === 'web';
  const { isDarkMode } = useAppTheme();
  const [expandedRowId, setExpandedRowId] = React.useState<string | null>(null);
  React.useEffect(() => { if (!open) setExpandedRowId(null); }, [open]);
  const timeline = <View className={cn(movementUi.timeline, 'pt-1')}>
    {rows.map((row, index) => (
      <RegisteredTimelineItem key={row.id} row={row} index={index} total={rows.length} platform={platform} isDarkMode={isDarkMode} options={options} form={form}
        expanded={expandedRowId === row.id} onToggle={() => setExpandedRowId(current => current === row.id ? null : row.id)} onClose={onClose} />
    ))}
  </View>;
  const clear = <Button action="primary" variant="link" className={web ? 'mt-auto mr-4 self-end rounded-control' : 'min-h-touch self-end rounded-control px-2'}
    onPress={() => { form.clearSaved(); onClose(); }} isDisabled={form.busy}>
    <ButtonText className={ui.body}>Limpar registros</ButtonText>
  </Button>;
  if (!web) return (
    <Actionsheet isOpen={open} onClose={onClose} snapPoints={LUMUS_SELECTOR_SNAP_POINTS}>
      <ActionsheetBackdrop />
      <ActionsheetContent className={isDarkMode ? 'bg-slate-950' : 'bg-white'} accessibilityLabel="Lançamentos registrados">
        <ActionsheetDragIndicatorWrapper><ActionsheetDragIndicator /></ActionsheetDragIndicatorWrapper>
        <View className="w-full flex-row items-center gap-3 px-4 pb-3 pt-6">
          <Heading size="lg" className={cn('min-w-0 flex-1', ui.heading)}>Lançamentos registrados</Heading>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar lançamentos registrados" onPress={onClose} className={ui.iconButton}>
            <Icon as={CloseIcon} size="sm" className={ui.helper} />
          </Pressable>
        </View>
        <ActionsheetScrollView className="w-full flex-1" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 12 }}>
          <View className="w-full px-4">{timeline}</View>
        </ActionsheetScrollView>
        <View className="w-full items-end px-4 pb-3 pt-2">{clear}</View>
      </ActionsheetContent>
    </Actionsheet>
  );
  return (
    <Drawer isOpen={open} onClose={onClose} anchor="right" size="full">
      <DrawerBackdrop />
      <DrawerContent inset accessibilityLabel="Lançamentos registrados"
        className={cn(ui.modal, 'flex-col overflow-hidden p-0 w-auto sm:w-2/3 md:w-3/5 md:max-w-lg')}>
        <SafeAreaView edges={['top', 'bottom']} className="min-h-0 flex-1 gap-4 p-5 sm:p-6">
          <View className="min-h-0 flex-1 gap-4">
            <DrawerHeader className="min-h-touch items-center gap-3 px-5 py-5">
              <Heading size="lg" className={cn('min-w-0 flex-1 text-base sm:text-lg', ui.heading)}>Lançamentos registrados</Heading>
              <DrawerCloseButton className="rounded-full" accessibilityLabel="Fechar lançamentos registrados" onPress={onClose}>
                <Icon as={CloseIcon} size="sm" className={ui.helper} />
              </DrawerCloseButton>
            </DrawerHeader>
            <DrawerBody className="my-0 min-h-0 flex-1" contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 12 }}>
              {timeline}
            </DrawerBody>
            {clear}
          </View>
        </SafeAreaView>
      </DrawerContent>
    </Drawer>
  );
}

function QuickWorkspace({ storageKey, platform }: { storageKey: string; platform: 'web' | 'mobile' }) {
  const form = useQuickEntries(storageKey);
  const mobile = platform === 'mobile';
  const [kind, setKind] = React.useState<QuickEntryType>('expense');
  const [registeredDrawerOpen, setRegisteredDrawerOpen] = React.useState(false);
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrolledToRow = React.useRef<string | null>(null);
  const sheetOffset = React.useRef(0);
  const { options, rows, busy, processing } = form;
  const registeredRows = rows.filter(row => row.saved);
  const editableRows = rows.filter(row => !row.saved);
  const activeType = options?.types.includes(kind) ? kind : options?.types[0];
  const canAdd = !!activeType && form.accounts.canWrite && form.ready && !busy && rows.length < QUICK_ROW_LIMIT;
  const editable = rows.filter(row => !row.saved && !row.pending);
  const failed = editable.filter(row => !!row.error).length;
  const drafts = editable.length - failed;
  const unknown = rows.filter(row => row.pending).length;
  const invalidDraft = editable.some(row => !row.error && !form.previews.get(row.id)?.preview);
  const saveDisabled = !drafts || invalidDraft || !!form.storageError || busy || !form.accounts.canWrite || form.loading || form.adjustmentLoading;
  const retryDisabled = !(failed || unknown) || !!form.storageError || busy || !form.accounts.canWrite || form.loading || form.adjustmentLoading;

  return (
    <QuickFieldProvider>
      <View className="min-h-0 flex-1">
        <ScrollView ref={scroll} className="flex-1" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          contentContainerStyle={mobile ? { paddingBottom: 32 } : undefined}>
          {!mobile && <QuickEntriesHero />}
          <View className={cn('relative w-full', !mobile && '-mt-16 rounded-t-sheet', ui.surfaceFill)}
            onLayout={event => { sheetOffset.current = event.nativeEvent.layout.y; }}>
            <View testID="quick-entries-content-frame" className={cn('mx-auto w-full max-w-content gap-4', mobile ? 'px-6 pt-6' : 'px-4 pb-5 pt-3 lg:px-8 lg:pt-5')}>
              <Summary form={form} platform={platform} />
              {form.storageError && <View className={cn('gap-2 rounded-card p-3', ui.surfaceMuted)}>
                <Text accessibilityRole="alert" className={cn('text-sm', ui.errorText)}>{form.storageError}</Text>
                <Button action="default" variant="outline" onPress={form.restore} className="self-start" isDisabled={busy}>
                  <ButtonText className={ui.body}>Reabrir rascunho salvo</ButtonText>
                </Button>
              </View>}
              {(form.error || failed > 0 || unknown > 0 || busy) && <View className="flex-row flex-wrap items-center gap-2">
                {form.error && <Text accessibilityRole="alert" className={cn('text-sm', ui.warningText)}>{form.error}</Text>}
                {busy && <Text accessibilityLiveRegion="polite" className={cn('text-sm', ui.body)}>
                  {processing ? `Processando ${processing.done + 1} de ${processing.total}` : 'Registrando lista…'}
                </Text>}
                {!busy && !!unknown && <Text accessibilityLiveRegion="polite" className={cn('text-sm', ui.warningText)}>Confira o resultado do envio anterior.</Text>}
                {(form.error || failed > 0) && <Button action="default" variant="outline" isDisabled={busy} onPress={() => {
                  form.refresh();
                  void form.accounts.reload();
                }}><ButtonText className={ui.body}>Atualizar dados</ButtonText></Button>}
                {!!(failed || unknown) && <Button action="default" variant="outline" isDisabled={retryDisabled}
                  onPress={() => void form.submit(true)}>
                  <ButtonText className={ui.body}>{unknown ? 'Conferir envio pendente' : `Tentar novamente (${failed})`}</ButtonText>
                </Button>}
              </View>}
              {!form.ready && !form.storageError && <ActivityIndicator accessibilityLabel="Carregando o rascunho" />}
              {form.ready && form.loading && <Text accessibilityLiveRegion="polite" className={cn('text-sm', ui.helper)}>Carregando contas e opções de lançamento…</Text>}
              {form.ready && options && (
                <>
                  <View className={cn(ui.cardBordered, 'w-full rounded-card bg-transparent p-3', mobile ? 'flex-col gap-3' : 'flex-row flex-wrap items-end gap-2')}>
                    <View className={mobile ? "w-full min-w-0" : "min-w-40 flex-1"}>
                      <QuickSelect label="Tipo de lançamento" value={activeType ?? ''} disabled={busy || !activeType}
                        maxDropdownHeight={360}
                        onChange={value => setKind(value as QuickEntryType)}
                        options={options.types.map(value => ({ value, label: QUICK_ENTRY_TYPES[value].label }))} />
                    </View>
                    <View className={cn("gap-2", mobile ? "w-full flex-col" : "ml-auto flex-row items-center")}>
                      <Button isDisabled={!canAdd} className={cn("h-control min-h-control px-4", mobile ? "w-full" : "shrink-0")}
                        onPress={() => activeType && form.add(activeType)}>
                        <ButtonText>Adicionar</ButtonText>
                      </Button>
                      {registeredRows.length > 0 && <Button action="primary" isDisabled={busy}
                        className={cn("h-control min-h-control px-4", mobile ? "w-full" : "shrink-0")} onPress={() => setRegisteredDrawerOpen(true)}
                        accessibilityLabel={`Ver ${registeredRows.length} registros concluídos`}>
                        <ButtonText>Ver registros ({registeredRows.length})</ButtonText>
                      </Button>}
                    </View>
                  </View>
                  {rows.length >= QUICK_ROW_LIMIT && <Text className={cn('text-sm', ui.warningText)}>A lista chegou a {QUICK_ROW_LIMIT} lançamentos. Remova lançamentos ou limpe os registrados para abrir espaço.</Text>}
                  {!form.accounts.active.complete && (
                    <View className="flex-row flex-wrap items-center gap-2">
                      {!form.accounts.active.complete && form.accounts.active.loaded && <Button action="default" variant="outline" size="sm"
                        isDisabled={busy || form.accounts.active.loading} onPress={() => void form.accounts.load('active', true)}>
                        <ButtonText className={ui.body}>Carregar mais contas</ButtonText>
                      </Button>}
                    </View>
                  )}
                  {editableRows.map((row, index) => (
                    <View key={row.id} onLayout={event => {
                      if (platform === 'web' || form.newRowId !== row.id || scrolledToRow.current === row.id) return;
                      scrolledToRow.current = row.id;
                      scroll.current?.scrollTo({ y: Math.max(0, sheetOffset.current + event.nativeEvent.layout.y - 8) });
                    }}>
                      <EntryRow form={form} options={options} row={row} index={index} compact={platform === 'mobile'} />
                    </View>
                  ))}
                  {!!drafts && <Button isDisabled={saveDisabled} onPress={() => void form.submit(false)} className={cn('mt-2 w-full', ui.primaryButton)}>
                    <ButtonIcon as={CheckIcon} className="text-white web:group-hover/button:opacity-80" />
                    <ButtonText className={ui.primaryButtonText}>Registrar lista ({drafts})</ButtonText>
                  </Button>}
                </>
              )}
            </View>
          </View>
        </ScrollView>
        {options && <RegisteredEntriesDrawer open={registeredDrawerOpen} onClose={() => setRegisteredDrawerOpen(false)}
          platform={platform} rows={registeredRows} options={options} form={form} />}
      </View>
    </QuickFieldProvider>
  );
}
