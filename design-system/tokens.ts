/**
 * Lumus visual contracts.
 *
 * Tailwind/NativeWind classes are the canonical presentation API. Resolved
 * values in `LUMUS_RUNTIME_COLORS` exist only for native, canvas, SVG and
 * third-party APIs that cannot consume `className`.
 */

const CATEGORY_PLACEHOLDER_COLOR = '#505D74';
const TEXT_PLACEHOLDER_COLOR = '#5A6A7F';

export const LUMUS_RUNTIME_COLORS = {
	light: {
		canvas: '#F8FAFC',
		surface: '#FFFFFF',
		surfaceMuted: '#F8FAFC',
		elevatedSurface: '#FFFFFF',
		border: '#E2E8F0',
		text: '#0F172A',
		textMuted: '#64748B',
		textPlaceholder: TEXT_PLACEHOLDER_COLOR,
		categoryPlaceholder: CATEGORY_PLACEHOLDER_COLOR,
		accent: '#FACC15',
		accentStrong: '#CA8A04',
		onAccent: '#0F172A',
		income: '#059669',
		expense: '#DC2626',
		focus: '#CA8A04',
		controlTrack: '#CBD5E1',
		infoBorder: '#E2E8F0',
		infoSurface: '#FFFFFF',
		skeleton: '#E2E8F0',
		skeletonMuted: '#F1F5F9',
		skeletonHighlight: 'rgba(255,255,255,0.55)',
		skeletonMutedHighlight: 'rgba(255,255,255,0.70)',
	},
	dark: {
		canvas: '#020617',
		surface: '#0B1225',
		surfaceMuted: '#111B31',
		elevatedSurface: '#081120',
		border: '#1E293B',
		text: '#F8FAFC',
		textMuted: '#94A3B8',
		textPlaceholder: TEXT_PLACEHOLDER_COLOR,
		categoryPlaceholder: CATEGORY_PLACEHOLDER_COLOR,
		accent: '#FDE047',
		accentStrong: '#FACC15',
		onAccent: '#0F172A',
		income: '#34D399',
		expense: '#F87171',
		focus: '#FDE047',
		controlTrack: '#334155',
		infoBorder: 'rgba(148,163,184,0.14)',
		infoSurface: 'rgba(15,23,42,0.78)',
		skeleton: 'rgba(30,41,59,0.96)',
		skeletonMuted: 'rgba(15,23,42,0.88)',
		skeletonHighlight: 'rgba(255,255,255,0.12)',
		skeletonMutedHighlight: 'rgba(255,255,255,0.09)',
	},
} as const;

export const LUMUS_FINANCIAL_GRADIENTS = {
	negative: ['#7F1D1D', '#EF4444'],
	positive: ['#065F46', '#10B981'],
} as const;

export const LUMUS_MANDATORY_MOVEMENT_COLORS = {
	gain: {
		light: { accent: '#4D7C0F', surface: '#F7FEE7', border: '#D9F99D', line: 'rgba(77, 124, 15, 0.28)' },
		dark: { accent: '#A3E635', surface: 'rgba(163, 230, 53, 0.12)', border: 'rgba(163, 230, 53, 0.3)', line: 'rgba(163, 230, 53, 0.3)' },
		gradient: ['#365314', '#84CC16'] as [string, string],
	},
	expense: {
		light: { accent: '#BE123C', surface: '#FFF1F2', border: '#FECDD3', line: 'rgba(190, 18, 60, 0.28)' },
		dark: { accent: '#FDA4AF', surface: 'rgba(251, 113, 133, 0.12)', border: 'rgba(251, 113, 133, 0.3)', line: 'rgba(251, 113, 133, 0.3)' },
		gradient: ['#881337', '#FB7185'] as [string, string],
	},
} as const;

