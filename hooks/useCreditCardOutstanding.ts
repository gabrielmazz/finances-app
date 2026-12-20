import React from 'react';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { getFirebaseClient } from '@/firebase/client';
import { creditInvoiceReadsEnabled, selectedFinancialProject } from '@/firebase/config';
import { readCreditCardOutstandingByAccount, type CreditCardInvoiceSummary } from '@/firebase/movements';

export function useCreditCardOutstanding(enabled = true) {
	const { scope, ledgerRevision } = useBankAccounts();
	const available = enabled && creditInvoiceReadsEnabled(selectedFinancialProject());
	const scopeRef = React.useRef(scope);
	scopeRef.current = scope;
	const ownersKey = JSON.stringify(scope?.owners?.map(owner => [owner.id, owner.permissions]) ?? []);
	const identity = JSON.stringify([scope?.uid, scope?.kind, scope?.id, ownersKey, ledgerRevision, available]);
	const [state, setState] = React.useState<{ identity: string; invoices?: Record<string, CreditCardInvoiceSummary>; error?: true }>();
	React.useEffect(() => {
		const requestScope = scopeRef.current;
		if (!requestScope || !available) return;
		let active = true;
		void readCreditCardOutstandingByAccount(getFirebaseClient(), requestScope).then(invoices => {
			if (active) setState({ identity, invoices });
		}).catch(() => {
			if (active) setState({ identity, error: true });
		});
		return () => { active = false; };
	}, [identity, available]);
	if (!available || !scope) return { invoices: {} as Record<string, CreditCardInvoiceSummary>, loading: false, error: false, available: false };
	if (state?.identity !== identity) return { invoices: {} as Record<string, CreditCardInvoiceSummary>, loading: true, error: false, available: true };
	return { invoices: state.invoices ?? {}, loading: !state.error && !state.invoices, error: !!state.error, available: true };
}
