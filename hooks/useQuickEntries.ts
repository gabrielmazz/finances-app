import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { bankIntentLock } from '@/application/bankIntentLock';
import { errorMessage } from '@/application/errors';
import { ownBankScope } from '@/domain/banks';
import { QUICK_ENTRY_TYPES, QUICK_ROW_LIMIT, newQuickFields, previewQuickEntries,
  type QuickEntryType, type QuickFields, type QuickPreviewResult, type QuickRow } from '@/domain/quickEntries';
import { formatCents } from '@/domain/money';
import { getFirebaseClient } from '@/firebase/client';
import { newMovementId } from '@/firebase/movements';
import { commitQuickEntry, prepareQuickCommit } from '@/firebase/quickEntries';
import { useQuickEntryOptions } from './useQuickEntryOptions';

const messages: Record<string, string> = {
  'quick/adjustment-loading': 'Calculando o saldo para a data informada…',
  'quick/destination': 'Selecione a conta de destino.',
  'quick/investment': 'Selecione um investimento ativo.',
  'quick/template': 'Selecione um compromisso.',
  'quick/storage-conflict': 'O rascunho mudou em outra aba. Abra a versão mais recente antes de continuar.',
  'quick/storage-invalid': 'Não foi possível abrir este rascunho.',
  'quick/session-changed': 'O contexto financeiro mudou. Reabra a Central para continuar.',
};

export function quickError(reason: string) {
  if (messages[reason]) return messages[reason];
  if (reason === 'banks/invalid-money') return 'Informe o valor em reais, por exemplo, 125,50.';
  return reason.includes('/') ? errorMessage(Error(reason)) : reason;
}

function decodeDraft(raw: string | null): QuickRow[] {
  if (!raw) return [];
  const rows = JSON.parse(raw) as QuickRow[];
  if (!Array.isArray(rows) || rows.length > QUICK_ROW_LIMIT ||
      rows.some(row => !row || !/^[A-Za-z0-9]{20}$/.test(row.id) || !Object.hasOwn(QUICK_ENTRY_TYPES, row.type) ||
        Object.keys(newQuickFields()).some(field => typeof Reflect.get(row, field) !== 'string')) ||
      new Set(rows.map(row => row.id)).size !== rows.length) throw Error('quick/storage-invalid');
  return rows.map(row => {
    if (row.type !== 'withdrawal-to-cash') return row;
    const name = row.name === 'Saque para saldo em dinheiro' ? 'Saque' : row.name;
    if (row.saved || row.pending) return { ...row, name };
    return { ...row, type: 'withdrawal', name, destinationId: '', destinationReference: '' };
  });
}

// These validations fail before the ledger transaction can commit.
const editableFailures = new Set([
  'relationships/operation-denied', 'read-only/operation', 'movements/invalid-account', 'movements/invalid-category',
  'movements/invalid-date', 'movements/invalid-amount', 'movements/invalid-credit-purchase', 'movements/invalid-format', 'movements/invalid-explanation', 'movements/before-opening', 'movements/stale-balance',
  'movements/insufficient-balance', 'movements/amount-limit', 'movements/reference-confirmation-required',
  'movements/invalid-reference-treatment', 'movements/invalid-adjustment', 'mandatory/conflict',
  'mandatory/cycle-already-confirmed', 'mandatory/cycle-unavailable', 'mandatory/invalid-installments',
  'investments/out-of-order', 'investments/insufficient-value', 'investments/conflict',
]);