export const LUMUS_MANDATORY_PENDING_COLORS = {
	gain: {
		light: { accent: '#0369A1', surface: '#F0F9FF', border: '#BAE6FD', line: 'rgba(14, 165, 233, 0.3)' },
		dark: { accent: '#38BDF8', surface: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.3)', line: 'rgba(56, 189, 248, 0.3)' },
		gradient: ['#075985', '#38BDF8'] as [string, string],
	},
	expense: {
		light: { accent: '#C2410C', surface: '#FFF7ED', border: '#FED7AA', line: 'rgba(249, 115, 22, 0.3)' },
		dark: { accent: '#FB923C', surface: 'rgba(251, 146, 60, 0.12)', border: 'rgba(251, 146, 60, 0.3)', line: 'rgba(251, 146, 60, 0.3)' },
		gradient: ['#9A3412', '#F97316'] as [string, string],
	},
} as const;

export function getLumusMandatoryMovementTone(
	type: 'expense' | 'gain',
	isDarkMode: boolean,
	status: 'pending' | 'confirmed' = 'confirmed',
) {
	const movementColors = status === 'pending'
		? LUMUS_MANDATORY_PENDING_COLORS[type]
		: LUMUS_MANDATORY_MOVEMENT_COLORS[type];
	const palette = isDarkMode ? movementColors.dark : movementColors.light;
	return {
		accentColor: palette.accent,
		amountColor: palette.accent,
		lineColor: palette.line,
		iconGradient: movementColors.gradient,
		cardGradient: movementColors.gradient,
		gradient: movementColors.gradient,
		backgroundColor: palette.surface,
		borderColor: palette.border,
	};
}

const LUMUS_INVESTMENT_BASE_TONE = {
	accentColor: '#EC4899',
	amountColor: '#EC4899',
	lineColor: 'rgba(236, 72, 153, 0.3)',
	iconGradient: ['#9D174D', '#F472B6'] as [string, string],
	cardGradient: ['#831843', '#DB2777'] as [string, string],
};

// [[Ajuste de Saldo]]: marrom e vermelho identificam correções do saldo bancário.
export const LUMUS_BALANCE_ADJUSTMENT_TONE = {
	accentColor: LUMUS_MANDATORY_PENDING_COLORS.expense.gradient[0],
	amountColor: LUMUS_FINANCIAL_GRADIENTS.negative[1],
	lineColor: 'rgba(143, 45, 34, 0.32)',
	iconGradient: [LUMUS_MANDATORY_PENDING_COLORS.expense.gradient[0], LUMUS_FINANCIAL_GRADIENTS.negative[1]] as [string, string],
	cardGradient: [LUMUS_MANDATORY_PENDING_COLORS.expense.gradient[0], LUMUS_FINANCIAL_GRADIENTS.negative[0]] as [string, string],
};

export const LUMUS_CREDIT_MOVEMENT_TONE = {
	accentColor: LUMUS_INVESTMENT_BASE_TONE.cardGradient[1],
	amountColor: LUMUS_INVESTMENT_BASE_TONE.cardGradient[1],
	lineColor: LUMUS_INVESTMENT_BASE_TONE.lineColor,
	iconGradient: LUMUS_INVESTMENT_BASE_TONE.iconGradient,
	cardGradient: LUMUS_INVESTMENT_BASE_TONE.cardGradient,
};

export const LUMUS_CASH_RESCUE_TONE = {
	accentColor: '#06B6D4',
	amountColor: '#06B6D4',
	lineColor: 'rgba(6, 182, 212, 0.3)',
	iconGradient: ['#0E7490', '#22D3EE'] as [string, string],
	cardGradient: ['#0E7490', '#22D3EE'] as [string, string],
};

export const LUMUS_BANK_TRANSFER_TONE = {
	accentColor: '#F59E0B',
	amountColor: '#F59E0B',
	lineColor: 'rgba(245, 158, 11, 0.3)',
	iconGradient: ['#92400E', '#F59E0B'] as [string, string],
	cardGradient: ['#78350F', '#F59E0B'] as [string, string],
};

