import AsyncStorage from '@react-native-async-storage/async-storage';
import { bankIntentLock } from '@/application/bankIntentLock';
import type { BankActionsheetOption } from '@/components/uiverse/banks/bank-actionsheet-selector';
import { errorMessage } from '@/application/errors';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { useSession } from '@/hooks/useSession';
import { canUseLinkedPermission, ownerBankScope, resolveScopedRecord, scopedRecordId } from '@/domain/banks';
import { movementDate } from '@/domain/movements';
import { MAX_ACCOUNT_CENTS, validCents } from '@/domain/money';
import { getFirebaseClient } from '@/firebase/client';
import { createBankBalanceAdjustment, newMovementId, readBankBalanceAtDate } from '@/firebase/movements';
import { readBank, readBankPage } from '@/firebase/banks';
import { APP_ROUTE_PATHS, navigateToHomeDashboard, navigateToRoute } from '@/utils/navigation';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';

export const formatAdjustmentMoney = (cents: number) =>
	new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

function parseAdjustmentDate(value: string) {
	const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
	if (!match) return null;
	const iso = `${match[3]}-${match[2]}-${match[1]}`;
	try {
		movementDate(iso);
		return iso;
	} catch {
		return null;
	}
}

const currentDate = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date());

type PendingAdjustment = { storageKey: string; signature: string; id: string; input: {
	accountId: string; date: string; targetBalanceCents: number; previousBalanceCents: number;
	expectedBalanceRevision: number; explanation: string;
} };

