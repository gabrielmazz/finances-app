import type { AssistantMissingField } from '@/types/lumusAssistant';
import type { TagUsageType } from '@/utils/tagUsage';

export type AssistantFieldOption = {
	value: unknown;
	label: string;
	description?: string;
	usageType?: TagUsageType | null;
	disabled?: boolean;
};

export type AssistantInlineFieldProps = {
	definition: AssistantMissingField;
	valueLabel: string;
	value: string;
	choices: AssistantFieldOption[];
	canEdit: boolean;
	isSaving: boolean;
	isDarkMode: boolean;
	error?: string | null;
	onChangeValue(value: string): void;
	onBlur(): void;
	onSelectChoice(value: unknown): void;
};

export const isAssistantOptionField = (field: AssistantMissingField) =>
	Boolean(field.choiceSource) || ['boolean', 'bank', 'category', 'choice', 'investment', 'record'].includes(field.kind);
