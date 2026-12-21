import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';

export const PAYMENT_CHOICE_CLASS_NAMES = {
	card: `${LUMUS_CLASS_NAMES.control} w-full px-4 py-3`,
	group: 'min-h-12 w-full flex-row flex-wrap items-center',
	option: 'min-h-touch min-w-0 flex-1 items-center gap-3',
	label: `${LUMUS_CLASS_NAMES.body} min-w-0 flex-1 text-sm`,
} as const;
