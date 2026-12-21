export type HomeMandatoryItem = {
	id: string;
	name: string;
	type: 'expense' | 'gain';
	valueInCents: number;
	dueDate: Date;
	isOverdue: boolean;
	installmentLabel: string | null;
	status: 'pending' | 'paid' | 'received';
	canRegister: boolean;
	canAdjustAmount: boolean;
	registration?: {
		tagId: string;
		description: string;
		dueDay: number;
		usesBusinessDays: boolean;
	};
};
