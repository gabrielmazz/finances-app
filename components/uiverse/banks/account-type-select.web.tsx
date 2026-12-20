import WebSelectField from '@/components/web/shared/web-select-field';
import { ACCOUNT_TYPES, type AccountType } from '@/domain/banks';

type AccountTypeSelectProps = {
	value: AccountType | 'unknown';
	onChange: (value: AccountType) => void;
	isDisabled: boolean;
};

export default function AccountTypeSelect({ value, onChange, isDisabled }: AccountTypeSelectProps) {
	return (
		<WebSelectField
			options={ACCOUNT_TYPES}
			value={value === 'unknown' ? '' : value}
			onChange={selectedValue => onChange(selectedValue as AccountType)}
			placeholder="Selecione o tipo da conta"
			isDisabled={isDisabled}
			accessibilityLabel="Tipo da conta"
		/>
	);
}