export const LUMUS_CASH_DEPOSIT_TONE = {
	accentColor: LUMUS_MANDATORY_PENDING_COLORS.gain.light.accent,
	amountColor: LUMUS_MANDATORY_PENDING_COLORS.gain.light.accent,
	lineColor: LUMUS_MANDATORY_PENDING_COLORS.gain.light.line,
	iconGradient: LUMUS_MANDATORY_PENDING_COLORS.gain.gradient,
	cardGradient: LUMUS_MANDATORY_PENDING_COLORS.gain.gradient,
};

export const LUMUS_LAYOUT_TOKENS = {
	contentMaxWidth: 1180,
	compactBreakpoint: 1024,
	minimumTouchTarget: 44,
	heroMinimumHeight: 250,
	heroViewportRatio: 0.28,
} as const;

// Standard height for the bank, category and registered entries sheets.
export const LUMUS_SELECTOR_SNAP_POINTS = [72];

export const LUMUS_OVERLAY_Z_INDEX = {
	webDropdown: 10_000,
} as const;

export const LUMUS_CHART_COLORS = [
	'#FACC15',
	'#F59E0B',
	'#FDE047',
	'#EAB308',
	'#FBBF24',
	'#CA8A04',
	'#FCD34D',
	'#D97706',
] as const;

export const LUMUS_NAVIGATION_COLORS = {
	light: {
		layers: ['#FFF7CC', '#FDE68A', '#FACC15'],
		accent: '#A16207',
		button: '#A16207',
		buttonOpen: '#854D0E',
	},
	dark: {
		layers: ['#1F1808', '#8A6A0A', '#FACC15'],
		accent: '#FACC15',
		button: '#E2E8F0',
		buttonOpen: '#FEF08A',
	},
} as const;

export const LUMUS_NAVIGATION_CLASS_NAMES = {
	menuLabel: 'text-xs font-bold uppercase tracking-label',
} as const;

export const LUMUS_HERO_COLORS = {
	light: ['#FFE58A', '#D97706', '#EAB308'],
	dark: ['#F8BD0C', '#FACC15', '#FEFE59'],
	text: '#FFFFFF',
} as const;

const LUMUS_PURPLE_BANK_COLOR = '#9333EA';

export const LUMUS_BANK_COLOR_PRESETS = [
	{ label: 'Azul', value: '#2563EB' },
	{ label: 'Verde', value: '#10B981' },
	{ label: 'Vermelho', value: '#EF4444' },
	{ label: 'Amarelo', value: '#FACC15' },
	{ label: 'Roxo', value: LUMUS_PURPLE_BANK_COLOR },
	{ label: 'Cinza', value: '#6B7280' },
	{ label: 'Laranja', value: '#F97316' },
	{ label: 'Rosa', value: '#EC4899' },
	{ label: 'Turquesa', value: '#14B8A6' },
	{ label: 'Marrom', value: '#A0522D' },
	{ label: 'Dourado', value: '#FFD700' },
	{ label: 'Prata', value: '#C0C0C0' },
	{ label: 'Verde Limão', value: '#32CD32' },
	{ label: 'Azul Celeste', value: '#87CEEB' },
	{ label: 'Vinho', value: '#800000' },
	{ label: 'Roxo Claro', value: '#D8BFD8' },
	{ label: 'Cinza Escuro', value: '#374151' },
	{ label: 'Azul Marinho', value: '#000080' },
] as const;

