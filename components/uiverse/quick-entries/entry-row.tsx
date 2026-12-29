import React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import {
  Accordion,
  AccordionContent,
  AccordionHeader,
  AccordionIcon,
  AccordionItem,
  AccordionTitleText,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button';
import { ChevronDownIcon, ChevronUpIcon, CopyIcon, EditIcon, TrashIcon } from '@/components/ui/icon';
import { Modal, ModalBackdrop, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import BankBalanceAttachedPanel from '@/components/uiverse/banks/bank-balance-attached-panel';
import InfoCard from '@/components/uiverse/shared/info-card';
import { EXPENSE_PAYMENT_METHOD_OPTIONS, GAIN_PAYMENT_FORMAT_OPTIONS, PaymentChoiceCard } from '@/components/uiverse/transactions/payment-choice-card';
import { PAYMENT_CHOICE_CLASS_NAMES } from '@/design-system/transactions';
import { LUMUS_CLASS_NAMES as ui, LUMUS_FORM_CLASS_NAMES } from '@/design-system/tokens';
import { getCycleKeyFromDate } from '@/utils/mandatoryExpenses';
import { cn } from '@/lib/utils';
import { canUseRecordPermission } from '@/domain/banks';
import { civilDate, mandatoryAmount } from '@/domain/mandatory';
import { formatCents, reaisToCents, validCents } from '@/domain/money';
import { isCycleEntry, isInvestmentEntry, isRegularEntry, isTransferEntry, needsQuickReference, QUICK_CASH_ID,
  QUICK_ENTRY_TYPES, QUICK_ROW_LIMIT, quickBanks, quickCategories, quickMovementType, type QuickFields, type QuickOptions,
  type QuickRow } from '@/domain/quickEntries';
import { isIncomeOrExpenseTotal } from '@/domain/movements';
import { useValueVisibility } from '@/contexts/ValueVisibilityContext';
import { quickError, type useQuickEntries } from '@/hooks/useQuickEntries';
import { QuickFieldProvider, QuickSelect, QuickText, QuickTextarea } from './fields';
import { QuickBankField, QuickCategoryField, QuickDateField } from './selection-fields';
import QuickCommitmentSelector from './commitment-selector';

const mapLabels = (items: readonly { id: string; name: string }[]) => items.map(item => ({ value: item.id, label: item.name }));
const mapBanks = (items: readonly { id: string; name: string; institutionKey: string; institutionName: string; colorHex: string | null }[]) =>
  items.map(item => ({ id: item.id, name: item.name, iconKey: item.institutionKey, colorHex: item.colorHex, description: item.institutionName }));
const references = [{ value: 'included', label: 'Já estava no saldo' }, { value: 'after', label: 'Ocorreu depois' }];
const fieldOnlyIssues = new Set([
  'banks/invalid-money', 'movements/invalid-account', 'movements/invalid-adjustment', 'movements/invalid-amount',
  'movements/invalid-category', 'movements/invalid-credit-purchase', 'movements/invalid-date', 'movements/invalid-name',
  'mandatory/cycle-already-confirmed', 'mandatory/invalid-installments', 'movements/reference-confirmation-required',
  'quick/destination', 'quick/investment', 'quick/template',
]);

export function displayQuickDate(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('/') : date;
}
export function editQuickDate(input: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const digits = input.replace(/\D/g, '').slice(0, 8);
  if (digits.length === 8) return `${digits.slice(4)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}
function formatQuickAmountInput(input: string, allowNegative = false) {
  const negative = allowNegative && input.trim().startsWith('-');
  const digits = input.replace(/\D/g, '');
  if (!digits) return negative ? '-' : '';
  const cents = Number.parseInt(digits, 10);
  return validCents(cents) ? formatCents(negative ? -cents : cents) : input;
}
function displayQuickAmount(value: string) {
  if (!value) return '';
  try { return formatCents(reaisToCents(value)); }
  catch { return value; }
}

type EntryProps = { row: QuickRow; index: number; form: ReturnType<typeof useQuickEntries>; options: QuickOptions; compact: boolean };

export function EntryRow({ row, index, form, options, compact }: EntryProps) {
  const { width } = useWindowDimensions();
  const narrow = width < 390;
  const stackHeader = compact || narrow;
  const [more, setMore] = React.useState(false);
  const [operationModalOpen, setOperationModalOpen] = React.useState(false);
  const [operationDraft, setOperationDraft] = React.useState<QuickRow['type']>(row.type);
  const { shouldHideValues } = useValueVisibility();
  const rowNumber = index + 1;
  const type = row.type;
  const regular = isRegularEntry(type), cycle = isCycleEntry(type), investment = isInvestmentEntry(type);
  const creditPayment = type === 'credit-payment';
  const transfer = isTransferEntry(type), adjustment = type === 'adjustment';
  const bankTransfer = type === 'transfer';
  const bankWithdrawal = type === 'withdrawal';
  const cashWithdrawal = type === 'withdrawal-to-cash';
  const editable = form.accounts.canWrite && !form.busy && !row.saved && !row.pending;
  const result = form.previews.get(row.id);
  const issue = result?.issue;
  const fieldValidationActive = form.checked || !!row.amount || issue === 'movements/reference-confirmation-required';
  const showInlineIssue = !!issue && (form.checked || !!row.amount || issue === 'movements/reference-confirmation-required') &&
    !fieldOnlyIssues.has(issue);
  const preview = result?.preview;
  const typeLabel = QUICK_ENTRY_TYPES[type].label;
  const processing = form.processing?.id === row.id;
  const status = row.saved ? 'Registrado' : processing ? 'Processando…' : row.pending ? 'Confirmação pendente'
    : row.error ? 'Falhou' : issue ? 'Pendente' : 'Pronto';
  const statusClass = row.saved ? ui.successText : row.error ? ui.errorText : issue || row.pending ? ui.warningText : ui.helper;
  const templates = options.templates.filter(item => item.type === quickMovementType(type));
  const template = cycle ? templates.find(item => item.id === row.itemId) : undefined;
  const position = investment ? options.investments.find(item => item.id === row.itemId) : undefined;
  const banks = quickBanks(options, type, template?.id);
  const purchase = creditPayment ? options.creditPurchases.find(item => item.id === row.itemId) : undefined;
  const purchaseBank = creditPayment ? options.banks.find(item => item.id === purchase?.accountId) : undefined;
  const creditPaymentBanks = purchaseBank ? banks.filter(item => item.scope.id === purchaseBank.scope.id) : [];
  const paymentBankId = row.accountId || purchase?.accountId || '';
  const bank = options.banks.find(item => item.id === (position?.bankId ?? (creditPayment ? paymentBankId : row.accountId)));
  const unavailablePurchaseIds = new Set(form.rows.filter(item => item.id !== row.id && item.type === 'credit-payment').map(item => item.itemId));
  const availableCreditPurchases = options.creditPurchases.filter(item => item.id === row.itemId || !unavailablePurchaseIds.has(item.id));
  const destination = options.banks.find(item => item.id === row.destinationId);
  const credit = template ? template.paymentMethod === 'credit' : regular && row.payment === 'credit';
  const chooseReference = !adjustment && type !== 'investment-valuation' && needsQuickReference(bank, row.date, credit);
  const chooseDestinationReference = transfer && needsQuickReference(destination, row.date);
  const hasInstallments = !!template && template.installmentTotal !== null;
  const rowCycleKey = React.useMemo(() => {
    try { return getCycleKeyFromDate(civilDate(row.date)); }
    catch { return null; }
  }, [row.date]);
  const remainingInstallments = template && template.installmentTotal !== null
    ? Math.max(0, template.installmentTotal - template.installmentsCompleted) : null;
  const installmentCount = Number(row.installments);
  const invalidInstallmentCount = hasInstallments && (!Number.isSafeInteger(installmentCount) || installmentCount < 1 ||
    installmentCount > (remainingInstallments ?? 0));
  const paymentAmountReady = React.useMemo(() => {
    if (!row.amount.trim()) return false;
    try { return reaisToCents(row.amount) > 0; }
    catch { return false; }
  }, [row.amount]);
  const canAdjust = !!template && options.extensions && Number(row.installments) === 1 &&
    canUseRecordPermission(options.workspace, template.id, `${template.type}-cycle-adjust`);
  const selectableBanks = mapBanks(banks);
  if (regular && options.extensions) selectableBanks.unshift({ id: QUICK_CASH_ID, name: 'Dinheiro sem conta', iconKey: 'outro-banco',
    colorHex: null, description: 'Registrar como dinheiro, sem atualizar uma conta bancária.' });
  const tags = regular ? quickCategories(options, quickMovementType(type), bank?.id ?? '') : [];
  const historical = regular ? form.history.filter(item => item.type === type && isIncomeOrExpenseTotal(item)) : [];
  const suggestions = [...new Set(historical.map(item => item.name))].filter(name => name !== row.name);
  const neighbor = (delta: number) => {
    const item = form.rows[index + delta];
    return !!item && !item.saved && !item.pending;
  };
  const field = (label: string, key: keyof QuickFields) => ({
    label, accessibilityLabel: `${label} do lançamento ${rowNumber}`, value: row[key], disabled: !editable,
    onChange: (value: string) => form.update(row.id, { [key]: value }),
  });
  let planned = '';
  let canAdvance = false;
  if (template) {
    try {
      const plannedCents = preview?.command.kind === 'cycle' ? preview.command.planned : mandatoryAmount(template, Number(row.installments));
      planned = formatCents(plannedCents);
      canAdvance = options.extensions && hasInstallments && !!template.lastMovementDate &&
        template.lastCycle === rowCycleKey;
    } catch { /* A prévia da linha informa o campo inválido. */ }
  }
  const reuse = (name: string) => {
    const past = historical.find(item => item.name === name);
    const account = !row.accountId && past?.bankId && banks.some(item => item.id === past.bankId) ? past.bankId : row.accountId;
    const tag = !row.category && past?.tagId ? quickCategories(options, quickMovementType(type), account)
      .find(item => item.id === past.tagId || item.categoryId === past.tagId) : undefined;
    form.update(row.id, { name, accountId: account, category: tag?.id ?? row.category,
      explanation: row.explanation || past?.explanation || '' });
  };

  const fieldsLayout = cn(compact ? 'gap-4' : 'gap-2 lg:flex-row lg:items-start');
  const amountValue = creditPayment ? purchase ? formatCents(purchase.amountCents) : ''
    : cycle && !canAdjust ? planned : displayQuickAmount(row.amount);
  return (
    <View className={cn(compact ? 'gap-4 px-3 py-4' : 'gap-3 px-3 py-3 lg:px-4', ui.card, row.saved && 'bg-slate-50 dark:bg-slate-900')}
      accessibilityLabel={`Lançamento ${rowNumber}`}>
      <View className={cn("gap-2", stackHeader ? "flex-col" : "flex-row flex-wrap items-center justify-between gap-x-3")}>
        <View className={cn("min-w-0 flex-row items-center gap-2", !stackHeader && "flex-1")}>
          <Text className={cn('w-6 shrink-0 text-center text-sm font-semibold', ui.helper)}>{rowNumber}</Text>
          <View className="min-w-0 flex-1">
            <Text numberOfLines={stackHeader ? 2 : 1} className={cn('text-sm font-bold', ui.heading)}>{row.saved || row.pending ? row.name || typeLabel : typeLabel}</Text>
            <Text accessibilityLiveRegion="polite" className={cn('text-xs font-semibold', statusClass)}>{status}</Text>
          </View>
        </View>
        {!row.pending && (
          <View className={cn("flex-row flex-wrap items-center", stackHeader && "self-end")}>
            {!row.saved && (
              <>
                <Button action="default" size="sm" className="w-touch px-0" isDisabled={!editable}
                  accessibilityLabel={`Alterar operação do lançamento ${rowNumber}`} onPress={() => {
                    setOperationDraft(row.type);
                    setOperationModalOpen(true);
                  }}>
                  <ButtonIcon as={EditIcon} className={ui.helper} />
                </Button>
                <Button action="default" size="sm" className="w-touch px-0" isDisabled={!editable || !neighbor(-1)}
                  accessibilityLabel={`Mover lançamento ${rowNumber} para cima`} onPress={() => form.reorder(row.id, -1)}>
                  <ButtonIcon as={ChevronUpIcon} className={ui.helper} />
                </Button>
                <Button action="default" size="sm" className="w-touch px-0" isDisabled={!editable || !neighbor(1)}
                  accessibilityLabel={`Mover lançamento ${rowNumber} para baixo`} onPress={() => form.reorder(row.id, 1)}>
                  <ButtonIcon as={ChevronDownIcon} className={ui.helper} />
                </Button>
              </>
            )}
            <Button action="default" size="sm" className="w-touch px-0" isDisabled={form.busy || form.rows.length >= QUICK_ROW_LIMIT}
              accessibilityLabel={`Duplicar lançamento ${rowNumber}`} onPress={() => form.add(type, row)}>
              <ButtonIcon as={CopyIcon} className={ui.helper} />
            </Button>
            <Button action="default" size="sm" className="w-touch px-0" isDisabled={form.busy}
              accessibilityLabel={`Remover lançamento ${rowNumber}`} onPress={() => form.remove(row.id)}>
              <ButtonIcon as={TrashIcon} className={ui.helper} />
            </Button>
          </View>
        )}
      </View>
      {row.saved || row.pending ? (
        <Text className={cn('text-sm', ui.body)}>{displayQuickDate(row.date)}{bank ? ` · ${bank.name}` : ''}{row.amount && !shouldHideValues ? ` · ${displayQuickAmount(row.amount)}` : ''}</Text>
      ) : (
        <>
          {cycle && <View className={fieldsLayout}>
            <QuickCommitmentSelector label="Compromisso" type={quickMovementType(type)} value={row.itemId}
              cycleKey={rowCycleKey} allowAdvance={options.extensions}
              disabled={!editable} invalid={fieldValidationActive && (issue === 'quick/template' || issue === 'mandatory/cycle-already-confirmed')} options={templates}
              onChange={value => form.update(row.id, { itemId: value, installments: '1', amount: '', advance: '',
                accountId: quickBanks(options, type, value).some(item => item.id === row.accountId) ? row.accountId : '' })} />
          </View>}
          <View className={fieldsLayout}>
            {!cycle && regular && <QuickText {...field('Nome', 'name')} suggestions={suggestions} onSuggestion={reuse} maxLength={100}
              placeholder="Ex. Mercado" autoFocus={form.newRowId === row.id} invalid={fieldValidationActive && issue === 'movements/invalid-name'} />}
            {creditPayment && <QuickSelect {...field('Compra no crédito', 'itemId')}
              options={availableCreditPurchases.map(item => ({ value: item.id, label: `${item.name} · ${displayQuickDate(item.date)}` }))}
              onChange={value => {
                const selected = options.creditPurchases.find(item => item.id === value);
                const linkedBank = options.banks.find(item => item.id === selected?.accountId);
                const selectedBanks = linkedBank ? banks.filter(item => item.scope.id === linkedBank.scope.id) : [];
                const currentBank = selectedBanks.find(item => item.id === row.accountId);
                const defaultBank = selectedBanks.find(item => item.id === selected?.accountId);
                form.update(row.id, { itemId: value, accountId: currentBank?.id ?? defaultBank?.id ?? '' });
              }}
              invalid={fieldValidationActive && issue === 'movements/invalid-credit-purchase'} />}
            {investment && <QuickSelect {...field('Investimento', 'itemId')} options={mapLabels(options.investments)}
              invalid={fieldValidationActive && issue === 'quick/investment'} />}
            <View className={narrow ? "w-full flex-col gap-4" : "flex-1 flex-row items-start gap-2"}>
              <QuickDateField stacked={narrow} label="Data" accessibilityLabel={`Data do lançamento ${rowNumber}`} value={displayQuickDate(row.date)} disabled={!editable}
                invalid={fieldValidationActive && issue === 'movements/invalid-date'}
                onChange={value => form.update(row.id, { date: editQuickDate(value), advance: '' })} />
              <QuickText stacked={narrow} {...field(adjustment ? 'Saldo real' : type === 'investment-redemption' ? 'Valor líquido' : type === 'investment-valuation' ? 'Valor atual' : 'Valor', 'amount')}
                inputMode={adjustment ? 'text' : 'decimal'} placeholder={planned || formatCents(0)} maxLength={24}
                value={amountValue}
                disabled={!editable || creditPayment || cycle && !canAdjust}
                autoFocus={!regular && form.newRowId === row.id}
                invalid={fieldValidationActive && ['banks/invalid-money', 'movements/invalid-amount', 'movements/invalid-adjustment'].includes(issue ?? '')}
                onChange={value => form.update(row.id, { amount: formatQuickAmountInput(value, adjustment) })} />
            </View>
          </View>
          <View className={fieldsLayout}>
            {creditPayment && <View className="min-w-0 flex-1">
              <QuickBankField {...field('Banco de pagamento', 'accountId')} value={paymentBankId}
                options={mapBanks(creditPaymentBanks)} attachedBalance disabled={!editable || !purchase}
                invalid={fieldValidationActive && issue === 'movements/invalid-account'}
                onChange={value => form.update(row.id, { accountId: value })} onEndReached={() => {
                  const page = form.accounts.active;
                  if (page.loaded && !page.complete && !page.loading) void form.accounts.load('active', true);
                }} />
              {!!bank && <BankBalanceAttachedPanel className="mx-2 px-2 md:mx-7 md:px-4">
                {typeof bank.balanceInCents === 'number' && <Text className={cn('text-center text-sm', ui.helper)}>
                  Saldo disponível no banco de pagamento: {formatCents(bank.balanceInCents)}
                </Text>}
                {form.accounts.active.loading && typeof bank.balanceInCents !== 'number' && <Text className={cn('text-center text-sm', ui.helper)}>
                  Carregando saldo do banco de pagamento…
                </Text>}
                {!form.accounts.active.loading && typeof bank.balanceInCents !== 'number' && <Text className={cn('text-center text-sm', ui.warningText)}>
                  Atualize os bancos para confirmar o saldo do pagamento.
                </Text>}
              </BankBalanceAttachedPanel>}
              {purchaseBank && <InfoCard className="mt-2" title="Conta original da compra"
                description={`${purchaseBank.name} · ${purchaseBank.institutionName}`} />}
            </View>}
            {!investment && !creditPayment && <View className="min-w-0 flex-1">
              <QuickBankField {...field(bankTransfer || cashWithdrawal || bankWithdrawal ? 'Banco de origem' : transfer ? 'Conta de origem' : 'Conta', 'accountId')} options={selectableBanks}
                attachedBalance={transfer || bankWithdrawal}
                invalid={fieldValidationActive && issue === 'movements/invalid-account'} onChange={value => {
                  const keep = tags.some(tag => tag.id === row.category) &&
                    quickCategories(options, quickMovementType(type), value).some(tag => tag.id === row.category);
                  form.update(row.id, { accountId: value, category: keep ? row.category : '' });
                }} onEndReached={() => {
                  const page = form.accounts.active;
                  if (page.loaded && !page.complete && !page.loading) void form.accounts.load('active', true);
                }} />
              {(transfer || bankWithdrawal) && !!row.accountId && <BankBalanceAttachedPanel className="mx-2 px-2 md:mx-7 md:px-4">
                {typeof bank?.balanceInCents === 'number' && <Text className={cn('text-center text-sm', ui.helper)}>
                  Saldo disponível {bankTransfer || cashWithdrawal || bankWithdrawal ? 'no banco' : 'na conta'} de origem: {formatCents(bank.balanceInCents)}
                </Text>}
                {form.accounts.active.loading && typeof bank?.balanceInCents !== 'number' && <Text className={cn('text-center text-sm', ui.helper)}>
                  Carregando saldo {bankTransfer || cashWithdrawal || bankWithdrawal ? 'do banco' : 'da conta'} de origem…
                </Text>}
                {!form.accounts.active.loading && typeof bank?.balanceInCents !== 'number' && <Text className={cn('text-center text-sm', ui.warningText)}>
                  Atualize os bancos para confirmar o saldo da origem.
                </Text>}
              </BankBalanceAttachedPanel>}
            </View>}
            {transfer && <View className="min-w-0 flex-1">
              <QuickBankField {...field(cashWithdrawal ? 'Conta em dinheiro' : bankTransfer ? 'Banco de destino' : 'Conta de destino', 'destinationId')}
                options={mapBanks(quickBanks(options, type, '', true).filter(item => item.id !== row.accountId))}
                attachedBalance
                placeholder={cashWithdrawal ? 'Selecione uma conta em dinheiro' : 'Selecione um banco'}
                emptyMessage={cashWithdrawal ? 'Cadastre uma conta do tipo Dinheiro para receber o saque.' : 'Nenhuma conta disponível.'}
                invalid={fieldValidationActive && issue === 'quick/destination'} onEndReached={() => {
                  const page = form.accounts.active;
                  if (page.loaded && !page.complete && !page.loading) void form.accounts.load('active', true);
                }} />
              {!!row.destinationId && <BankBalanceAttachedPanel className="mx-2 px-2 md:mx-7 md:px-4">
                {typeof destination?.balanceInCents === 'number' && <Text className={cn('text-center text-sm', ui.helper)}>
                  {cashWithdrawal ? 'Saldo em dinheiro disponível' : `Saldo disponível ${bankTransfer ? 'no banco' : 'na conta'} de destino`}: {formatCents(destination.balanceInCents)}
                </Text>}
                {form.accounts.active.loading && typeof destination?.balanceInCents !== 'number' && <Text className={cn('text-center text-sm', ui.helper)}>
                  {cashWithdrawal ? 'Carregando saldo em dinheiro…' : `Carregando saldo ${bankTransfer ? 'do banco' : 'da conta'} de destino…`}
                </Text>}
                {!form.accounts.active.loading && typeof destination?.balanceInCents !== 'number' && <Text className={cn('text-center text-sm', ui.warningText)}>
                  {cashWithdrawal ? 'Não foi possível confirmar o saldo em dinheiro.' : 'Não foi possível confirmar o saldo da conta.'}
                </Text>}
              </BankBalanceAttachedPanel>}
            </View>}
            {regular && <QuickCategoryField {...field('Categoria', 'category')} options={tags} type={quickMovementType(type)}
              invalid={fieldValidationActive && issue === 'movements/invalid-category'} />}
            {canAdvance && <QuickSelect {...field('Ciclo já confirmado', 'advance')} value={row.advance || 'no'}
              options={[{ value: 'no', label: 'Confirmar outro ciclo' }, { value: 'yes', label: 'Adiantar parcelas' }]}
              onChange={value => form.update(row.id, { advance: value === 'yes' ? 'yes' : '' })} />}
            {position && bank && <Text className={cn('flex-1 text-sm', ui.body)}>Conta vinculada · {bank.name}</Text>}
            {(type === 'investment-redemption' || type === 'investment-distribution') &&
              <QuickText {...field('Impostos e taxas', 'fees')} inputMode="decimal" maxLength={24} placeholder="0,00" />}
            {adjustment && <QuickText {...field('Motivo', 'explanation')} maxLength={500} placeholder="Justificativa do ajuste" />}
          </View>
          {(chooseReference || chooseDestinationReference) && (
            <View className={fieldsLayout}>
              {chooseReference && <QuickSelect {...field(transfer ? 'No saldo da origem' : 'No saldo de referência', 'reference')}
                options={references} invalid={fieldValidationActive && issue === 'movements/reference-confirmation-required'} />}
              {chooseDestinationReference && <QuickSelect {...field('No saldo do destino', 'destinationReference')} options={references}
                invalid={fieldValidationActive && issue === 'movements/reference-confirmation-required'} />}
            </View>
          )}
          {!investment && !adjustment && (
            <Accordion
              size="md"
              variant="unfilled"
              type="single"
              isCollapsible
              value={more ? ['details'] : []}
              onValueChange={value => setMore(value[0] === 'details')}
              className="w-full"
            >
              <AccordionItem value="details">
                <AccordionHeader>
                  <AccordionTrigger className="px-0">
                    {({ isExpanded }: { isExpanded: boolean }) => (
                      <View className="w-full flex-row items-center justify-between">
                        <AccordionTitleText className="font-semibold leading-5">Detalhes</AccordionTitleText>
                        <AccordionIcon as={isExpanded ? ChevronUpIcon : ChevronDownIcon} className={ui.helper} />
                      </View>
                    )}
                  </AccordionTrigger>
                </AccordionHeader>
                <AccordionContent className="px-1">
                  <View className="gap-3">
                    <QuickTextarea {...field('Observação', 'explanation')} maxLength={500}
                      placeholder="Adicione uma observação, se necessário…" />
                    {hasInstallments && <QuickText {...field('Parcelas a registrar', 'installments')} inputMode="numeric" maxLength={3}
                      invalid={invalidInstallmentCount || issue === 'mandatory/invalid-installments'}
                      onChange={value => form.update(row.id, { installments: value, amount: '' })} />}
                    {type === 'gain' && <View className="gap-1">
                      <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>Formato do ganho</Text>
                      <PaymentChoiceCard accessibilityLabel={`Formato do ganho do lançamento ${rowNumber}`}
                        value={row.gainFormat} onChange={value => form.update(row.id, { gainFormat: value })}
                        options={GAIN_PAYMENT_FORMAT_OPTIONS} indicatorClassName={PAYMENT_CHOICE_CLASS_NAMES.indicator}
                        iconClassName={PAYMENT_CHOICE_CLASS_NAMES.icon}
                        isDisabled={!editable || !row.name.trim() || !paymentAmountReady} />
                    </View>}
                    {type === 'expense' && options.extensions && <View className="gap-1">
                      <Text className={LUMUS_FORM_CLASS_NAMES.inlineLabel}>Modalidade do pagamento</Text>
                      <PaymentChoiceCard accessibilityLabel={`Modalidade do pagamento do lançamento ${rowNumber}`}
                        value={row.payment || 'debit'} onChange={value => form.update(row.id, { payment: value })}
                        options={EXPENSE_PAYMENT_METHOD_OPTIONS} indicatorClassName={PAYMENT_CHOICE_CLASS_NAMES.indicator}
                        iconClassName={PAYMENT_CHOICE_CLASS_NAMES.icon} isDisabled={!editable || !bank || !paymentAmountReady} />
                    </View>}
                  </View>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          )}
        </>
      )}
      {operationModalOpen && <Modal isOpen onClose={() => setOperationModalOpen(false)} size="md">
        <ModalBackdrop />
        <ModalContent className="max-w-[380px]">
          <ModalHeader>
            <ModalTitle className="uppercase tracking-widest">Alterar operação</ModalTitle>
            <ModalCloseButton accessibilityLabel="Fechar alteração de operação" onPress={() => setOperationModalOpen(false)} />
          </ModalHeader>
          <ModalBody className="gap-3">
            <Text className={cn('text-sm', ui.body)}>Ao aplicar outro tipo, os campos específicos deste lançamento serão reiniciados.</Text>
            <QuickFieldProvider>
              <QuickSelect label="Tipo de lançamento" value={operationDraft} maxDropdownHeight={360}
                onChange={value => setOperationDraft(value as QuickRow['type'])}
                options={options.types.map(value => ({ value, label: QUICK_ENTRY_TYPES[value].label }))} />
            </QuickFieldProvider>
          </ModalBody>
          <ModalFooter className="w-full">
            <Button action="default" variant="outline" onPress={() => setOperationModalOpen(false)}>
              <ButtonText className={ui.body}>Cancelar</ButtonText>
            </Button>
            <Button action="primary" className={ui.primaryButton} onPress={() => {
              form.update(row.id, { type: operationDraft });
              setOperationModalOpen(false);
            }} isDisabled={!editable || operationDraft === row.type || !options.types.includes(operationDraft)}>
              <ButtonText className={ui.primaryButtonText}>Aplicar</ButtonText>
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>}
      {adjustment && preview?.command.kind === 'adjustment' && !shouldHideValues && (
        <Text className={cn('text-sm', ui.helper)}>Saldo na data {formatCents(preview.command.input.previousBalanceCents)} · Diferença {formatCents(preview.effects[0].cents)}</Text>
      )}
      {!!row.error && !processing && <Text accessibilityRole="alert" className={cn('text-sm', ui.errorText)}>{row.error}</Text>}
      {showInlineIssue && (
        <Text accessibilityLiveRegion="polite" className={cn('text-sm', ui.warningText)}>{quickError(issue)}</Text>
      )}
    </View>
  );
}
