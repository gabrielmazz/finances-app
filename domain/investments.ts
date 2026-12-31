import type { RedemptionTerm } from '../utils/finance';
import { redemptionTermLabels } from '../utils/finance';
import { investmentAssetTypes, type InvestmentAssetType } from '../utils/investmentPortfolio';
import { validId } from './banks';
import { sumCents, validCents } from './money';
import { movementDate } from './movements';

export type InvestmentDetails = {
  name: string;
  assetType: InvestmentAssetType;
  redemptionTerm: RedemptionTerm;
  description: string;
  cdiPercentageInBasisPoints: number;
};
export type InvestmentPosition = InvestmentDetails & {
  bankId: string;
  initialValueInCents: number;
  currentValueInCents: number;
  contributionsCents: number;
  redemptionsCents: number;
  date: string;
  status: 'active' | 'archived';
  revision: number;
};
export type InvestmentCommand =
  | { kind: 'opening'; details: InvestmentDetails; bankId: string; amount: number; currentValue: number; date: string }
  | { kind: 'initial-deposit'; details: InvestmentDetails; bankId: string; amount: number; date: string }
  | { kind: 'deposit'; amount: number; date: string }
  | { kind: 'redemption' | 'distribution'; amount: number; fees: number; date: string }
  | { kind: 'valuation'; amount: number; date: string }
  | { kind: 'edit'; details: InvestmentDetails; bankId?: string }
  | { kind: 'archive' | 'restore' }
  | { kind: 'reverse'; eventId: string };

export function validateInvestmentDetails(details: InvestmentDetails): InvestmentDetails {
  const { name, assetType, redemptionTerm, description, cdiPercentageInBasisPoints } = details;
  if (typeof name !== 'string' || !name.trim() || name.length > 100 || /[\x00-\x1f\x7f]/.test(name) ||
      !investmentAssetTypes.includes(assetType) || !Object.hasOwn(redemptionTermLabels, redemptionTerm) ||
      typeof description !== 'string' || description.length > 500 || /[\x00-\x1f\x7f]/.test(description) ||
      !Number.isInteger(cdiPercentageInBasisPoints) || cdiPercentageInBasisPoints < 0 ||
      cdiPercentageInBasisPoints > 100_000) throw Error('investments/invalid-details');
  return { name: name.trim(), assetType, redemptionTerm, description: description.trim(), cdiPercentageInBasisPoints };
}

export function investmentResult(position: Pick<InvestmentPosition, 'currentValueInCents' | 'contributionsCents' | 'redemptionsCents'>) {
  const netApplied = sumCents([position.contributionsCents, -position.redemptionsCents]);
  return { netApplied, gain: sumCents([position.currentValueInCents, -netApplied]) };
}

export function applyInvestmentCommand(previous: InvestmentPosition | null, command: InvestmentCommand): InvestmentPosition {
  if (command.kind === 'reverse') throw Error('investments/reversal-unavailable');
  if ('amount' in command && (!validCents(command.amount) || command.amount < 0 ||
      (command.amount === 0 && command.kind !== 'valuation'))) throw Error('investments/invalid-amount');
  if ('date' in command) movementDate(command.date);
  if (command.kind === 'opening' || command.kind === 'initial-deposit') {
    if (previous || !validId(command.bankId)) throw Error('investments/conflict');
    const currentValue = command.kind === 'opening' ? command.currentValue : command.amount;
    if (!validCents(currentValue) || currentValue < 0) throw Error('investments/invalid-amount');
    return { ...validateInvestmentDetails(command.details), bankId: command.bankId, date: command.date, status: 'active',
      initialValueInCents: command.amount, currentValueInCents: currentValue, contributionsCents: command.amount,
      redemptionsCents: 0, revision: 0 };
  }
  if (!previous || (previous.status === 'archived') !== (command.kind === 'restore')) throw Error('investments/conflict');
  if ('date' in command && command.date < previous.date) throw Error('investments/out-of-order');
  const next = { ...previous, revision: previous.revision + 1 };
  switch (command.kind) {
    case 'edit':
      if (command.bankId !== undefined && !validId(command.bankId)) throw Error('movements/invalid-account');
      return { ...next, ...validateInvestmentDetails(command.details), bankId: command.bankId ?? next.bankId };
    case 'restore':
      return { ...next, status: 'active' };
    case 'archive':
      if (next.currentValueInCents !== 0) throw Error('investments/nonzero');
      return { ...next, status: 'archived' };
    case 'valuation':
      return { ...next, date: command.date, currentValueInCents: command.amount };
    case 'deposit':
      next.contributionsCents += command.amount;
      next.currentValueInCents += command.amount;
      break;
    case 'redemption':
    case 'distribution':
      if (!validCents(command.fees) || command.fees < 0) throw Error('investments/invalid-amount');
      next.redemptionsCents += command.amount;
      if (command.kind === 'redemption') next.currentValueInCents -= command.amount + command.fees;
      if (next.currentValueInCents < 0) throw Error('investments/insufficient-value');
      break;
  }
  if (![next.contributionsCents, next.redemptionsCents, next.currentValueInCents].every(validCents))
    throw Error('investments/amount-limit');
  return { ...next, date: command.date };
}

export const reversibleInvestmentKinds = ['opening', 'initial-deposit', 'deposit', 'redemption', 'distribution', 'valuation'] as const;
export function reverseInvestmentEvent(previous: InvestmentPosition, event: {
  kind: string; sequence: number; date: string; bankId: string; value: number; contributions: number;
  redemptions: number; previousValue: number; previousContributions: number; previousRedemptions: number;
  reversalOf?: string;
}): InvestmentPosition {
  if (previous.status !== 'active' || event.reversalOf ||
      !reversibleInvestmentKinds.some(kind => kind === event.kind) || event.sequence !== previous.revision ||
      event.bankId !== previous.bankId || event.date !== previous.date || event.value !== previous.currentValueInCents ||
      event.contributions !== previous.contributionsCents || event.redemptions !== previous.redemptionsCents)
    throw Error('investments/reversal-unavailable');
  const initialValueInCents = event.kind === 'opening' || event.kind === 'initial-deposit' ? 0 : previous.initialValueInCents;
  if (![event.previousValue, event.previousContributions, event.previousRedemptions].every(n => validCents(n) && n >= 0) ||
      event.previousContributions < initialValueInCents) throw Error('investments/reversal-unavailable');
  return { ...previous, initialValueInCents, currentValueInCents: event.previousValue,
    contributionsCents: event.previousContributions, redemptionsCents: event.previousRedemptions, revision: previous.revision + 1 };
}