export const LUMUS_INVESTMENT_MOVEMENT_TONES = {
	deposit: {
		accentColor: LUMUS_INVESTMENT_BASE_TONE.accentColor,
		amountColor: LUMUS_FINANCIAL_GRADIENTS.negative[1],
		lineColor: LUMUS_INVESTMENT_BASE_TONE.lineColor,
		iconGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[1], LUMUS_FINANCIAL_GRADIENTS.negative[1]] as [string, string],
		cardGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[0], LUMUS_RUNTIME_COLORS.light.expense] as [string, string],
	},
	redemption: {
		accentColor: LUMUS_INVESTMENT_BASE_TONE.accentColor,
		amountColor: LUMUS_FINANCIAL_GRADIENTS.positive[1],
		lineColor: LUMUS_INVESTMENT_BASE_TONE.lineColor,
		iconGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[1], LUMUS_FINANCIAL_GRADIENTS.positive[1]] as [string, string],
		cardGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[0], LUMUS_RUNTIME_COLORS.light.income] as [string, string],
	},
	balanceUpdate: {
		accentColor: LUMUS_INVESTMENT_BASE_TONE.accentColor,
		amountColor: LUMUS_PURPLE_BANK_COLOR,
		lineColor: LUMUS_INVESTMENT_BASE_TONE.lineColor,
		iconGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[1], LUMUS_PURPLE_BANK_COLOR] as [string, string],
		cardGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[0], LUMUS_PURPLE_BANK_COLOR] as [string, string],
	},
	distribution: {
		accentColor: LUMUS_INVESTMENT_BASE_TONE.accentColor,
		amountColor: LUMUS_MANDATORY_PENDING_COLORS.expense.gradient[1],
		lineColor: LUMUS_INVESTMENT_BASE_TONE.lineColor,
		iconGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[1], LUMUS_MANDATORY_PENDING_COLORS.expense.dark.accent] as [string, string],
		cardGradient: [LUMUS_INVESTMENT_BASE_TONE.cardGradient[0], LUMUS_MANDATORY_PENDING_COLORS.expense.gradient[1]] as [string, string],
	},
} as const;