export function useQuickEntries(storageKey: string) {
  const [rows, setRows] = React.useState<QuickRow[]>([]);
  const [ready, setReady] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [storageError, setStorageError] = React.useState<string | null>(null);
  const [processing, setProcessing] = React.useState<{ done: number; total: number; id: string } | null>(null);
  const [checked, setChecked] = React.useState(false);
  const [newRowId, setNewRowId] = React.useState<string | null>(null);
  const snapshot = React.useRef<QuickRow[]>([]);
  const stored = React.useRef<string | null>(null);
  const running = React.useRef(false);
  const mounted = React.useRef(false);
  const revision = React.useRef(0);
  const lookups = useQuickEntryOptions(rows, busy);
  const { options, accounts } = lookups;
  const currentWorkspace = React.useRef(accounts.scope);
  currentWorkspace.current = accounts.scope;
  const previews = React.useMemo(() => options ? previewQuickEntries(rows, options) : new Map<string, QuickPreviewResult>(), [rows, options]);

  function show(next: QuickRow[]) {
    snapshot.current = next;
    if (mounted.current) setRows(next);
  }

  const restore = React.useCallback(() => {
    const request = ++revision.current;
    setReady(false);
    setStorageError(null);
    void bankIntentLock(storageKey, async () => {
      const raw = await AsyncStorage.getItem(storageKey);
      const draft = decodeDraft(raw);
      if (revision.current !== request || !mounted.current) return;
      stored.current = raw;
      show(draft);
      setReady(true);
    }).catch(error => {
      if (revision.current === request && mounted.current)
        setStorageError(error instanceof Error && error.message.startsWith('quick/') ? quickError(error.message) : 'Não foi possível acessar os rascunhos neste dispositivo.');
    });
  }, [storageKey]);

  React.useEffect(() => {
    mounted.current = true;
    restore();
    return () => { mounted.current = false; revision.current++; };
  }, [restore]);

  async function persist(next: QuickRow[]) {
    if (await AsyncStorage.getItem(storageKey) !== stored.current) throw Error('quick/storage-conflict');
    const raw = JSON.stringify(next);
    await AsyncStorage.setItem(storageKey, raw);
    stored.current = raw;
  }

  function displayStorageError(reason: unknown) {
    if (mounted.current)
      setStorageError(reason instanceof Error && reason.message === 'quick/storage-conflict' ? quickError(reason.message) : 'Não foi possível salvar o rascunho neste dispositivo.');
  }

  function change(next: QuickRow[]) {
    if (!ready || running.current) return;
    show(next);
    void bankIntentLock(storageKey, async () => {
      await persist(next);
      if (mounted.current) setStorageError(null);
    }).catch(displayStorageError);
  }

  function add(type: QuickEntryType, source?: QuickRow) {
    const nextType = type === 'withdrawal-to-cash' ? 'withdrawal' : type;
    if (!options?.types.includes(nextType) || !accounts.canWrite || !ready || running.current || snapshot.current.length >= QUICK_ROW_LIMIT) return;
    const previous = snapshot.current.findLast(row => row.type === nextType);
    const defaults = previous ? { date: previous.date, accountId: previous.accountId, category: previous.category } : {};
    const fields = source ? Object.fromEntries(Object.keys(newQuickFields()).map(key => [key, Reflect.get(source, key)])) : defaults;
    const id = newMovementId(getFirebaseClient(), ownBankScope(options.workspace));
    const row: QuickRow = { ...newQuickFields(nextType), ...fields,
      ...(type === 'withdrawal-to-cash' ? { type: nextType, destinationId: '', destinationReference: '' } : {}),
      ...(nextType === 'credit-payment' && source ? { itemId: '', amount: '' } : {}), id };
    const index = source ? snapshot.current.indexOf(source) + 1 : snapshot.current.length;
    change([...snapshot.current.slice(0, index), row, ...snapshot.current.slice(index)]);
    setNewRowId(id);
  }

  function update(id: string, patch: Partial<QuickFields>) {
    change(snapshot.current.map(row => {
      if (row.id !== id || row.saved || row.pending) return row;
      if (patch.type && patch.type !== row.type) return { ...newQuickFields(patch.type), id, date: row.date };
      const resetReference = patch.date !== undefined || patch.accountId !== undefined || patch.payment !== undefined || patch.itemId !== undefined;
      return { ...row, ...(resetReference ? { reference: '' as const } : {}),
        ...(patch.date !== undefined || patch.destinationId !== undefined ? { destinationReference: '' as const } : {}), ...patch };
    }));
  }

  function remove(id: string) {
    change(snapshot.current.filter(row => row.id !== id || row.pending));
  }

  function reorder(id: string, direction: -1 | 1) {
    const list = [...snapshot.current];
    const index = list.findIndex(row => row.id === id), destination = index + direction;
    if (index < 0 || !list[destination] || list[index].saved || list[index].pending || list[destination].saved || list[destination].pending) return;
    [list[index], list[destination]] = [list[destination], list[index]];
    change(list);
  }

  async function submit(retry: boolean) {
    if (!options || !ready || !accounts.canWrite || running.current) return;
    const all = snapshot.current;
    const hasPending = all.some(row => !row.saved && row.pending);
    const candidates = all.filter(row => !row.saved && (retry ? hasPending ? row.pending : row.error : !row.error && !row.pending));
    if (!candidates.length) return;
    setChecked(true);
    const activePreviews = previewQuickEntries(candidates, options);
    if (candidates.some(row => !row.pending && !activePreviews.get(row.id)?.preview)) return;

    const originalWorkspace = options.workspace;
    const client = getFirebaseClient();
    let committed = false;
    let committedInvestment = false;
    running.current = true;
    setBusy(true);
    try {
      await bankIntentLock(storageKey, async () => {
        await persist(all);
        let next = all;
        for (const [index, row] of candidates.entries()) {
          if (!mounted.current || currentWorkspace.current !== originalWorkspace) break;
          setProcessing({ done: index, total: candidates.length, id: row.id });
          let command = row.pending;
          let result: QuickRow;
          try {
            command = await prepareQuickCommit(client, originalWorkspace, command ?? activePreviews.get(row.id)!.preview!.command);
          } catch (reason) {
            result = { ...row, error: errorMessage(reason) };
            next = next.map(item => item.id === row.id ? result : item);
            await persist(next);
            show(next);
            continue;
          }

          const pending = { ...row, pending: command, error: undefined };
          next = next.map(item => item.id === row.id ? pending : item);
          await persist(next);
          show(next);
          if (!mounted.current || currentWorkspace.current !== originalWorkspace) break;

          try {
            await commitQuickEntry(client, originalWorkspace, row.id, command);
            const postedAmount = command.kind === 'movement' || command.kind === 'cycle' || command.kind === 'credit-payment' ||
              command.kind === 'withdrawal' || command.kind === 'transfer' ? command.input.amountCents : undefined;
            const savedName = command.kind === 'cycle' ? command.input.name
              : command.kind === 'credit-payment' ? options.creditPurchases.find(item => item.id === row.itemId)?.name
                : command.kind === 'investment' ? options.investments.find(item => item.id === command.ownerRecord)?.name
                  : QUICK_ENTRY_TYPES[row.type].label;
            result = { ...row, name: row.name || savedName || QUICK_ENTRY_TYPES[row.type].label,
              amount: row.amount || (postedAmount === undefined ? '' : formatCents(postedAmount)),
              saved: true, error: undefined, pending: undefined };
            committed = true;
            if (command.kind === 'investment') committedInvestment = true;
          } catch (reason) {
            const code = reason instanceof Error ? reason.message : '';
            const definitive = !row.pending && (editableFailures.has(code) ||
              (reason && typeof reason === 'object' && 'code' in reason && reason.code === 'permission-denied'));
            result = { ...row, pending: definitive ? undefined : command, error: errorMessage(reason) };
          }
          const completed = next.map(item => item.id === row.id ? result : item);
          await persist(completed);
          next = completed;
          show(next);
          // A row whose outcome is unknown may change the next row's expected balance or revision.
          if (result.pending) break;
        }
      });
      if (mounted.current) setStorageError(null);
    } catch (reason) {
      displayStorageError(reason);
    } finally {
      if (committed) await accounts.refreshAfterMovement(originalWorkspace, committedInvestment).catch(() => undefined);
      running.current = false;
      if (mounted.current) {
        setProcessing(null);
        setBusy(false);
      }
    }
  }

  return { ...lookups, rows, ready, busy, checked, processing, storageError, newRowId, previews,
    restore, add, update, remove, reorder, submit,
    clearSaved: () => change(snapshot.current.filter(row => !row.saved)),
  };
}
