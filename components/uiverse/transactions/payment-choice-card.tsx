import React from 'react';

import { HStack } from '@/components/ui/hstack';
import { CircleIcon } from '@/components/ui/icon';
import { Radio, RadioGroup, RadioIcon, RadioIndicator, RadioLabel } from '@/components/ui/radio';
import { PAYMENT_CHOICE_CLASS_NAMES } from '@/design-system/transactions';
import { cn } from '@/lib/utils';

export type PaymentChoiceOption<Value extends string> = {
	value: Value;
	label: string;
};

type PaymentChoiceCardProps<Value extends string> = {
	accessibilityLabel: string;
	className?: string;
	iconClassName: string;
	indicatorClassName: string;
	isDisabled?: boolean;
	onChange: (value: Value) => void;
	options: readonly PaymentChoiceOption<Value>[];
	value: Value | '';
};

export const EXPENSE_PAYMENT_FORMAT_OPTIONS = [
	{ value: 'Pagamento em Banco', label: 'Pagamento em Banco' },
	{ value: 'Pagamento em Dinheiro', label: 'Pagamento em Dinheiro' },
] as const;

export const EXPENSE_PAYMENT_METHOD_OPTIONS = [
	{ value: 'debit', label: 'Débito' },
	{ value: 'credit', label: 'Crédito' },
] as const;

export const GAIN_PAYMENT_FORMAT_OPTIONS = [
	{ value: 'Variable', label: 'Renda variável' },
	{ value: 'External', label: 'Pagamento externo' },
] as const;

export const GAIN_RECEIPT_FORMAT_OPTIONS = [
	{ value: 'Recebimento em Banco', label: 'Recebimento em Banco' },
	{ value: 'Recebimento em Dinheiro', label: 'Recebimento em Dinheiro' },
] as const;

export function PaymentChoiceCard<Value extends string>({
	accessibilityLabel,
	className,
	iconClassName,
	indicatorClassName,
	isDisabled = false,
	onChange,
	options,
	value,
}: PaymentChoiceCardProps<Value>) {
	const handleChange = React.useCallback(
		(nextValue: string) => {
			const selectedOption = options.find((option) => option.value === nextValue);
			if (selectedOption) onChange(selectedOption.value);
		},
		[onChange, options],
	);

	return (
		<RadioGroup
			accessibilityLabel={accessibilityLabel}
			className={cn(PAYMENT_CHOICE_CLASS_NAMES.card, className)}
			value={value}
			onChange={handleChange}
		>
			<HStack className={PAYMENT_CHOICE_CLASS_NAMES.group} space="md">
				{options.map((option) => (
					<Radio
						key={option.value}
						value={option.value}
						accessibilityLabel={option.label}
						className={PAYMENT_CHOICE_CLASS_NAMES.option}
						isDisabled={isDisabled}
					>
						<RadioIndicator className={indicatorClassName}>
							<RadioIcon as={CircleIcon} className={iconClassName} />
						</RadioIndicator>
						<RadioLabel className={PAYMENT_CHOICE_CLASS_NAMES.label}>{option.label}</RadioLabel>
					</Radio>
				))}
			</HStack>
		</RadioGroup>
	);
}
