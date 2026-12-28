import type { RedemptionTerm } from '@/utils/finance';

export type MovementRecord = {
	paymentMethod?: import('../domain/movements').ExpensePaymentMethod;
	plannedInstallmentCents?: number;








	isBalanceAdjustment?: boolean;
	adjustmentStatus?: 'active' | 'reversed' | 'replaced';
	reversesAdjustmentId?: string | null;
	adjustmentPreviousBalanceInCents?: number;
	adjustmentTargetBalanceInCents?: number;
	storageSource?: 'new' | 'legacy-gain' | 'legacy-expense' | 'legacy-cash' | 'group-legacy';
	historical?: boolean;
	id: string;
	name: string;
	bankName?: string | null;
	valueInCents: number;
	type: 'expense' | 'gain' | 'sync';
	date: Date | null;
	occurrenceTime?: string;
	tagId?: string | null;
	tagName?: string | null;
	tagUsageType?: import('../utils/tagUsage').TagUsageType | null;
	tagIsMandatoryExpense?: boolean;
	tagIsMandatoryGain?: boolean;
	tagIconFamily?: string | null;
	tagIconName?: string | null;
	tagIconStyle?: string | null;
	bankId?: string | null;
	personId?: string | null;
	createdBy?: string | null;
	ownerName?: string;
	explanation?: string | null;
	paymentFormats?: string[] | null;
	moneyFormat?: boolean | null;
	// true se esta movimentação for a ligada a um Gasto/Ganho Obrigatório do ciclo atual
	isFromMandatory?: boolean;
	recurringTemplateId?: string;
	isCashRescue?: boolean;
	isCreditCardPayment?: boolean;
	creditPaymentMovementId?: string | null;
	creditPaymentStatus?: 'pending' | 'paid';
	creditPurchaseId?: string;
	cashRescueSourceBankName?: string | null;
	isBankTransfer?: boolean;
	isCashDeposit?: boolean;
	bankTransferPairId?: string | null;
	bankTransferDirection?: 'incoming' | 'outgoing' | null;
	bankTransferSourceBankId?: string | null;
	bankTransferTargetBankId?: string | null;
	bankTransferSourceBankNameSnapshot?: string | null;
	bankTransferTargetBankNameSnapshot?: string | null;
	bankTransferExpenseId?: string | null;
	bankTransferGainId?: string | null;
	isFinanceInvestment?: boolean;
	investmentId?: string | null;
	investmentBankNameSnapshot?: string | null;
	isInvestmentRedemption?: boolean;
	isInvestmentDistribution?: boolean;
	isInvestmentDeposit?: boolean;
	investmentNameSnapshot?: string | null;
	isFinanceInvestmentSync?: boolean;
	investmentSyncPreviousValueInCents?: number | null;
	investmentSyncReason?: 'manual' | 'deposit' | 'withdrawal' | null;
	investmentCdiPercentage?: number | null;
	investmentRedemptionTerm?: RedemptionTerm | null;
};
