import React from 'react';
import { errorMessage } from '@/application/errors';
import { reaisToCents } from '@/domain/money';
import type { InvestmentCommand } from '@/domain/investments';
import type { InvestmentHolding, InvestmentEvent } from '@/firebase/investments';
import type { InvestmentCashReceipt } from '@/firebase/movements';
import { formatBasisPointsAsPercentage, investmentDateFromInput, parsePercentageToBasisPoints } from '@/utils/investmentPortfolio';
import { toFinancialCivilDate, formatMovementDate } from '@/utils/financialCivilDate';
import { useInvestmentSubmit } from './useInvestmentSubmit';

type Action = 'edit' | 'archive' | 'restore' | 'deposit' | 'redemption' | 'distribution' | 'valuation' | 'reverse';

export function useInvestmentActions(reload: () => void) {
  const submission = useInvestmentSubmit();
  const [action, setAction] = React.useState<Action | null>(null);
  const [target, setTarget] = React.useState<InvestmentHolding | null>(null);
  const [amount, setAmount] = React.useState('');
  const [fees, setFees] = React.useState('');
  const [date, setDate] = React.useState('');
  const [details, setDetails] = React.useState<InvestmentHolding['position'] | null>(null);
  const [bankId, setBankId] = React.useState<string | null>(null);
  const [cdi, setCdi] = React.useState('');
  const [reverseEvent, setReverseEvent] = React.useState<InvestmentEvent | null>(null);
  const [success, setSuccess] = React.useState('');
  const [receipt, setReceipt] = React.useState<{ key: string | null; value: InvestmentCashReceipt } | null>(null);
  const cashReceipt = receipt?.key === submission.key ? receipt?.value ?? null : null;

  React.useEffect(() => { setAction(null); setTarget(null); setSuccess(''); setReceipt(null); }, [submission.key]);

  function open(action: Action, position: InvestmentHolding, event?: InvestmentEvent) {
    if (submission.pending || !submission.canWrite) return;
    setTarget(position);
    setReverseEvent(event ?? null);
    setAmount('');
    setFees('');
    setDate(formatMovementDate(toFinancialCivilDate(new Date())));
    setDetails(position.position);
    setBankId(position.bankId ?? null);
    setCdi(position.position.cdiPercentageInBasisPoints ? formatBasisPointsAsPercentage(position.position.cdiPercentageInBasisPoints) : '');
    setSuccess('');
    setReceipt(null);
    submission.setError(null);
    setAction(action);
  }

  function close() {
    if (!submission.pending) setAction(null);
  }

  async function confirm() {
    if (!target || !action || !details) return;
    try {
      let command: InvestmentCommand;
      if (action === 'reverse') {
        if (!reverseEvent?.id) throw Error('investments/reversal-unavailable');
        command = { kind: 'reverse', eventId: reverseEvent.id };
      } else if (action === 'edit') {
        const cdiPercentageInBasisPoints = details.assetType === 'fixed_income' && cdi.trim() ? parsePercentageToBasisPoints(cdi) : 0;
        if (cdiPercentageInBasisPoints === null) throw Error('investments/invalid-details');
        command = { kind: 'edit', details: { name: details.name, description: details.description, redemptionTerm: details.redemptionTerm,
          assetType: details.assetType, cdiPercentageInBasisPoints }, ...(bankId !== target.bankId && bankId ? { bankId } : {}) };
      } else if (action === 'archive' || action === 'restore') {
        command = { kind: action };
      } else {
        const value = reaisToCents(amount);
        const movementDate = investmentDateFromInput(date);
        command = action === 'redemption' || action === 'distribution'
          ? { kind: action, date: movementDate, amount: value, fees: fees ? reaisToCents(fees) : 0 }
          : { kind: action, date: movementDate, amount: value };
      }
      const saved = await submission.save(command, { id: target.id, revision: target.position.revision });
      if (saved) {
        setAction(null);
        setSuccess(action === 'reverse' ? 'Operação estornada com sucesso.' : 'Alteração salva na carteira.');
        setReceipt(saved.receipt ? { key: submission.key, value: saved.receipt } : null);
        reload();
      }
    } catch (cause) {
      submission.setError(errorMessage(cause));
    }
  }

  return { submission, action, target, amount, setAmount, fees, setFees, date, setDate, details, setDetails, bankId, setBankId,
    cdi, setCdi, success, cashReceipt, reverseEvent, open, close, confirm };
}
