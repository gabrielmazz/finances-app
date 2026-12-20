import {
	Select,
	SelectBackdrop,
	SelectContent,
	SelectInput,
	SelectItem,
	SelectPortal,
	SelectTrigger,
} from '@/components/ui/select';
import { ACCOUNT_TYPES, type AccountType } from '@/domain/banks';
import { LUMUS_CLASS_NAMES as ui, LUMUS_FORM_CLASS_NAMES as form } from '@/design-system/tokens';

type AccountTypeSelectProps = {
	value: AccountType | 'unknown';
	onChange: (value: AccountType) => void;
	isDisabled: boolean;
};

export default function AccountTypeSelect({ value, onChange, isDisabled }: AccountTypeSelectProps) {
	const selectedType = ACCOUNT_TYPES.find(type => type.value === value);

	return (
		<Select
			selectedLabel={selectedType?.label}
			selectedValue={selectedType?.value}
			onValueChange={selectedValue => onChange(selectedValue as AccountType)}
			isDisabled={isDisabled}
		>
			<SelectTrigger className={form.input} accessibilityLabel="Tipo da conta">
				<SelectInput
					value={selectedType?.label ?? ''}
					placeholder="Selecione o tipo da conta"
					className={ui.inputText}
				/>
			</SelectTrigger>
			<SelectPortal>
				<SelectBackdrop />
				<SelectContent>
					{ACCOUNT_TYPES.map(type => (
						<SelectItem key={type.value} label={type.label} value={type.value} />
					))}
				</SelectContent>
			</SelectPortal>
		</Select>
	);
}