export const LUMUS_FONT_STACKS = {
	sans: 'Arimo, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;

export const LUMUS_ALERT_COLORS = {
	error: '#DC2626',
	warn: '#D97706',
	info: '#2563EB',
	success: '#16A34A',
	text: '#FFFFFF',
} as const;

export const LUMUS_MONTH_SERIES_COLORS = {
	light: [
		LUMUS_ALERT_COLORS.info,
		LUMUS_NAVIGATION_COLORS.light.accent,
		LUMUS_RUNTIME_COLORS.light.expense,
		LUMUS_RUNTIME_COLORS.light.income,
	],
	dark: [
		LUMUS_ALERT_COLORS.info,
		LUMUS_NAVIGATION_COLORS.dark.accent,
		LUMUS_RUNTIME_COLORS.dark.expense,
		LUMUS_RUNTIME_COLORS.dark.income,
	],
} as const;

export const LUMUS_CLASS_NAMES = {
	screen: 'flex-1 bg-slate-50 dark:bg-slate-950',
	surfaceFill: 'bg-white dark:bg-slate-950',
	surface: 'border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950',
	surfaceMuted: 'border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900',
	heading: 'text-slate-900 dark:text-slate-100',
	body: 'text-slate-700 dark:text-slate-300',
	helper: 'text-slate-500 dark:text-slate-400',
	label: 'text-slate-700 dark:text-slate-300',
	inputText: 'text-slate-900 placeholder:text-slate-500 dark:text-slate-100 dark:placeholder:text-slate-500',
	inputInteraction:
		'web:transition web:duration-fast web:hover:border-lumus-accent web:hover:ring-2 web:hover:ring-lumus-accent dark:web:hover:border-lumus-accent-dark dark:web:hover:ring-lumus-accent-dark disabled:web:hover:border-slate-200 disabled:web:hover:ring-0 dark:disabled:web:hover:border-slate-800',
	inputHoverState:
		'web:border-lumus-accent web:ring-2 web:ring-lumus-accent dark:web:border-lumus-accent-dark dark:web:ring-lumus-accent-dark',
	focusRing:
		'web:focus:border-lumus-accent web:focus:ring-2 web:focus:ring-lumus-accent web:focus-visible:border-lumus-accent web:focus-visible:ring-2 web:focus-visible:ring-lumus-accent data-[focus=true]:border-lumus-accent data-[focus-visible=true]:web:ring-2 data-[focus-visible=true]:web:ring-lumus-accent',
	control:
		'min-h-control rounded-control border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950',
	controlCompact:
		'h-10 rounded-control border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 web:border web:border-slate-200 dark:web:border-slate-800',
	textarea:
		'h-textarea rounded-control border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 web:border web:border-slate-200 dark:web:border-slate-800',
	card: 'rounded-card border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950',
	cardTinted:
		'rounded-control border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/80',
	cardBordered: 'rounded-control border border-slate-200 dark:border-slate-800',
	modal: 'rounded-modal border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950',
	drawer: 'rounded-l-modal border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950',
	primaryButton:
		'min-h-touch rounded-control border-0 bg-lumus-accent text-white data-[hover=true]:bg-lumus-accent-hover data-[active=true]:bg-lumus-accent-pressed web:outline-none web:focus-visible:ring-2 web:focus-visible:ring-lumus-focus web:focus-visible:ring-offset-2 disabled:opacity-50 data-[disabled=true]:opacity-50',
	primaryButtonText: 'font-bold text-white',
	secondaryButton:
		'min-h-touch rounded-control border border-slate-300 bg-slate-200 text-slate-700 data-[hover=true]:bg-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:data-[hover=true]:bg-slate-700',
	errorText: 'text-red-600 dark:text-red-400',
	warningText: 'text-amber-700 dark:text-amber-300',
	successText: 'text-emerald-600 dark:text-emerald-400',
	incomeText: 'text-lumus-income-light dark:text-lumus-income-dark',
	expenseText: 'text-lumus-expense-light dark:text-lumus-expense-dark',
	iconButton:
		'h-touch w-touch items-center justify-center rounded-control border-0 web:outline-none web:focus-visible:ring-2 web:focus-visible:ring-lumus-focus',
	divider: 'border-slate-200 dark:border-slate-800',
} as const;

export const LUMUS_FORM_CLASS_NAMES = {
	label: `mb-2 ml-1 text-xs font-bold uppercase tracking-label ${LUMUS_CLASS_NAMES.label}`,
	inlineLabel: `text-xs font-bold uppercase tracking-label ${LUMUS_CLASS_NAMES.label}`,
	input: `${LUMUS_CLASS_NAMES.control} ${LUMUS_CLASS_NAMES.inputText} ${LUMUS_CLASS_NAMES.inputInteraction} ${LUMUS_CLASS_NAMES.focusRing} px-3 web:h-control web:bg-transparent`,
	textarea: `${LUMUS_CLASS_NAMES.textarea} ${LUMUS_CLASS_NAMES.inputText} ${LUMUS_CLASS_NAMES.inputInteraction} ${LUMUS_CLASS_NAMES.focusRing}`,
	helper: `mt-2 text-sm ${LUMUS_CLASS_NAMES.helper}`,
	error: `mt-2 text-sm ${LUMUS_CLASS_NAMES.errorText}`,
	section: `${LUMUS_CLASS_NAMES.card} px-4 py-4`,
	submit: `mt-6 ${LUMUS_CLASS_NAMES.primaryButton}`,
	selectMenu:
		'w-full overflow-hidden rounded-control border border-slate-200 bg-white p-1 shadow-overlay dark:border-slate-800 dark:bg-slate-950',
	selectOption:
		'min-h-touch flex-row items-center rounded-xl px-3 py-2.5 web:transition-colors web:duration-fast web:hover:bg-slate-100 dark:web:hover:bg-slate-800',
	selectOptionSelected: 'bg-slate-100 dark:bg-slate-800',
	selectOptionDisabled: 'opacity-50',
} as const;