export function useBankBalanceAdjustmentForm() {
	const params = useLocalSearchParams<{ bankId?: string }>();
	const { scope: workspace, canWrite, reload, refreshAfterMovement } = useBankAccounts();
	const session = useSession();
	const scopeKey = workspace ? JSON.stringify([workspace.uid, workspace.kind, workspace.id, workspace.linkedPermissions ?? [],
		workspace.owners?.map(owner => [owner.id, owner.permissions ?? []]) ?? null]) : '';
	const currentScopeKey = React.useRef(scopeKey);
	currentScopeKey.current = scopeKey;
	const personalScope = workspace?.kind === 'personal';
	const [bankId, updateBankId] = React.useState<string | null>(typeof params.bankId === 'string' ? params.bankId : null);
	const selectedRecord = React.useMemo(() => {
		if (!workspace || !bankId) return null;
		try { return resolveScopedRecord(workspace, bankId); } catch { return null; }
	}, [workspace, bankId]);
	const scope = selectedRecord?.scope ?? null;
	const accountId = selectedRecord?.id ?? null;
	const selectedPermission = Boolean(scope && scope.kind === 'personal' && canUseLinkedPermission(scope, 'balance-adjustment'));
	const permissionRequired = Boolean(workspace && !(workspace.owners
		? workspace.owners.some(owner => canUseLinkedPermission(ownerBankScope(workspace, owner.id), 'balance-adjustment'))
		: workspace.kind === 'personal' && canUseLinkedPermission(workspace, 'balance-adjustment')));
	const openPermissions = React.useCallback(() => navigateToRoute(APP_ROUTE_PATHS.profile), []);
	const [date, updateDate] = React.useState(currentDate);
	const [value, setValue] = React.useState('');
	const [target, setTarget] = React.useState<number | null>(null);
	const [invalidValue, setInvalidValue] = React.useState(false);
	const [description, updateDescription] = React.useState('');
	const [submitting, setSubmitting] = React.useState(false);
	const [completed, setCompleted] = React.useState(false);
	const [submitError, setSubmitError] = React.useState<string | null>(null);
	const [reloadKey, setReloadKey] = React.useState(0);
	const [previewReloadKey, setPreviewReloadKey] = React.useState(0);
	const [switchingContext, setSwitchingContext] = React.useState(false);
	const [contextSwitchError, setContextSwitchError] = React.useState<string | null>(null);
	const [retryPending, setRetryPending] = React.useState(false);
	const pendingCommand = React.useRef<PendingAdjustment | null>(null);
	const running = React.useRef(false);
	const loadKey = JSON.stringify([scopeKey, reloadKey, canWrite]);
	const [entry, setEntry] = React.useState<{ key: string; loading: boolean; banks: BankActionsheetOption[]; error: string | null }>({
		key: '', loading: false, banks: [], error: null,
	});
	const waitingForPermissions = Boolean(personalScope && session.selfPermissionsLoading);
	const loading = entry.key !== loadKey || entry.loading || waitingForPermissions;
	const error = entry.key === loadKey ? entry.error : null;
	const banks = entry.key === loadKey ? entry.banks : [];
	const parsedDate = parseAdjustmentDate(date);
	React.useEffect(() => {
		updateBankId(typeof params.bankId === 'string' ? params.bankId : null);
		updateDate(currentDate());
		setValue('');
		setTarget(null);
		setInvalidValue(false);
		updateDescription('');
		setSubmitting(false);
		setCompleted(false);
		setSubmitError(null);
		setRetryPending(false);
		pendingCommand.current = null;
		running.current = false;
	}, [scopeKey, params.bankId]);

	React.useEffect(() => {
		let active = true;
		setEntry({ key: loadKey, loading: true, banks: [], error: null });
		if (!workspace || !personalScope || !canWrite) {
			setEntry({ key: loadKey, loading: false, banks: [], error: !workspace
				? 'Não foi possível identificar a conta pessoal.'
				: !personalScope
					? 'O ajuste de saldo está disponível na sua conta pessoal.'
					: 'Esta versão não permite gravar ajustes de saldo.' });
			return () => { active = false; };
		}
		if (session.selfPermissionsLoading) return () => { active = false; };
		void (async () => {
			try {
				const client = getFirebaseClient();
				const options: BankActionsheetOption[] = [];
				const owners = workspace.owners
					? workspace.owners.map(owner => ({ scope: ownerBankScope(workspace, owner.id), name: owner.name }))
					: [{ scope: workspace, name: null }];
				for (const owner of owners) {
					if (!canUseLinkedPermission(owner.scope, 'balance-adjustment')) continue;
					let cursor: string | null = null;
					do {
						const page = await readBankPage(client, owner.scope, 'new', 'active', cursor);
						for (const item of page.banks) {
							if (item.blocked || item.balanceInCents === null || item.openingDate === null) continue;
							try {
								const verified = await readBank(client, owner.scope, { id: item.id, source: 'new' });
								if (verified.status === 'active' && verified.balanceInCents !== null && verified.openingDate) {
									options.push({
										id: owner.scope.id === workspace.uid ? verified.id : scopedRecordId(owner.scope.id, verified.id),
										name: owner.name ? `${verified.name} · ${owner.name}` : verified.name,
										iconKey: verified.institutionKey,
										colorHex: verified.colorHex,
									});
								}
							} catch (reason) {
								const code = reason && typeof reason === 'object' && 'code' in reason ? String(reason.code) : '';
								if (!['banks/incompatible', 'banks/not-found', 'permission-denied'].includes(code)) throw reason;
							}
						}
						cursor = page.nextCursor;
					} while (cursor);
				}
				if (!active) return;
				updateBankId(current => {
					if (!current) return null;
					try {
						const selected = resolveScopedRecord(workspace, current);
						const canonical = selected.scope.id === workspace.uid ? selected.id : scopedRecordId(selected.scope.id, selected.id);
						return options.some(item => item.id === canonical) ? canonical : null;
					} catch { return null; }
				});
				setEntry({ key: loadKey, loading: false, banks: options, error: null });
			} catch (reason) {
				if (active) setEntry({ key: loadKey, loading: false, banks: [], error: errorMessage(reason) });
			}
		})();
		return () => { active = false; };
	}, [loadKey, workspace, personalScope, canWrite, session.selfPermissionsLoading]);

	const previewKey = JSON.stringify([scopeKey, loadKey, bankId, parsedDate, previewReloadKey]);
	const [preview, setPreview] = React.useState<{ key: string; loading: boolean; base: number | null; revision: number | null; error: string | null }>({
		key: '', loading: false, base: null, revision: null, error: null,
	});
	React.useEffect(() => {
		let active = true;
		const currentScope = scope;
		const initial = { key: previewKey, loading: false, base: null, revision: null, error: null };
		setPreview(initial);
		if (!currentScope || !accountId || !selectedPermission || !bankId || !parsedDate || loading || error) return () => { active = false; };
		if (!banks.some(item => item.id === bankId)) {
			setPreview({ ...initial, error: 'Selecione uma conta ativa com saldo confirmado.' });
			return () => { active = false; };
		}
		setPreview({ ...initial, loading: true });
		void readBankBalanceAtDate(getFirebaseClient(), currentScope, accountId, parsedDate).then(result => {
			if (active) setPreview({ ...initial, base: result.balanceCents, revision: result.balanceRevision });
		}).catch(reason => {
			if (active) setPreview({ ...initial, error: errorMessage(reason) });
		});
		return () => { active = false; };
	}, [previewKey, scope, accountId, selectedPermission, bankId, parsedDate, loading, error, banks]);

	const currentPreview = preview.key === previewKey && !loading
		? preview
		: { base: null, revision: null, loading: Boolean(bankId && parsedDate && selectedPermission), error: null };
	const base = currentPreview.base;
	const difference = base !== null && target !== null && validCents(target - base) ? target - base : null;
	const valueError = invalidValue || (target !== null && (!validCents(target) || (base !== null && difference === null)))
		? 'Informe um saldo dentro do limite permitido.' : null;
	const dateError = date && !parsedDate ? 'Escolha uma data válida até hoje.' : null;
	const descriptionError = description.trim().length > 500 || /[\x00-\x1f\x7f]/.test(description)
		? 'Use até 500 caracteres na descrição.'
		: target !== null && target < 0 && description.trim().length < 3
			? 'Justifique o saldo negativo com pelo menos 3 caracteres.' : null;
	const signature = JSON.stringify([scopeKey, bankId, parsedDate, target, description.trim()]);
	const retrySameInput = retryPending && pendingCommand.current?.signature === signature;
	const noDifference = difference === 0;
	const submitDisabled = loading || submitting || completed || !personalScope || !canWrite || !selectedPermission || !scope || !accountId || !bankId || !parsedDate || target === null ||
		!!valueError || !!dateError || !!descriptionError || (retryPending && !retrySameInput) ||
		(!retrySameInput && (currentPreview.loading || !!currentPreview.error || base === null || difference === null || noDifference));
	const fieldsLocked = loading || submitting || retryPending || completed;

	const setBankId = React.useCallback((next: string | null) => { if (!fieldsLocked) updateBankId(next); }, [fieldsLocked]);
	const setDate = React.useCallback((next: string) => { if (!fieldsLocked) updateDate(next); }, [fieldsLocked]);
	const setDescription = React.useCallback((next: string) => { if (!fieldsLocked) updateDescription(next); }, [fieldsLocked]);
	const onValueChange = React.useCallback((input: string) => {
		if (fieldsLocked) return;
		const digits = input.replace(/\D/g, '');
		const negative = input.trimStart().startsWith('-');
		if (!digits) {
			setTarget(null);
			setInvalidValue(false);
			setValue(negative ? '-' : '');
			return;
		}
		const cents = BigInt(digits);
		if (cents > BigInt(MAX_ACCOUNT_CENTS)) {
			setTarget(null);
			setInvalidValue(true);
			setValue(input);
			return;
		}
		const amount = Number(cents) * (negative ? -1 : 1);
		setTarget(amount);
		setInvalidValue(false);
		setValue(formatAdjustmentMoney(amount));
	}, [fieldsLocked]);

	const submit = React.useCallback(async () => {
		const existingCommand = retrySameInput ? pendingCommand.current : null;
		if (running.current || submitDisabled || !scope || !accountId || !bankId || !parsedDate || target === null ||
			(!existingCommand && (base === null || currentPreview.revision === null))) return;
		running.current = true;
		const requestScopeKey = scopeKey;
		setSubmitting(true);
		setSubmitError(null);
		let command = existingCommand;
		try {
			if (!command) {
				const storageKey = `lumus:balance-adjustment:v1:${scope.uid}:${bankId}`;
				const id = await bankIntentLock(storageKey, async () => {
					const pendingId = await AsyncStorage.getItem(storageKey);
					if (pendingId) return pendingId;
					const nextId = newMovementId(getFirebaseClient(), scope);
					await AsyncStorage.setItem(storageKey, nextId);
					return nextId;
				});
				if (base === null || currentPreview.revision === null) throw Error('movements/stale-balance');
				command = { storageKey, signature, id, input: { accountId, date: parsedDate, targetBalanceCents: target,
					previousBalanceCents: base, expectedBalanceRevision: currentPreview.revision, explanation: description.trim() } };
				pendingCommand.current = command;
			}
			if (!command) throw Error('movements/invalid-adjustment');
			await createBankBalanceAdjustment(getFirebaseClient(), scope, command.id, command.input);
			await bankIntentLock(command.storageKey, async () => {
				if (await AsyncStorage.getItem(command!.storageKey) === command!.id) await AsyncStorage.removeItem(command!.storageKey);
			});
			pendingCommand.current = null;
			if (currentScopeKey.current !== requestScopeKey) return;
			setRetryPending(false);
			setCompleted(true);
			void (workspace?.owners ? reload() : refreshAfterMovement(scope)).catch(reason =>
				console.warn('Falha ao atualizar as contas após confirmar o ajuste.', reason));
		} catch (reason) {
			if (currentScopeKey.current !== requestScopeKey) return;
			const code = reason && typeof reason === 'object' && 'code' in reason ? String(reason.code) : reason instanceof Error ? reason.message : '';
			const rejected = code.startsWith('movements/') || code === 'banks/intent-storage-unavailable' || ['permission-denied', 'unauthenticated', 'invalid-argument', 'failed-precondition'].includes(code);
			if (rejected && command) {
				await bankIntentLock(command.storageKey, async () => {
					if (await AsyncStorage.getItem(command!.storageKey) === command!.id) await AsyncStorage.removeItem(command!.storageKey);
				});
				pendingCommand.current = null;
			}
			setRetryPending(Boolean(command) && !rejected);
			setSubmitError(errorMessage(reason));
			setPreviewReloadKey(key => key + 1);
		} finally {
			running.current = false;
			if (currentScopeKey.current === requestScopeKey) setSubmitting(false);
		}
	}, [submitDisabled, scopeKey, scope, bankId, parsedDate, target, base, currentPreview.revision, retrySameInput, signature, description, workspace?.owners, reload, refreshAfterMovement]);

	const retry = React.useCallback(() => {
		if (submitting || retryPending || completed) return;
		if (error || banks.length === 0) setReloadKey(key => key + 1);
		else setPreviewReloadKey(key => key + 1);
	}, [submitting, retryPending, completed, error, banks.length]);
	const activatePersonalContext = React.useCallback(async () => {
		if (session.context?.kind !== 'group' || switchingContext) return;
		setSwitchingContext(true);
		setContextSwitchError(null);
		try {
			await session.selectFinancialGroup(null);
		} catch (reason) {
			setContextSwitchError(errorMessage(reason));
		} finally {
			setSwitchingContext(false);
		}
	}, [session.context?.kind, session.selectFinancialGroup, switchingContext]);
	const back = React.useCallback(() => bankId
		? navigateToRoute(APP_ROUTE_PATHS.bankMovements, { bankId, focusDate: date })
		: navigateToHomeDashboard(), [bankId, date]);

	return {
		banks, bankId, setBankId, date, setDate, value, onValueChange, target, description, setDescription,
		base, difference, loading, previewLoading: currentPreview.loading, submitting, error,
		previewError: currentPreview.error, submitError, valueError, dateError, descriptionError,
		noDifference, submitDisabled, submit, back, adjustmentId: undefined as string | undefined,
		retry, retryPending, fieldsLocked, completed, preparationProgress: null as string | null, pausePreparation: () => {},
		canSwitchToPersonal: session.context?.kind === 'group', activatePersonalContext, switchingContext, contextSwitchError,
		permissionRequired, openPermissions,
	};
}
