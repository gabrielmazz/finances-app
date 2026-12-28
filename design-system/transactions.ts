import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';

export const PAYMENT_CHOICE_CLASS_NAMES = {
	card: `${LUMUS_CLASS_NAMES.control} w-full px-4 py-3`,
	group: 'min-h-12 w-full flex-row flex-wrap items-stretch',
	option:
		'min-h-touch min-w-0 flex-1 items-center gap-2.5',
	label:
		`${LUMUS_CLASS_NAMES.body} min-w-0 flex-1 text-sm font-medium data-[checked=true]:text-slate-900 dark:data-[checked=true]:text-slate-100`,
	indicator:
		'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-slate-400 bg-white data-[checked=true]:border-lumus-accent dark:border-slate-500 dark:bg-slate-950 dark:data-[checked=true]:border-lumus-accent-dark',
	icon:
		'h-2.5 w-2.5 shrink-0 rounded-full fill-lumus-accent text-lumus-accent dark:fill-lumus-accent-dark dark:text-lumus-accent-dark',
} as const;
