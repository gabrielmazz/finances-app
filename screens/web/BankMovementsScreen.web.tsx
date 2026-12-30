import { formatMovementDate, financialTime, toFinancialCivilDate } from '@/utils/financialCivilDate';
import { civilDay } from '@/domain/mandatory';
import { CASH_HISTORY_ID, hasAmbiguousMovementIds, isIncomeOrExpenseTotal } from '@/domain/movements';
import { sumCents } from '@/domain/money';
import { useMovementList } from '@/hooks/useMovementList';
import { useMovementSubmit } from '@/hooks/useMovementSubmit';
import { useCreditCardOutstanding } from '@/hooks/useCreditCardOutstanding';
import { errorMessage as movementErrorMessage } from '@/application/errors';
import { showFeatureUnavailable } from '@/components/app/feature-unavailable';

import type { MovementRecord } from '@/types/bankMovements';
import { useSession } from '@/hooks/useSession';

// Composição completa do extrato para o navegador. A tela mobile permanece
// independente; esta variante concentra hero, selector de banco e layout Web.
import type { RecentMovementsProps } from '@/components/uiverse/banks/recent-movements-types';
import React from 'react';

import MovementDetailCard from '@/components/web/dashboard/movement-detail-card';
import {
MANTINE_MOVEMENT_TABS_CLASS_NAMES,
MANTINE_MOVEMENT_TABS_CSS_VARIABLES,
	MANTINE_SELECTED_PILL_STYLES,
MANTINE_TAGS_INPUT_CLASS_NAMES,
MANTINE_TAGS_INPUT_CLEAR_BUTTON_STYLE,
getMantineTabsStyles,
getMantineTagsInputStyles,
} from '@/design-system/mantine';
import { getLumusMandatoryMovementTone,LUMUS_BALANCE_ADJUSTMENT_TONE,LUMUS_BANK_TRANSFER_TONE,LUMUS_CASH_DEPOSIT_TONE,LUMUS_CASH_RESCUE_TONE,LUMUS_CREDIT_MOVEMENT_TONE,LUMUS_INVESTMENT_MOVEMENT_TONES,LUMUS_RUNTIME_COLORS } from '@/design-system/tokens';
import { MantineProvider,Tabs as MantineTabs,Pill,TagsInput,type OptionsFilter } from '@mantine/core';
import '@mantine/core/styles.css';
import { useLocalSearchParams } from 'expo-router';
import {
KeyboardAvoidingView,
Platform,
Pressable,
Image as RNImage,
RefreshControl,
ScrollView,
StatusBar,
TouchableOpacity,
View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

// Componentes de UI
import { Button,ButtonSpinner,ButtonText } from '@/components/ui/button';
import { Heading } from '@/components/ui/heading';
import { HStack } from '@/components/ui/hstack';
import {
ArrowDownIcon,
ArrowUpIcon,
CalendarDaysIcon,
ChevronDownIcon,
ChevronUpIcon,
ChevronsUpDownIcon,
DownloadIcon,
EditIcon,
Icon,
RepeatIcon,
TrashIcon,
} from '@/components/ui/icon';
import { Input,InputField } from '@/components/ui/input';
import WebSelectField from '@/components/web/shared/web-select-field';
import {
Modal,
ModalBackdrop,
ModalBody,
ModalCloseButton,
ModalContent,
ModalFooter,
ModalHeader,
ModalTitle,
} from '@/components/ui/modal';
import { Popover,PopoverBackdrop,PopoverBody,PopoverContent } from '@/components/ui/popover';
import { Text } from '@/components/ui/text';
import { Textarea,TextareaInput } from '@/components/ui/textarea';
import { VStack } from '@/components/ui/vstack';

import BankActionsheetSelector,{ type BankActionsheetOption } from '@/components/uiverse/banks/bank-actionsheet-selector';
import BankMovementsDailyAreaChart from '@/components/uiverse/banks/bank-movements-daily-area-chart';
import { showNotifierAlert } from '@/components/uiverse/feedback/notifier-alert';
import Navigator from '@/components/uiverse/navigation/navigator';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import { HIDDEN_VALUE_PLACEHOLDER,useValueVisibility } from '@/contexts/ValueVisibilityContext';

import {
CASH_CARD_COLOR,
buildBankCardPalette,
} from '@/components/uiverse/banks/bank-card-surface';
import DatePickerField from '@/components/uiverse/shared/date-picker';

import { useBankMovementsRequest } from '@/hooks/useBankMovementsRequest';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import type { TagIconSelection } from '@/hooks/useTagIcons';
import { TagIcon } from '@/hooks/useTagIcons';
import { RedemptionTerm,redemptionTermLabels } from '@/utils/finance';
import { APP_ROUTE_PATHS, navigateToHomeDashboard, navigateToRoute } from '@/utils/navigation';
import { buildPdfFileName } from '@/utils/pdfFileName';
import { exportHtmlReport } from '@/utils/reportExport';
import { Info,Tags as TagsIcon } from 'lucide-react-native';

// Importação do SVG de ilustração
import BankMovementsIllustration from '../../assets/UnDraw/bankMovementsScreen.svg';

type DisplayTimestamp = {
	toDate?: () => Date;
};

type PendingMovementAction =
	| { type: 'reverse-movement'; movement: MovementRecord }
	| { type: 'reverse-adjustment'; movement: MovementRecord }
	| { type: 'reverse-pair'; movement: MovementRecord }
	| { type: 'revert-balance-adjustment'; movement: MovementRecord; clientActionId: string }
	| { type: 'edit-standard-movement'; movement: MovementRecord }
	| { type: 'delete-standard-movement'; movement: MovementRecord }
	| { type: 'delete-finance-investment'; movement: MovementRecord }
	| { type: 'revert-cash-rescue'; movement: MovementRecord }
	| { type: 'settle-credit'; movement: MovementRecord }
	| { type: 'reverse-credit-payment'; movement: MovementRecord }
	| { type: 'reverse-mandatory'; movement: MovementRecord }
	| { type: 'revert-investment-deposit'; movement: MovementRecord }
	| { type: 'revert-investment-redemption'; movement: MovementRecord }
	| { type: 'revert-investment-sync'; movement: MovementRecord };

type MovementFilter = 'all' | 'expense' | 'gain';
type TimelineMovementToneKey =
	| 'balanceAdjustment'
	| 'credit'
	| 'gain'
	| 'expense'
	| 'mandatoryGain'
	| 'mandatoryExpense'
	| 'bankTransfer'
	| 'investmentRedemption'
	| 'investmentDistribution'
	| 'investmentDeposit'
	| 'cashRescue'
	| 'cashDeposit'
	| 'investmentSync';

type TimelineMovementTone = {
	accentColor: string;
	amountColor: string;
	lineColor: string;
	iconGradient: [string, string];
	cardGradient: [string, string];
};

type MovementTagMetadata = {
	name: string | null;
	icon: TagIconSelection | null;
};

type AvailableTagFilterOption = {
	id: string;
	label: string;
	icon: TagIconSelection | null;
	movementCount: number;
};

type BankOption = BankActionsheetOption;

const movementFilterOptions: Array<{
	value: MovementFilter;
	label: string;
	icon: typeof ChevronsUpDownIcon;
}> = [
		{ value: 'gain', label: 'Ganhos', icon: ArrowUpIcon },
		{ value: 'expense', label: 'Gastos', icon: ArrowDownIcon },
		{ value: 'all', label: 'Todos', icon: ChevronsUpDownIcon },
	];

const redemptionOptions: { value: RedemptionTerm; label: string }[] = [
	{ value: 'anytime', label: redemptionTermLabels.anytime },
	{ value: '1m', label: redemptionTermLabels['1m'] },
	{ value: '3m', label: redemptionTermLabels['3m'] },
	{ value: '6m', label: redemptionTermLabels['6m'] },
	{ value: '1y', label: redemptionTermLabels['1y'] },
	{ value: '2y', label: redemptionTermLabels['2y'] },
	{ value: '3y', label: redemptionTermLabels['3y'] },
];

const formatCurrencyBRLBase = (valueInCents: number) =>
	new Intl.NumberFormat('pt-BR', {
		style: 'currency',
		currency: 'BRL',
		minimumFractionDigits: 2,
	}).format((valueInCents ?? 0) / 100);

const extractDigits = (value: string) => value.replace(/\D/g, '');

const formatCurrencyInputValue = (value: string) => {
	const digits = extractDigits(value);
	if (!digits) {
		return { display: '', cents: null as number | null };
	}

	const cents = Number(digits);
	return {
		display: formatCurrencyBRLBase(cents),
		cents,
	};
};

const sanitizeNumberInput = (value: string) => value.replace(/[^\d.,]/g, '');

const formatDateToBR = (date: Date) => {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${day}/${month}/${year}`;
};

const parseDateFromBR = (value: string) => {
	const [day, month, year] = value.split('/');
	if (!day || !month || !year) {
		return null;
	}

	const parsedDay = Number(day);
	const parsedMonth = Number(month);
	const parsedYear = Number(year);

	if (
		Number.isNaN(parsedDay) ||
		Number.isNaN(parsedMonth) ||
		Number.isNaN(parsedYear) ||
		parsedDay <= 0 ||
		parsedMonth <= 0 ||
		parsedMonth > 12 ||
		parsedYear < 1900
	) {
		return null;
	}

	const dateInstance = new Date(parsedYear, parsedMonth - 1, parsedDay);

	if (
		dateInstance.getDate() !== parsedDay ||
		dateInstance.getMonth() + 1 !== parsedMonth ||
		dateInstance.getFullYear() !== parsedYear
	) {
		return null;
	}

	return dateInstance;
};

const getMovementMonthBounds = (focusDate?: string | string[]) => {
	const now = parseDateFromBR(Array.isArray(focusDate) ? focusDate[0] : focusDate ?? '') ?? new Date();
	const start = new Date(now.getFullYear(), now.getMonth(), 1);
	const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
	return {
		start,
		end,
	};
};

type PeriodSummaryPdfMetric = {
	label: string;
	value: string;
	helper?: string;
	tone?: 'gain' | 'expense' | 'neutral';
};

type PeriodSummaryPdfMovement = {
	id: string;
	name: string;
	typeLabel: string;
	dateLabel: string;
	tagLabel: string;
	sourceLabel: string;
	description: string;
	amountLabel: string;
	amountTone: 'gain' | 'expense' | 'neutral';
};

type PeriodSummaryPdfParams = {
	accountKindLabel: string;
	accountName: string;
	periodLabel: string;
	generatedAtLabel: string;
	filterLabel: string;
	filterDescription: string;
	summaryPrimaryBalanceLabel: string;
	summaryPrimaryBalanceValue: string;
	summaryPrimaryBalanceHelper: string;
	generalMetrics: PeriodSummaryPdfMetric[];
	filteredMetrics: PeriodSummaryPdfMetric[];
	movements: PeriodSummaryPdfMovement[];
	cardBaseColor: string;
	cardGlowColor: string;
	cardHighlightColor: string;
	privacyNotice: string | null;
};

const escapeHtml = (value: string | number | null | undefined) =>
	String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

const buildPeriodSummaryPdfHtml = ({
	accountKindLabel,
	accountName,
	periodLabel,
	generatedAtLabel,
	filterLabel,
	filterDescription,
	summaryPrimaryBalanceLabel,
	summaryPrimaryBalanceValue,
	summaryPrimaryBalanceHelper,
	generalMetrics,
	filteredMetrics,
	movements,
	cardBaseColor,
	cardGlowColor,
	cardHighlightColor,
	privacyNotice,
}: PeriodSummaryPdfParams) => {
	const renderMetricCard = (metric: PeriodSummaryPdfMetric) => `
		<div class="metric-card ${metric.tone ?? 'neutral'}">
			<div class="metric-label">${escapeHtml(metric.label)}</div>
			<div class="metric-value">${escapeHtml(metric.value)}</div>
			${metric.helper ? `<div class="metric-helper">${escapeHtml(metric.helper)}</div>` : ''}
		</div>
	`;

	const renderMovementRow = (movement: PeriodSummaryPdfMovement, index: number) => `
		<tr>
			<td class="index-cell">${String(index + 1).padStart(2, '0')}</td>
			<td>
				<div class="movement-title">${escapeHtml(movement.name)}</div>
				<div class="movement-description">${escapeHtml(movement.description)}</div>
			</td>
			<td>
				<div class="table-main">${escapeHtml(movement.typeLabel)}</div>
				<div class="table-muted">${escapeHtml(movement.tagLabel)}</div>
			</td>
			<td>
				<div class="table-main">${escapeHtml(movement.dateLabel)}</div>
				<div class="table-muted">${escapeHtml(movement.sourceLabel)}</div>
			</td>
			<td class="amount-cell ${movement.amountTone}">${escapeHtml(movement.amountLabel)}</td>
		</tr>
	`;

	return `
		<!doctype html>
		<html lang="pt-BR">
		<head>
			<meta charset="utf-8" />
			<meta name="viewport" content="width=device-width, initial-scale=1" />
			<style>
				@page {
					size: A4;
					margin: 24px;
				}

				* {
					box-sizing: border-box;
				}

				body {
					margin: 0;
					background: #f8fafc;
					color: #0f172a;
					font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif;
					font-size: 12px;
					line-height: 1.45;
				}

				.report {
					background: #ffffff;
					border: 1px solid #e2e8f0;
					border-radius: 24px;
					overflow: hidden;
				}

				.hero {
					position: relative;
					padding: 28px 30px 30px;
					color: #ffffff;
					background:
						radial-gradient(circle at 85% 8%, ${cardHighlightColor} 0, transparent 34%),
						radial-gradient(circle at 18% 0%, ${cardGlowColor} 0, transparent 28%),
						linear-gradient(135deg, ${cardBaseColor}, #0f172a);
				}

				.hero-grid {
					display: grid;
					grid-template-columns: 1.4fr 0.8fr;
					gap: 22px;
					align-items: end;
				}

				.eyebrow {
					margin: 0 0 8px;
					color: rgba(255,255,255,0.74);
					font-size: 10px;
					font-weight: 800;
					text-transform: uppercase;
				}

				h1 {
					margin: 0;
					font-size: 28px;
					line-height: 1.08;
				}

				.hero-detail {
					margin-top: 10px;
					color: rgba(255,255,255,0.78);
					font-size: 12px;
				}

				.hero-panel {
					border: 1px solid rgba(255,255,255,0.22);
					border-radius: 18px;
					background: rgba(255,255,255,0.12);
					padding: 16px;
				}

				.hero-panel .label {
					color: rgba(255,255,255,0.74);
					font-size: 10px;
					font-weight: 800;
					text-transform: uppercase;
				}

				.hero-panel .value {
					margin-top: 5px;
					font-size: 22px;
					font-weight: 800;
				}

				.hero-panel .helper {
					margin-top: 6px;
					color: rgba(255,255,255,0.78);
					font-size: 11px;
				}

				.content {
					padding: 24px 30px 30px;
				}

				.notice {
					margin-bottom: 16px;
					border: 1px solid #fde68a;
					border-radius: 14px;
					background: #fffbeb;
					color: #92400e;
					padding: 11px 13px;
					font-size: 11px;
					font-weight: 700;
				}

				.section {
					margin-top: 22px;
				}

				.section:first-child {
					margin-top: 0;
				}

				.section-header {
					display: flex;
					justify-content: space-between;
					gap: 16px;
					align-items: flex-end;
					margin-bottom: 11px;
				}

				h2 {
					margin: 0;
					font-size: 15px;
					letter-spacing: 0;
				}

				.section-caption {
					margin: 3px 0 0;
					color: #64748b;
					font-size: 11px;
				}

				.badge {
					display: inline-block;
					border: 1px solid #e2e8f0;
					border-radius: 999px;
					background: #f8fafc;
					color: #334155;
					padding: 7px 10px;
					font-size: 10px;
					font-weight: 800;
				}

				.metric-grid {
					display: grid;
					grid-template-columns: repeat(3, 1fr);
					gap: 10px;
				}

				.metric-card {
					min-height: 82px;
					border: 1px solid #e2e8f0;
					border-radius: 16px;
					background: #f8fafc;
					padding: 13px;
				}

				.metric-card.gain {
					background: #ecfdf5;
					border-color: #bbf7d0;
				}

				.metric-card.expense {
					background: #fef2f2;
					border-color: #fecaca;
				}

				.metric-label {
					color: #64748b;
					font-size: 10px;
					font-weight: 800;
					text-transform: uppercase;
				}

				.metric-value {
					margin-top: 7px;
					color: #0f172a;
					font-size: 17px;
					font-weight: 850;
				}

				.metric-card.gain .metric-value,
				.amount-cell.gain {
					color: #047857;
				}

				.metric-card.expense .metric-value,
				.amount-cell.expense {
					color: #b91c1c;
				}

				.metric-helper {
					margin-top: 4px;
					color: #64748b;
					font-size: 10px;
				}

				table {
					width: 100%;
					border-collapse: separate;
					border-spacing: 0;
					border: 1px solid #e2e8f0;
					border-radius: 16px;
					overflow: hidden;
				}

				thead th {
					background: #f1f5f9;
					color: #475569;
					font-size: 10px;
					font-weight: 850;
					padding: 10px 11px;
					text-align: left;
					text-transform: uppercase;
				}

				tbody td {
					border-top: 1px solid #e2e8f0;
					padding: 12px 11px;
					vertical-align: top;
				}

				tr {
					page-break-inside: avoid;
				}

				.index-cell {
					width: 42px;
					color: #94a3b8;
					font-weight: 800;
				}

				.movement-title {
					font-size: 12px;
					font-weight: 850;
					color: #0f172a;
				}

				.movement-description,
				.table-muted {
					margin-top: 3px;
					color: #64748b;
					font-size: 10px;
				}

				.table-main {
					font-weight: 750;
					color: #0f172a;
				}

				.amount-cell {
					width: 108px;
					text-align: right;
					white-space: nowrap;
					font-size: 12px;
					font-weight: 850;
					color: #0f172a;
				}

				.empty-state {
					border: 1px dashed #cbd5e1;
					border-radius: 16px;
					background: #f8fafc;
					color: #64748b;
					padding: 18px;
					text-align: center;
				}

				.footer {
					margin-top: 26px;
					border-top: 1px solid #e2e8f0;
					padding-top: 13px;
					color: #94a3b8;
					font-size: 10px;
				}
			</style>
		</head>
		<body>
			<main class="report">
				<section class="hero">
					<div class="hero-grid">
						<div>
							<p class="eyebrow">Lumus Finanças · ${escapeHtml(accountKindLabel)}</p>
							<h1>${escapeHtml(accountName)}</h1>
							<div class="hero-detail">
								${escapeHtml(periodLabel)} · Gerado em ${escapeHtml(generatedAtLabel)}
							</div>
						</div>

						<div class="hero-panel">
							<div class="label">${escapeHtml(summaryPrimaryBalanceLabel)}</div>
							<div class="value">${escapeHtml(summaryPrimaryBalanceValue)}</div>
							<div class="helper">${escapeHtml(summaryPrimaryBalanceHelper)}</div>
						</div>
					</div>
				</section>

				<section class="content">
					${privacyNotice ? `<div class="notice">${escapeHtml(privacyNotice)}</div>` : ''}

					<section class="section">
						<div class="section-header">
							<div>
								<h2>Resumo geral do período</h2>
								<p class="section-caption">Totais do banco ou dinheiro para todo o período selecionado.</p>
							</div>
							<span class="badge">${escapeHtml(periodLabel)}</span>
						</div>
						<div class="metric-grid">
							${generalMetrics.map(renderMetricCard).join('')}
						</div>
					</section>

					<section class="section">
						<div class="section-header">
							<div>
								<h2>Resumo filtrado</h2>
								<p class="section-caption">${escapeHtml(filterDescription)}</p>
							</div>
							<span class="badge">${escapeHtml(filterLabel)}</span>
						</div>
						<div class="metric-grid">
							${filteredMetrics.map(renderMetricCard).join('')}
						</div>
					</section>

					<section class="section">
						<div class="section-header">
							<div>
								<h2>Movimentações incluídas</h2>
								<p class="section-caption">Lista gerada a partir do mesmo filtro aplicado na tela.</p>
							</div>
							<span class="badge">${movements.length} item(ns)</span>
						</div>

						${movements.length > 0
			? `
								<table>
									<thead>
										<tr>
											<th>#</th>
											<th>Movimentação</th>
											<th>Tipo / Tag</th>
											<th>Data / Origem</th>
											<th>Valor</th>
										</tr>
									</thead>
									<tbody>
										${movements.map(renderMovementRow).join('')}
									</tbody>
								</table>
							`
			: '<div class="empty-state">Nenhuma movimentação foi registrada para o período e filtros informados.</div>'}
					</section>

					<div class="footer">
						Relatório gerado localmente pelo app. Movimentos internos seguem as regras de totalização documentadas no vault do Lumus Finanças.
					</div>
				</section>
			</main>
		</body>
		</html>
	`;
};

const TIMELINE_MOVEMENT_TONES: Record<TimelineMovementToneKey, TimelineMovementTone> = {
	balanceAdjustment: LUMUS_BALANCE_ADJUSTMENT_TONE,
	credit: LUMUS_CREDIT_MOVEMENT_TONE,
	gain: {
		accentColor: '#10B981',
		amountColor: '#10B981',
		lineColor: 'rgba(16, 185, 129, 0.28)',
		iconGradient: ['#047857', '#34D399'],
		cardGradient: ['#065F46', '#10B981'],
	},
	expense: {
		accentColor: '#EF4444',
		amountColor: '#EF4444',
		lineColor: 'rgba(239, 68, 68, 0.28)',
		iconGradient: ['#B91C1C', '#EF4444'],
		cardGradient: ['#7F1D1D', '#EF4444'],
	},
	mandatoryExpense: getLumusMandatoryMovementTone('expense', false),
	mandatoryGain: getLumusMandatoryMovementTone('gain', false),
	bankTransfer: LUMUS_BANK_TRANSFER_TONE,
	investmentRedemption: LUMUS_INVESTMENT_MOVEMENT_TONES.redemption,
	investmentDistribution: LUMUS_INVESTMENT_MOVEMENT_TONES.distribution,
	investmentDeposit: LUMUS_INVESTMENT_MOVEMENT_TONES.deposit,
	cashRescue: LUMUS_CASH_RESCUE_TONE,
	cashDeposit: LUMUS_CASH_DEPOSIT_TONE,
	investmentSync: LUMUS_INVESTMENT_MOVEMENT_TONES.balanceUpdate,
};

const resolveTimelineMovementToneKey = (movement: MovementRecord): TimelineMovementToneKey => {
	if (movement.isBalanceAdjustment) return 'balanceAdjustment';
	if (movement.isCreditCardPayment || movement.paymentMethod === 'credit') return 'credit';
	if (movement.isFinanceInvestmentSync) {
		return 'investmentSync';
	}

	if (movement.isCashRescue) {
		return 'cashRescue';
	}

	if (movement.isCashDeposit) {
		return 'cashDeposit';
	}

	if (movement.isBankTransfer) {
		return 'bankTransfer';
	}

	if (movement.isInvestmentDistribution) {
		return 'investmentDistribution';
	}

	if (movement.isInvestmentRedemption) {
		return 'investmentRedemption';
	}

	if (movement.isInvestmentDeposit || movement.isFinanceInvestment) {
		return 'investmentDeposit';
	}

	if (movement.isFromMandatory) {
		return movement.type === 'gain' ? 'mandatoryGain' : 'mandatoryExpense';
	}

	return movement.type === 'gain' ? 'gain' : 'expense';
};

export default function BankMovementsScreen({ recentMovements }: { recentMovements?: RecentMovementsProps } = {}) {
	const { user, relationships } = useSession();
	const {
		isDarkMode,
		surfaceBackground,
		cardBackground,
		bodyText,
		helperText,
		inputField,
		fieldBankContainerClassName,
		fieldContainerClassName,
		fieldContainerCardClassName,
		textareaContainerClassName,
		submitButtonClassName,
		submitButtonCancelClassName,
		heroHeight,
		insets,
		infoCardStyle,
		modalContentClassName,
		notTintedCardClassName,
		webDashboardClassNames,
		webExpenseClassNames,
	} = useScreenStyles();
	const bankMovementsSheetClassName = webDashboardClassNames.webSheetCompact;
	const searchParams = useLocalSearchParams<{
		bankId?: string | string[];
		cashView?: string | string[];
		focusDate?: string | string[];
	}>();

	const bankId = React.useMemo(() => {
		const value = searchParams.bankId;
		if (Array.isArray(value)) {
			return value[0] ?? '';
		}
		return value ?? '';
	}, [searchParams.bankId]);

	const cashViewParam = React.useMemo(() => {
		const value = searchParams.cashView;
		if (Array.isArray(value)) {
			return value[0] ?? '';
		}
		return value ?? '';
	}, [searchParams.cashView]);

	const isCashView = React.useMemo(() => {
		const normalized = typeof cashViewParam === 'string' ? cashViewParam.toLowerCase() : '';
		if (normalized) {
			return ['true', '1', 'cash', 'yes'].includes(normalized);
		}
		return bankId === 'cash' || bankId === 'cash-transactions';
	}, [bankId, cashViewParam]);

	const { start, end } = React.useMemo(() => getMovementMonthBounds(searchParams.focusDate), [searchParams.focusDate]);

	const [startDateInput, setStartDateInput] = React.useState(formatDateToBR(start));
	const [endDateInput, setEndDateInput] = React.useState(formatDateToBR(end));
	React.useEffect(() => {
		setStartDateInput(formatDateToBR(start)); setEndDateInput(formatDateToBR(end));
	}, [start, end]);

	const [isExportingPdf, setIsExportingPdf] = React.useState(false);
	const [pendingAction, setPendingAction] = React.useState<PendingMovementAction | null>(null);
	const [isProcessingAction, setIsProcessingAction] = React.useState(false);
	const { shouldHideValues } = useValueVisibility();
	const [movementFilter, setMovementFilter] = React.useState<MovementFilter>('all');
	const [selectedTagFilterIds, setSelectedTagFilterIds] = React.useState<string[]>([]);
	const [monthlyInitialBalanceInCents] = React.useState<number | null>(null);

	const [bankAccentColorHex] = React.useState<string | null>(
		isCashView ? CASH_CARD_COLOR : null,
	);
	const [isPeriodTimelineExpanded, setIsPeriodTimelineExpanded] = React.useState(!recentMovements);
	const [expandedMovementIds, setExpandedMovementIds] = React.useState<string[]>([]);
	const [renderedMovementIds, setRenderedMovementIds] = React.useState<string[]>([]);
	const [tagMetadataById, setTagMetadataById] = React.useState<Record<string, MovementTagMetadata>>({});

	// A rota pode ser aberta pelo menu sem contexto. Mantemos a escolha local para
	// carregar o extrato sem exigir um retorno à Home (ver [[Gerenciamento de Bancos]]).
	const [selectedBankId, setSelectedBankId] = React.useState(bankId);
	const movementList = useMovementList(isCashView ? CASH_HISTORY_ID : selectedBankId, startDateInput, endDateInput, !recentMovements);
	const creditPaymentSubmission = useMovementSubmit();
	const creditOutstanding = useCreditCardOutstanding(!isCashView && !recentMovements);
	const bankOptions: BankOption[] = movementList.accounts.active.items.filter(item => !item.blocked).map(item => ({ id: item.id, name: item.name, iconKey: item.institutionKey, colorHex: item.colorHex, description: item.source !== 'new' ? item.issue : undefined }));
	const bankCurrentBalanceInCents = movementList.accounts.active.items.find(item => item.source === 'new' && item.id === selectedBankId)?.balanceInCents ?? null;
	const movements: MovementRecord[] = recentMovements?.items ?? movementList.items;
	const isLoading = recentMovements?.loading ?? movementList.loading;
	const isRefreshing = movementList.loading;
	const errorMessage = recentMovements?.error ?? movementList.error;
	React.useEffect(() => {
		const metadata: Record<string, MovementTagMetadata> = {};
		for (const item of movements) if (item.tagId) metadata[item.tagId] = { name: item.tagName ?? null, icon: { iconFamily: item.tagIconFamily ?? null, iconName: item.tagIconName ?? null, iconStyle: item.tagIconStyle ?? null } as TagIconSelection };
		setTagMetadataById(metadata);
	}, [movements]);
	const selectedBankOption = React.useMemo(
		() => bankOptions.find(option => option.id === selectedBankId) ?? null,
		[bankOptions, selectedBankId],
	);
	const activeBankId = selectedBankId;
	const canUseMovementFilters = isCashView || Boolean(activeBankId);
	const isMovementFilterDisabled = !canUseMovementFilters || isLoading || isRefreshing;

	const bankName = isCashView
		? 'Transações em dinheiro'
		: selectedBankOption?.name ?? 'Banco selecionado';
	const [editingFinanceMovement, setEditingFinanceMovement] = React.useState<MovementRecord | null>(null);
	const [editInvestmentName, setEditInvestmentName] = React.useState('');
	const [editInvestmentInitialInput, setEditInvestmentInitialInput] = React.useState('');
	const [editInvestmentCdiInput, setEditInvestmentCdiInput] = React.useState('');
	const [editInvestmentTerm, setEditInvestmentTerm] = React.useState<RedemptionTerm>('anytime');
	const [editInvestmentBankId, setEditInvestmentBankId] = React.useState<string | null>(null);
	const [editInvestmentDescription, setEditInvestmentDescription] = React.useState('');
	const [isSavingFinanceMovement] = React.useState(false);

	React.useEffect(() => {
		setSelectedBankId(bankId);
	}, [bankId]);

	const { personId, cancelRequest } = useBankMovementsRequest(
		JSON.stringify([activeBankId, isCashView, startDateInput, endDateInput]),
	);
	React.useEffect(() => {
		setPendingAction(null);
		setEditingFinanceMovement(null);
	}, [personId]);

	React.useEffect(() => {
		if (recentMovements?.loading || recentMovements?.error) {
			setPendingAction(null);
			setEditingFinanceMovement(null);
		}
	}, [recentMovements?.loading, recentMovements?.error]);

	const showScreenAlert = React.useCallback(
		(
			message: string,
			action: 'success' | 'error' | 'warning' | 'info' | 'muted' = 'error',
			title?: string,
		) => {
			showNotifierAlert({
				title,
				description: message,
				type:
					action === 'warning'
						? 'warn'
						: action === 'muted'
							? 'info'
							: action,
				isDarkMode,
			});
		},
		[isDarkMode],
	);

	const formatCurrencyBRL = React.useCallback(
		(valueInCents: number) => {
			if (isLoading || isRefreshing || errorMessage || !canUseMovementFilters) return '—';
			if (shouldHideValues) {
				return HIDDEN_VALUE_PLACEHOLDER;
			}
			return formatCurrencyBRLBase(valueInCents);
		},
		[shouldHideValues, isLoading, isRefreshing, errorMessage, canUseMovementFilters],
	);

	const formatSignedCurrencyBRL = React.useCallback(
		(movement: MovementRecord) => {
			if (shouldHideValues) {
				return HIDDEN_VALUE_PLACEHOLDER;
			}

			if (movement.type === 'sync') {
				return formatCurrencyBRLBase(movement.valueInCents);
			}

			return `${movement.type === 'gain' ? '+' : '-'}${formatCurrencyBRLBase(movement.valueInCents)}`;
		},
		[shouldHideValues],
	);

	const formatDeltaCurrencyBRL = React.useCallback(
		(valueInCents: number | null | undefined) => {
			if (shouldHideValues) {
				return HIDDEN_VALUE_PLACEHOLDER;
			}

			if (typeof valueInCents !== 'number') {
				return 'Sem variação';
			}

			const prefix = valueInCents >= 0 ? '+' : '-';
			return `${prefix}${formatCurrencyBRLBase(Math.abs(valueInCents))}`;
		},
		[shouldHideValues],
	);

	const getInvestmentSyncReasonLabel = React.useCallback(
		(reason: MovementRecord['investmentSyncReason']) => {
			if (reason === 'deposit') {
				return 'Sincronização antes do aporte';
			}

			if (reason === 'withdrawal') {
				return 'Sincronização antes do resgate';
			}

			return 'Sincronização manual';
		},
		[],
	);

	const formatMovementCompactDate = React.useCallback((value: Date | null) => {
		if (!value) {
			return 'Sem data';
		}

		return new Intl.DateTimeFormat('pt-BR', {
			day: '2-digit',
			month: '2-digit',
		}).format(value);
	}, []);

	const resolveMovementTypeLabel = React.useCallback((movement?: MovementRecord | null) => {
		if (!movement) {
			return '';
		}
		if (movement.isBalanceAdjustment) return movement.adjustmentStatus === 'reversed' ? 'Ajuste de saldo estornado' : 'Ajuste de saldo';
		if (movement.isCreditCardPayment) return 'Pagamento de compra no crédito';
		if (movement.isCashRescue) return 'Saque em dinheiro';
		if (movement.isCashDeposit) {
			return movement.bankTransferDirection === 'outgoing' ? 'Depósito bancário enviado' : 'Depósito bancário recebido';
		}
		if (movement.isBankTransfer) {
			if (movement.bankTransferDirection === 'outgoing') {
				return 'Transferência enviada';
			}
			if (movement.bankTransferDirection === 'incoming') {
				return 'Transferência recebida';
			}
			return 'Transferência entre bancos';
		}
		if (movement.isFinanceInvestment) {
			return 'Investimento';
		}
		if (movement.isFinanceInvestmentSync) {
			return 'Sincronização de investimento';
		}
		if (movement.isInvestmentDeposit) {
			return 'Aporte de investimento';
		}
		if (movement.isInvestmentRedemption) {
			return movement.isInvestmentDistribution ? 'Proventos de investimento' : 'Resgate de investimento';
		}
		if (movement.isFromMandatory) return movement.type === 'gain' ? 'Receita obrigatória' : 'Despesa obrigatória';
		return movement.type === 'gain' ? 'Ganho' : 'Despesa';
	}, []);

	const timelinePalette = React.useMemo(
		() => ({
			title: isDarkMode ? '#F8FAFC' : '#0F172A',
			subtitle: isDarkMode ? '#94A3B8' : '#64748B',
			cardBorder: isDarkMode ? 'rgba(148, 163, 184, 0.18)' : 'rgba(226, 232, 240, 1)',
			emptySurface: isDarkMode ? '#020617' : '#F8FAFC',
			timelineBase: isDarkMode ? '#243041' : '#CBD5E1',
		}),
		[isDarkMode],
	);

	const movementFilterPalette = React.useMemo(
		() => ({
			unselectedIconClassName: isDarkMode ? 'text-slate-400' : 'text-slate-500',
		}),
		[isDarkMode],
	);
	const movementFilterTabsStyles = React.useMemo(
		() => getMantineTabsStyles(isDarkMode),
		[isDarkMode],
	);

	const periodSummaryPalette = React.useMemo(
		() => ({
			title: isDarkMode ? '#F8FAFC' : '#0F172A',
			subtitle: isDarkMode ? '#94A3B8' : '#64748B',
			neutralSurface: isDarkMode ? 'rgba(15, 23, 42, 0.92)' : '#F8FAFC',
			neutralBorder: isDarkMode ? 'rgba(148, 163, 184, 0.16)' : 'rgba(226, 232, 240, 1)',
			gainSurface: isDarkMode ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
			gainBorder: isDarkMode ? 'rgba(16, 185, 129, 0.28)' : '#A7F3D0',
			gainText: '#10B981',
			expenseSurface: isDarkMode ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2',
			expenseBorder: isDarkMode ? 'rgba(248, 113, 113, 0.26)' : '#FECACA',
			expenseText: '#EF4444',
		}),
		[isDarkMode],
	);
	const tagInputStyles = React.useMemo(
		() => getMantineTagsInputStyles(isDarkMode),
		[isDarkMode],
	);

	const getMovementTone = React.useCallback(
		(movement: MovementRecord) => {
			const toneKey = resolveTimelineMovementToneKey(movement);
			const tone = toneKey === 'mandatoryGain'
				? getLumusMandatoryMovementTone('gain', isDarkMode)
				: toneKey === 'mandatoryExpense'
					? getLumusMandatoryMovementTone('expense', isDarkMode)
					: TIMELINE_MOVEMENT_TONES[toneKey];
			return movement.isBalanceAdjustment || movement.isCashDeposit
				? { ...tone, amountColor: tone.iconGradient[isDarkMode ? 1 : 0] }
				: tone;
		},
		[isDarkMode],
	);

	const getFallbackMovementIcon = React.useCallback((movement: MovementRecord): TagIconSelection => {
		if (movement.isBalanceAdjustment) return { iconFamily: 'ionicons', iconName: 'options-outline' };
		if (movement.isFinanceInvestmentSync) {
			return { iconFamily: 'ionicons', iconName: 'sync-outline' };
		}

		if (movement.isCashRescue) {
			return { iconFamily: 'ionicons', iconName: 'cash-outline' };
		}
		if (movement.isCashDeposit) return { iconFamily: 'ionicons', iconName: 'arrow-up-circle-outline' };
		if (movement.isCreditCardPayment || movement.paymentMethod === 'credit') return { iconFamily: 'ionicons', iconName: 'card-outline' };

		if (movement.isBankTransfer) {
			return { iconFamily: 'ionicons', iconName: 'swap-horizontal-outline' };
		}

		if (movement.isInvestmentRedemption) {
			return { iconFamily: 'ionicons', iconName: 'arrow-down-circle-outline' };
		}

		if (movement.isInvestmentDeposit || movement.isFinanceInvestment) {
			return { iconFamily: 'ionicons', iconName: 'arrow-up-circle-outline' };
		}

		if (movement.isFromMandatory) {
			return { iconFamily: 'ionicons', iconName: 'shield-checkmark-outline' };
		}

		return movement.type === 'gain'
			? { iconFamily: 'ionicons', iconName: 'trending-up-outline' }
			: { iconFamily: 'ionicons', iconName: 'trending-down-outline' };
	}, []);

	const getMovementSummarySubtitle = React.useCallback(
		(movement: MovementRecord) => {
			if (movement.isCashRescue) {
				return `Saque do banco ${movement.cashRescueSourceBankName ?? movement.bankName ?? bankName}`;
			}

			if (movement.isCashDeposit) {
				return movement.bankTransferDirection === 'outgoing'
					? `Depósito de dinheiro para ${movement.bankTransferTargetBankNameSnapshot ?? 'banco de destino'}`
					: `Depósito em dinheiro de ${movement.bankTransferSourceBankNameSnapshot ?? 'conta com dinheiro'}`;
			}

			if (movement.isBankTransfer) {
				return movement.bankTransferDirection === 'outgoing'
					? `Transferência para ${movement.bankTransferTargetBankNameSnapshot ?? 'banco de destino'}`
					: `Transferência de ${movement.bankTransferSourceBankNameSnapshot ?? 'banco de origem'}`;
			}

			if (movement.isCreditCardPayment) return 'Liquidação da compra no crédito';
			if (movement.isBalanceAdjustment) return movement.adjustmentStatus === 'reversed' ? 'Ajuste revertido' : 'Saldo conferido';
			if (movement.paymentMethod === 'credit') return `Compra no crédito · ${movement.creditPaymentStatus === 'paid' ? 'paga' : 'fatura em aberto'}`;

			if (movement.isInvestmentRedemption) {
				return movement.investmentNameSnapshot
					? `${movement.isInvestmentDistribution ? 'Proventos de' : 'Resgate de'} ${movement.investmentNameSnapshot}`
					: movement.isInvestmentDistribution ? 'Proventos de investimento' : 'Resgate de investimento';
			}

			if (movement.isInvestmentDeposit) {
				return movement.investmentNameSnapshot
					? `Aporte em ${movement.investmentNameSnapshot}`
					: 'Aporte de investimento';
			}

			if (movement.isFinanceInvestmentSync) {
				return movement.investmentNameSnapshot
					? `${getInvestmentSyncReasonLabel(movement.investmentSyncReason)} em ${movement.investmentNameSnapshot}`
					: getInvestmentSyncReasonLabel(movement.investmentSyncReason);
			}

			if (movement.isFinanceInvestment) {
				return movement.investmentBankNameSnapshot
					? `Aplicado via ${movement.investmentBankNameSnapshot}`
					: `Aplicado via ${bankName}`;
			}

			if (movement.isFromMandatory) {
				return movement.type === 'gain'
					? 'Recebimento obrigatório concluído'
					: 'Pagamento obrigatório concluído';
			}

			if (movement.moneyFormat || isCashView) {
				return 'Movimentação em dinheiro';
			}

			return resolveMovementTypeLabel(movement);
		},
		[bankName, getInvestmentSyncReasonLabel, isCashView, resolveMovementTypeLabel],
	);

	const getMovementDetailMessage = React.useCallback(
		(movement: MovementRecord) => {
			if (movement.isBalanceAdjustment) return movement.adjustmentStatus === 'reversed'
				? 'Este ajuste foi revertido. A diferença foi compensada e o registro permanece no histórico.'
				: 'Diferença registrada para alinhar o saldo real do banco ao Lumus. Este valor não entra nos totais de ganhos ou gastos.';
			if (movement.isCreditCardPayment) return 'Esta operação quita a compra no crédito e debita o valor da conta bancária. O lançamento original continua contando como despesa.';
			if (movement.paymentMethod === 'credit') return movement.creditPaymentStatus === 'paid'
				? 'Compra no crédito quitada. O valor já foi debitado da conta bancária.'
				: 'Compra no crédito ainda em aberto. Use “Efetivar pagamento” para debitar o valor da conta.';
			if (movement.isFromMandatory) {
				if (movement.storageSource === 'new' && !movement.historical && !movement.recurringTemplateId) return movement.type === 'gain'
					? 'Recebimento registrado como ganho obrigatório.'
					: 'Pagamento registrado como gasto obrigatório.';
				return movement.type === 'gain'
					? 'Este lançamento marcou como recebido o ganho obrigatório do ciclo atual.'
					: 'Este lançamento marcou como pago o gasto obrigatório do ciclo atual.';
			}

			if (movement.isCashRescue) {
				return `Este registro representa um saque em dinheiro vindo do banco ${movement.cashRescueSourceBankName ?? movement.bankName ?? bankName}.`;
			}

			if (movement.isCashDeposit) {
				return movement.bankTransferDirection === 'outgoing'
					? `Este depósito de dinheiro foi enviado para ${movementList.transferNames[movement.id] ?? movement.bankTransferTargetBankNameSnapshot ?? 'o banco de destino'}. A transferência entre contas não é contabilizada como ganho.`
					: `Este valor foi depositado em dinheiro a partir de ${movementList.transferNames[movement.id] ?? movement.bankTransferSourceBankNameSnapshot ?? 'a conta com dinheiro'}. A transferência entre contas não é contabilizada como ganho.`;
			}

			if (movement.isBankTransfer) {
				return movement.bankTransferDirection === 'outgoing'
					? `Transferência enviada para ${movementList.transferNames[movement.id] ?? movement.bankTransferTargetBankNameSnapshot ?? 'o banco de destino'}.`
					: `Transferência recebida de ${movementList.transferNames[movement.id] ?? movement.bankTransferSourceBankNameSnapshot ?? 'o banco de origem'}.`;
			}

			if (movement.isFinanceInvestmentSync) {
				const investmentName = movement.investmentNameSnapshot ?? 'este investimento';
				if (movement.investmentSyncReason === 'deposit') {
					return `Valor real conferido antes do aporte em "${investmentName}".`;
				}

				if (movement.investmentSyncReason === 'withdrawal') {
					return `Valor real conferido antes do resgate em "${investmentName}".`;
				}

				return `Sincronização manual registrada para "${investmentName}".`;
			}

			if (movement.isFinanceInvestment) {
				return 'O valor saiu da conta bancária e entrou na posição. Veja o histórico na carteira de investimentos.';
			}

			if (movement.isInvestmentRedemption) {
				return movement.investmentNameSnapshot
					? `Crédito registrado na conta pelo investimento "${movement.investmentNameSnapshot}".`
					: 'Crédito registrado na conta pelo investimento.';
			}

			if (movement.isInvestmentDeposit) {
				return movement.investmentNameSnapshot
					? `Aporte automático no investimento "${movement.investmentNameSnapshot}".`
					: 'Aporte automático registrado para este investimento.';
			}

			if (movement.explanation?.trim()) {
				return movement.explanation.trim();
			}

			return 'Lançamento registrado normalmente dentro do período filtrado.';
		},
		[bankName, movementList.transferNames],
	);

	const getMovementPrimarySourceLabel = React.useCallback(
		(movement: MovementRecord) => {
			if (movement.isFinanceInvestmentSync) {
				return movement.investmentBankNameSnapshot?.trim() || movement.bankName || bankName;
			}

			if (movement.isCashRescue) {
				return movement.cashRescueSourceBankName ?? movement.bankName ?? bankName;
			}

			if (movement.moneyFormat || isCashView) {
				return 'Dinheiro em espécie';
			}

			if (movement.investmentBankNameSnapshot?.trim()) {
				return movement.investmentBankNameSnapshot.trim();
			}

			return movement.bankName?.trim() || bankName;
		},
		[bankName, isCashView],
	);

	const getMovementTagLabel = React.useCallback(
		(movement: MovementRecord) => {
			if (!movement.tagId) {
				return 'Sem categoria associada';
			}

			return tagMetadataById[movement.tagId]?.name?.trim() || movement.tagId;
		},
		[tagMetadataById],
	);

	const handleDateSelect = React.useCallback(
		(formatted: string, type: 'start' | 'end') => {
			if (isMovementFilterDisabled) {
				return;
			}

			if (type === 'start') {
				setStartDateInput(formatted);
			} else {
				setEndDateInput(formatted);
			}
		},
		[isMovementFilterDisabled],
	);

	const fetchMovements = React.useCallback(async (_asRefresh = false) => { await movementList.refresh(); }, [movementList.refresh]);

	// Busca a cor do banco selecionado para renderizar o card-resumo com a mesma
	// paleta visual usada no card da tela inicial.

	const movementsMatchingMovementFilter = React.useMemo(() => {
		if (movementFilter === 'all') {
			return movements;
		}
		return movements.filter(movement => (movement.type) === movementFilter && !movement.isBalanceAdjustment);
	}, [movementFilter, movements]);

	// Mantém o filtro de categorias alinhado às próprias movimentações carregadas, conforme [[Gerenciamento de Tags]].
	const availableTagFilters = React.useMemo<AvailableTagFilterOption[]>(() => {
		const tagCounts = new Map<string, number>();

		movementsMatchingMovementFilter.forEach(movement => {
			if (typeof movement.tagId !== 'string' || movement.tagId.trim().length === 0) {
				return;
			}

			tagCounts.set(movement.tagId, (tagCounts.get(movement.tagId) ?? 0) + 1);
		});

		return Array.from(tagCounts.entries())
			.map(([tagId, movementCount]) => ({
				id: tagId,
				label: tagMetadataById[tagId]?.name?.trim() || tagId,
				icon: tagMetadataById[tagId]?.icon ?? null,
				movementCount,
			}))
			.sort((left, right) => left.label.localeCompare(right.label, 'pt-BR'));
	}, [movementsMatchingMovementFilter, tagMetadataById]);

	React.useEffect(() => {
		if (selectedTagFilterIds.length === 0) {
			return;
		}

		const availableTagIds = new Set(availableTagFilters.map(option => option.id));
		const nextSelectedTagFilterIds = selectedTagFilterIds.filter(tagId => availableTagIds.has(tagId));
		if (nextSelectedTagFilterIds.length !== selectedTagFilterIds.length) {
			setSelectedTagFilterIds(nextSelectedTagFilterIds);
		}
	}, [availableTagFilters, selectedTagFilterIds]);

	const selectedTagFilterOptions = React.useMemo(
		() => {
			const availableTagsById = new Map(availableTagFilters.map(option => [option.id, option]));
			return selectedTagFilterIds
				.map(tagId => availableTagsById.get(tagId))
				.filter((option): option is AvailableTagFilterOption => option !== undefined);
		},
		[availableTagFilters, selectedTagFilterIds],
	);
	const tagInputData = React.useMemo(
		() => availableTagFilters.map(option => ({ value: option.id, label: option.id })),
		[availableTagFilters],
	);
	const resolveTagFilterId = React.useCallback(
		(value: string) => {
			const normalizedValue = value.trim().toLocaleLowerCase();
			return (
				availableTagFilters.find(
					option => option.id === value || option.label.trim().toLocaleLowerCase() === normalizedValue,
				)?.id ?? null
			);
		},
		[availableTagFilters],
	);
	const tagInputFilter = React.useCallback<OptionsFilter>(
		({ options, search, limit }) => {
			const normalizedSearch = search.trim().toLocaleLowerCase();
			return options
				.filter(option => {
					if (!('value' in option) || typeof option.value !== 'string') {
						return false;
					}

					const tagOption = availableTagFilters.find(item => item.id === option.value);
					return tagOption?.label.trim().toLocaleLowerCase().includes(normalizedSearch);
				})
				.slice(0, limit);
		},
		[availableTagFilters],
	);
	const handleTagInputChange = React.useCallback(
		(values: string[]) => {
			if (isMovementFilterDisabled) {
				return;
			}

			const nextTagIds = values
				.map(resolveTagFilterId)
				.filter((tagId): tagId is string => tagId !== null);
			setSelectedTagFilterIds(nextTagIds);
		},
		[isMovementFilterDisabled, resolveTagFilterId],
	);

	const visibleMovements = React.useMemo(() => {
		if (selectedTagFilterIds.length === 0) {
			return movementsMatchingMovementFilter;
		}

		const selectedTagIds = new Set(selectedTagFilterIds);
		return movementsMatchingMovementFilter.filter(
			movement => typeof movement.tagId === 'string' && selectedTagIds.has(movement.tagId),
		);
	}, [movementsMatchingMovementFilter, selectedTagFilterIds]);

	const dailyMovementChartData = [] as {day: string; gainsInCents: number; expensesInCents: number}[];

	React.useEffect(() => {
		const visibleIds = new Set(visibleMovements.map(movement => `${movement.type}:${movement.storageSource ?? 'legacy'}:${movement.id}`));
		setExpandedMovementIds(previousState => previousState.filter(id => visibleIds.has(id)));
		setRenderedMovementIds(previousState => previousState.filter(id => visibleIds.has(id)));
	}, [visibleMovements]);

	// Separa os totais fixos do banco dos totais filtrados do período, seguindo [[Gerenciamento de Bancos]].
	const sumMovements = (items: MovementRecord[]) => {
		try {
			const totalGains = sumCents(items.filter(item => item.type === 'gain' && isIncomeOrExpenseTotal(item)).map(item => item.valueInCents));
			const totalExpenses = sumCents(items.filter(item => item.type === 'expense' && isIncomeOrExpenseTotal(item)).map(item => item.valueInCents));
			sumCents([totalGains, -totalExpenses]);
			return { totalGains, totalExpenses, valid: true };
		} catch { return { totalGains: 0, totalExpenses: 0, valid: false }; }
	};
	const allMovementsTotals = sumMovements(movements);
	const filteredTotals = sumMovements(visibleMovements);
	const renderedMovements = recentMovements ? visibleMovements : visibleMovements.slice(0, movementList.displayLimit);
	const formatPeriodTotal = (amount: number) => !recentMovements && movementList.loading ? 'Calculando…' : !allMovementsTotals.valid || !filteredTotals.valid || hasAmbiguousMovementIds(movements) || (!recentMovements && (movementList.loading || movementList.error || movementList.cursor || movementList.cashIncomplete || movementList.issues > 0)) ? '—' : formatCurrencyBRL(amount);
	const allMovementsBalanceInCents = allMovementsTotals.totalGains - allMovementsTotals.totalExpenses;
	const filteredBalanceInCents = filteredTotals.totalGains - filteredTotals.totalExpenses;

	const summaryCardPalette = React.useMemo(
		() => buildBankCardPalette(isCashView ? CASH_CARD_COLOR : bankAccentColorHex, isDarkMode),
		[bankAccentColorHex, isCashView, isDarkMode],
	);

	const summaryPrimaryBalanceLabel = isCashView ? 'Saldo do período' : 'Saldo atual';
	const summaryPrimaryBalanceInCents = isCashView ? allMovementsBalanceInCents : bankCurrentBalanceInCents;
	const summaryPrimaryBalanceValueClassName = typeof summaryPrimaryBalanceInCents === 'number'
		? summaryPrimaryBalanceInCents >= 0
			? 'text-emerald-500'
			: 'text-red-500'
		: 'text-typography-600';

	const summaryPrimaryBalanceValue = React.useMemo(() => {
		if (isLoading || isRefreshing) return 'Carregando…';
		if (errorMessage || !canUseMovementFilters) return 'Saldo indisponível';
		if (isCashView) {
			return formatPeriodTotal(allMovementsBalanceInCents);
		}

		if (typeof bankCurrentBalanceInCents === 'number') {
			return formatCurrencyBRL(bankCurrentBalanceInCents);
		}

		return 'Saldo indisponível';
	}, [allMovementsBalanceInCents, bankCurrentBalanceInCents, formatCurrencyBRL, isCashView, isLoading, isRefreshing, errorMessage, canUseMovementFilters]);

	const summaryPrimaryBalanceHelper = React.useMemo(() => {
		if (isCashView) {
			return 'Ganhos menos despesas de todas as movimentações do período selecionado.';
		}

		if (typeof monthlyInitialBalanceInCents === 'number') {
			return `Saldo inicial do mês: ${formatCurrencyBRL(monthlyInitialBalanceInCents)}`;
		}

		return 'Sem saldo registrado para este mês.';
	}, [formatCurrencyBRL, isCashView, monthlyInitialBalanceInCents]);
	const selectedCreditInvoice = creditOutstanding.invoices[selectedBankId];
	const creditOutstandingValue = creditOutstanding.loading ? 'Carregando…' : !creditOutstanding.available || creditOutstanding.error
		? 'Indisponível' : shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formatCurrencyBRL(selectedCreditInvoice?.amountInCents ?? 0);
	const creditPurchaseCountValue = creditOutstanding.loading ? 'Carregando…' : !creditOutstanding.available || creditOutstanding.error
		? 'Indisponível' : shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : `${selectedCreditInvoice?.purchaseCount ?? 0} ${selectedCreditInvoice?.purchaseCount === 1 ? 'compra em aberto' : 'compras em aberto'}`;

	const filteredSummaryTitle = React.useMemo(() => {
		if (selectedTagFilterOptions.length > 0) {
			return selectedTagFilterOptions.length === 1
				? `Resumo de ${selectedTagFilterOptions[0].label}`
				: `Resumo de ${selectedTagFilterOptions.length} categorias`;
		}

		if (movementFilter === 'gain') {
			return 'Resumo de ganhos';
		}

		if (movementFilter === 'expense') {
			return 'Resumo de despesas';
		}

		return 'Resumo do período';
	}, [movementFilter, selectedTagFilterOptions]);

	const filteredSummaryDescription = React.useMemo(() => {
		const movementCountLabel =
			visibleMovements.length === 1 ? '1 movimentação encontrada.' : `${visibleMovements.length} movimentações encontradas.`;

		if (selectedTagFilterOptions.length > 0 && movementFilter !== 'all') {
			const tagLabel =
				selectedTagFilterOptions.length === 1
					? `a categoria ${selectedTagFilterOptions[0].label}`
					: `as categorias ${selectedTagFilterOptions.map(option => option.label).join(', ')}`;
			return `${movementCountLabel} Filtro ativo: ${movementFilter === 'gain' ? 'ganhos' : 'gastos'} com ${tagLabel}.`;
		}

		if (selectedTagFilterOptions.length > 0) {
			const tagLabel =
				selectedTagFilterOptions.length === 1
					? `categoria ${selectedTagFilterOptions[0].label}`
					: `categorias ${selectedTagFilterOptions.map(option => option.label).join(', ')}`;
			return `${movementCountLabel} Filtro ativo: ${tagLabel}.`;
		}

		if (movementFilter === 'gain') {
			return `${movementCountLabel} Exibindo apenas ganhos no período selecionado.`;
		}

		if (movementFilter === 'expense') {
			return `${movementCountLabel} Exibindo apenas gastos no período selecionado.`;
		}

		return `${movementCountLabel} Exibindo todas as movimentações do período selecionado.`;
	}, [movementFilter, selectedTagFilterOptions, visibleMovements.length]);

	const handleExportPeriodSummaryPdf = React.useCallback(async () => {
		if (isMovementFilterDisabled || isExportingPdf || errorMessage) {
			return;
		}

		const parsedStart = parseDateFromBR(startDateInput);
		const parsedEnd = parseDateFromBR(endDateInput);

		if (!parsedStart || !parsedEnd) {
			showScreenAlert('Informe datas válidas antes de baixar o resumo em PDF.', 'warning');
			return;
		}

		if (parsedEnd < parsedStart) {
			showScreenAlert('A data final deve ser maior ou igual à data inicial.', 'warning');
			return;
		}

		const movementFilterLabel =
			movementFilter === 'all'
				? 'Todos os tipos'
				: movementFilter === 'gain'
					? 'Ganhos'
					: 'Gastos';
		const tagFilterLabel = selectedTagFilterOptions.length > 0
			? `Categorias: ${selectedTagFilterOptions.map(option => option.label).join(', ')}`
			: 'Todas as categorias';
		const periodLabel = `${startDateInput} a ${endDateInput}`;
		const generatedAtLabel = new Intl.DateTimeFormat('pt-BR', {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
		}).format(new Date());

		const generalMetrics: PeriodSummaryPdfMetric[] = [
			{
				label: 'Ganhos totais',
				value: formatPeriodTotal(allMovementsTotals.totalGains),
				tone: 'gain',
			},
			{
				label: 'Despesas totais',
				value: formatPeriodTotal(allMovementsTotals.totalExpenses),
				tone: 'expense',
			},
			{
				label: 'Saldo geral',
				value: formatPeriodTotal(allMovementsBalanceInCents),
				tone: allMovementsBalanceInCents >= 0 ? 'gain' : 'expense',
			},
			{
				label: 'Movimentações carregadas',
				value: String(movements.length),
				helper: 'Antes dos filtros de tipo e categoria.',
			},
		];

		if (!isCashView) {
			generalMetrics.push({
				label: 'Saldo inicial do mês',
				value:
					typeof monthlyInitialBalanceInCents === 'number'
						? formatCurrencyBRL(monthlyInitialBalanceInCents)
						: 'Não registrado',
				helper: 'Snapshot mensal usado como base do saldo atual.',
			});
		}

		const filteredMetrics: PeriodSummaryPdfMetric[] = [
			{
				label: 'Ganhos filtrados',
				value: formatPeriodTotal(filteredTotals.totalGains),
				tone: 'gain',
			},
			{
				label: 'Despesas filtradas',
				value: formatPeriodTotal(filteredTotals.totalExpenses),
				tone: 'expense',
			},
			{
				label: 'Saldo do filtro',
				value: formatPeriodTotal(filteredBalanceInCents),
				tone: filteredBalanceInCents >= 0 ? 'gain' : 'expense',
			},
			{
				label: 'Movimentações no filtro',
				value: String(visibleMovements.length),
				helper: `${movementFilterLabel} · ${tagFilterLabel}`,
			},
		];

		const pdfMovements: PeriodSummaryPdfMovement[] = visibleMovements.map(movement => ({
			id: movement.id,
			name: movement.ownerName ? `${movement.name} · ${movement.ownerName}` : movement.name,
			typeLabel: resolveMovementTypeLabel(movement),
			dateLabel: formatMovementDate(movement.date, movement.occurrenceTime),
			tagLabel: getMovementTagLabel(movement),
			sourceLabel: getMovementPrimarySourceLabel(movement),
			description: getMovementDetailMessage(movement),
			amountLabel: formatSignedCurrencyBRL(movement),
			amountTone:
				movement.type === 'gain'
					? 'gain'
					: movement.type === 'expense'
						? 'expense'
						: 'neutral',
		}));

		const pdfHtml = buildPeriodSummaryPdfHtml({
			accountKindLabel: isCashView ? 'Dinheiro em espécie' : 'Banco',
			accountName: bankName,
			periodLabel,
			generatedAtLabel,
			filterLabel: `${movementFilterLabel} · ${tagFilterLabel}`,
			filterDescription: filteredSummaryDescription,
			summaryPrimaryBalanceLabel,
			summaryPrimaryBalanceValue,
			summaryPrimaryBalanceHelper,
			generalMetrics,
			filteredMetrics,
			movements: pdfMovements,
			cardBaseColor: summaryCardPalette.baseColor,
			cardGlowColor: summaryCardPalette.glowColor,
			cardHighlightColor: summaryCardPalette.highlightColor,
			privacyNotice: shouldHideValues
				? 'Os valores foram ocultados porque a preferência de privacidade está ativa.'
				: null,
		});

		setIsExportingPdf(true);
		try {
			// Exporta o resumo do período seguindo [[Gerenciamento de Bancos]] e [[Privacidade de Valores]].
			const pdfFileName = buildPdfFileName([
				isCashView ? 'Movimentos Dinheiro' : 'Movimentos Banco',
				bankName,
				startDateInput,
				endDateInput,
			]);
			const exportResult = await exportHtmlReport({
				html: pdfHtml,
				fileName: pdfFileName,
				dialogTitle: `Baixar resumo de ${bankName}`,
			});

			if (exportResult.status === 'popup-blocked') {
				showScreenAlert(
					'O navegador bloqueou a nova aba do relatório. Permita pop-ups para este site e tente novamente.',
					'error',
					'Permita pop-ups',
				);
				return;
			}

			if (exportResult.status === 'printed') {
				showScreenAlert(
					'O resumo foi aberto para impressão. Use a opção de salvar como PDF.',
					'info',
					'Resumo pronto',
				);
				return;
			}

			showScreenAlert('Resumo em PDF gerado com sucesso.', 'success', 'PDF pronto');
		} catch (error) {
			console.error('Erro ao gerar resumo em PDF:', error);
			showScreenAlert('Não foi possível gerar o PDF do resumo agora.', 'error');
		} finally {
			setIsExportingPdf(false);
		}
	}, [
		allMovementsBalanceInCents,
		allMovementsTotals.totalExpenses,
		allMovementsTotals.totalGains,
		bankName,
		endDateInput,
		filteredBalanceInCents,
		filteredSummaryDescription,
		filteredTotals.totalExpenses,
		filteredTotals.totalGains,
		formatCurrencyBRL,
		formatSignedCurrencyBRL,
		getMovementDetailMessage,
		getMovementPrimarySourceLabel,
		getMovementTagLabel,
		isCashView,
		isExportingPdf,
		errorMessage,
		isMovementFilterDisabled,
		monthlyInitialBalanceInCents,
		movementFilter,
		movements.length,
		resolveMovementTypeLabel,
		selectedTagFilterOptions,
		shouldHideValues,
		showScreenAlert,
		startDateInput,
		summaryCardPalette.baseColor,
		summaryCardPalette.glowColor,
		summaryCardPalette.highlightColor,
		summaryPrimaryBalanceHelper,
		summaryPrimaryBalanceLabel,
		summaryPrimaryBalanceValue,
		visibleMovements,
	]);

	const handleBackToHome = React.useCallback(() => {
		navigateToHomeDashboard();
		return true;
	}, []);

	const handleCloseActionModal = React.useCallback(() => {
		if (isProcessingAction) {
			return;
		}
		setPendingAction(null);
	}, [isProcessingAction]);

	const handleCloseFinanceEditModal = React.useCallback(() => {
		if (isSavingFinanceMovement) {
			return;
		}

		setEditingFinanceMovement(null);
		setEditInvestmentName('');
		setEditInvestmentInitialInput('');
		setEditInvestmentCdiInput('');
		setEditInvestmentTerm('anytime');
		setEditInvestmentBankId(null);
		setEditInvestmentDescription('');
	}, [isSavingFinanceMovement]);

	const handleTogglePeriodTimeline = React.useCallback(() => {
		setIsPeriodTimelineExpanded(previousState => !previousState);
	}, []);

	const handleToggleMovementCard = React.useCallback((movementId: string) => {
		if (expandedMovementIds.includes(movementId)) {
			setExpandedMovementIds(previousState => previousState.filter(id => id !== movementId));
			return;
		}

		setRenderedMovementIds(rendered =>
			rendered.includes(movementId) ? rendered : [...rendered, movementId],
		);
		setExpandedMovementIds(previousState =>
			previousState.includes(movementId) ? previousState : [...previousState, movementId],
		);
	}, [expandedMovementIds]);

	const handleInvestmentInitialInputChange = React.useCallback((value: string) => {
		setEditInvestmentInitialInput(formatCurrencyInputValue(value).display);
	}, []);

	const handleSubmitFinanceEdit = React.useCallback(async () => { showFeatureUnavailable(); }, []);

	const handleRequestMovementAction = React.useCallback(
		async (action: 'edit' | 'delete' | 'revert-cash-rescue', movement: MovementRecord) => {
			if (movement.type === 'sync') { showFeatureUnavailable(); return; }
		if (movement.isBalanceAdjustment && action === 'delete') setPendingAction({ type: 'reverse-adjustment', movement });
		else if (action === 'revert-cash-rescue') setPendingAction({ type: 'revert-cash-rescue', movement });
			else if (movement.isCreditCardPayment && action === 'delete') setPendingAction({ type: 'reverse-credit-payment', movement });
			else if (movement.recurringTemplateId && action === 'delete') setPendingAction({ type: 'reverse-mandatory', movement });
			else if (movement.isBankTransfer && action === 'delete') setPendingAction({ type: 'reverse-pair', movement });
			else setPendingAction({ type: action === 'edit' ? 'edit-standard-movement' : 'delete-standard-movement', movement });
		}, [],
	);

	const handleConfirmAction = React.useCallback(async () => {
		if (!pendingAction || isProcessingAction) return;
		const movement = pendingAction.movement;
		if (pendingAction.type === 'edit-standard-movement') {
			setPendingAction(null);
			if (movement.type === 'gain') navigateToRoute(APP_ROUTE_PATHS.addRegisterGain, { gainId: movement.id });
			else if (movement.type === 'expense') navigateToRoute(APP_ROUTE_PATHS.addRegisterExpenses, { expenseId: movement.id });
			return;
		}
		if (pendingAction.type === 'settle-credit') {
			const now = new Date();
			if (!movement.bankId) { showScreenAlert('Esta compra não tem uma conta bancária associada.'); return; }
			setIsProcessingAction(true);
			try {
				await creditPaymentSubmission.submit({ operation: 'credit-card-payment', creditPurchaseId: movement.id, accountId: movement.bankId,
					amountCents: movement.valueInCents, date: civilDay(toFinancialCivilDate(now)), time: financialTime(now), explanation: `Pagamento de ${movement.name}` });
				setPendingAction(null);
				showScreenAlert('Pagamento efetivado e debitado da conta.', 'success');
			} catch (error) { showScreenAlert(movementErrorMessage(error)); }
			finally { setIsProcessingAction(false); }
			return;
		}
		const reversingBankOperation = pendingAction.type === 'reverse-adjustment' || pendingAction.type === 'reverse-pair' || pendingAction.type === 'revert-cash-rescue' || pendingAction.type === 'reverse-credit-payment' || pendingAction.type === 'reverse-mandatory';
		if (pendingAction.type !== 'delete-standard-movement' && !reversingBankOperation) { showFeatureUnavailable(); return; }
		setIsProcessingAction(true);
		try {
			await movementList.cancel(movement);
			setPendingAction(null);
			if (recentMovements) void recentMovements.reload().catch(() => {});
			showScreenAlert(pendingAction.type === 'reverse-credit-payment' ? 'Pagamento estornado. A compra voltou para a fatura em aberto.' : reversingBankOperation ? 'Estorno confirmado.' : 'Movimentação removida.', 'success');
		} catch (error) { showScreenAlert(movementErrorMessage(error)); }
		finally { setIsProcessingAction(false); }
	}, [pendingAction, isProcessingAction, movementList.cancel, showScreenAlert, creditPaymentSubmission.submit, recentMovements]);

	const actionModalCopy = React.useMemo(() => {
		if (!pendingAction) {
			return {
				title: '',
				message: '',
				confirmLabel: 'Confirmar',
				confirmAction: 'primary' as 'primary' | 'negative',
			};
		}

		if (pendingAction.type === 'reverse-adjustment') return { title: 'Reverter ajuste de saldo', message: 'A diferença será desfeita e o saldo voltará ao valor calculado antes do ajuste. O registro original será mantido no histórico.', confirmLabel: 'Reverter ajuste', confirmAction: 'primary' as const };
		if (pendingAction.type === 'reverse-pair') return { title: 'Estornar movimentação entre contas', message: 'As duas contas serão compensadas no momento da confirmação. O histórico original será preservado.', confirmLabel: 'Estornar', confirmAction: 'primary' as const };
		if (pendingAction.type === 'settle-credit') return { title: 'Efetivar pagamento da compra?', message: `O valor de ${shouldHideValues ? HIDDEN_VALUE_PLACEHOLDER : formatCurrencyBRL(pendingAction.movement.valueInCents)} será debitado da conta bancária e a compra sairá da fatura em aberto.`, confirmLabel: 'Efetivar pagamento', confirmAction: 'primary' as const };
		if (pendingAction.type === 'reverse-credit-payment') return { title: 'Estornar pagamento do crédito?', message: 'O valor volta para o saldo da conta e a compra retorna à fatura em aberto.', confirmLabel: 'Estornar pagamento', confirmAction: 'primary' as const };
		if (pendingAction.type === 'reverse-mandatory') return { title: 'Estornar lançamento obrigatório?', message: 'O valor efetivamente registrado será desfeito, as parcelas deste lançamento voltarão a ficar pendentes e os pagamentos ou recebimentos anteriores serão preservados. O estorno afeta somente o Lumus.', confirmLabel: 'Estornar', confirmAction: 'primary' as const };
		if (pendingAction.type === 'reverse-movement') return { title: 'Estornar lançamento', message: 'O valor será compensado na data de hoje. O lançamento original e seu histórico serão preservados.', confirmLabel: 'Estornar', confirmAction: 'primary' as const };
		if (pendingAction.type === 'revert-balance-adjustment') return { title: 'Reverter ajuste de saldo', message: 'A diferença deste ajuste será cancelada por um estorno. As demais movimentações e o histórico serão mantidos.', confirmLabel: 'Reverter ajuste', confirmAction: 'primary' as const };
		const movementName = pendingAction.movement.name || 'movimentação selecionada';
		const movementTypeLabel = pendingAction.movement.isBankTransfer
			? 'transferência'
			: pendingAction.movement.type === 'sync'
				? 'sincronização'
				: pendingAction.movement.type === 'gain'
					? 'ganho'
					: 'despesa';

		if (pendingAction.type === 'edit-standard-movement') {
			return {
				title: 'Editar movimentação',
				message: `Deseja editar o ${movementTypeLabel} "${movementName}"?`,
				confirmLabel: 'Editar',
				confirmAction: 'primary' as const,
			};
		}

		if (pendingAction.type === 'revert-cash-rescue') {
			return {
				title: 'Estornar saque',
				message: 'O valor do saque será devolvido ao saldo da conta.',
				confirmLabel: 'Estornar saque',
				confirmAction: 'primary' as const,
			};
		}

		if (pendingAction.type === 'delete-finance-investment') {
			return {
				title: 'Excluir investimento',
				message: `Tem certeza de que deseja excluir o investimento "${movementName}"? Se existirem aportes ou resgates vinculados, a exclusão será bloqueada até você desfazer essas movimentações.`,
				confirmLabel: 'Excluir investimento',
				confirmAction: 'negative' as const,
			};
		}

		if (pendingAction.type === 'revert-investment-deposit') {
			return {
				title: 'Desfazer aporte',
				message: `Deseja desfazer o aporte "${movementName}"? O valor será removido do histórico e o saldo do investimento será ajustado automaticamente.`,
				confirmLabel: 'Desfazer aporte',
				confirmAction: 'primary' as const,
			};
		}

		if (pendingAction.type === 'revert-investment-redemption') {
			return {
				title: 'Desfazer resgate',
				message: `Deseja desfazer o resgate "${movementName}"? O valor será devolvido ao investimento e o lançamento será removido do histórico.`,
				confirmLabel: 'Desfazer resgate',
				confirmAction: 'primary' as const,
			};
		}

		if (pendingAction.type === 'revert-investment-sync') {
			return {
				title: 'Desfazer sincronização',
				message: `Deseja desfazer a sincronização "${movementName}"? O valor do investimento voltará ao estado anterior a esta conferência.`,
				confirmLabel: 'Desfazer sincronização',
				confirmAction: 'primary' as const,
			};
		}

		return {
			title: 'Excluir movimentação',
			message: `Tem certeza de que deseja excluir o ${movementTypeLabel} "${movementName}"? Essa ação não pode ser desfeita.`,
			confirmLabel: 'Excluir',
			confirmAction: 'negative' as const,
		};
	}, [pendingAction, formatCurrencyBRL, shouldHideValues]);

	const isModalOpen = Boolean(pendingAction);
	const confirmButtonAction = actionModalCopy.confirmAction;
	const handleSelectBank = React.useCallback((bank: BankActionsheetOption) => {
		setSelectedBankId(bank.id);
		setSelectedTagFilterIds([]);
		setExpandedMovementIds([]);
		setRenderedMovementIds([]);
	}, []);
	const screenTitle = isCashView
		? 'Movimentações em dinheiro'
		: activeBankId
			? `Movimentações do banco ${bankName}`
			: 'Movimentações bancárias';

	const movementInfoTip = (
		<Popover
			placement="bottom"
			size="md"
			offset={0}
			shouldFlip
			focusScope={false}
			trapFocus={false}
			trigger={triggerProps => (
				<Pressable
					{...triggerProps}
					hitSlop={8}
					accessibilityRole="button"
					accessibilityLabel="Informações sobre movimentações"
					className={webDashboardClassNames.infoButton}
				>
					<Info size={14} color={isDarkMode ? '#94A3B8' : '#64748B'} />
				</Pressable>
			)}
		>
			<PopoverBackdrop className="bg-transparent" />
			<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
				<PopoverBody className="px-3 py-3">
					<Text className={`${bodyText} text-xs leading-5`}>
						Consulte os lançamentos de bancos e dinheiro, incluindo ganhos, despesas, transferências, investimentos e ajustes. Toque em cada movimento para ver seus detalhes e as ações disponíveis.
						{recentMovements ? 'A Home mostra os seis movimentos mais recentes. Abra uma conta para consultar o extrato completo por período.' : 'Os movimentos seguem o período e os filtros selecionados.'}
					</Text>
				</PopoverBody>
			</PopoverContent>
		</Popover>
	);

	const timelineContent = (
		<VStack className={recentMovements ? webDashboardClassNames.expenseChartSection : 'mb-4 mt-6'}>
			{recentMovements ? (
				<View className={webDashboardClassNames.sectionHeading}>
					<Pressable
						className="min-h-touch flex-1 flex-row items-center justify-between gap-3 rounded-control pl-0 pr-2 lumus-focus"
						accessibilityRole="button"
						accessibilityState={{ expanded: isPeriodTimelineExpanded }}
						onPress={handleTogglePeriodTimeline}
					>
						<Heading className={webDashboardClassNames.sectionHeadingText} size="lg">
							Últimas Movimentações
						</Heading>
						<Icon
							as={isPeriodTimelineExpanded ? ChevronUpIcon : ChevronDownIcon}
							size="sm"
							className={isDarkMode ? 'text-slate-400' : 'text-slate-500'}
						/>
					</Pressable>
					{movementInfoTip}
				</View>
			) : (
				<HStack className="items-start justify-between gap-3">
					<TouchableOpacity
						activeOpacity={0.85}
						onPress={handleTogglePeriodTimeline}
						style={{ flex: 1 }}
					>
						<VStack className="px-2 pb-3">
							<HStack className="items-center gap-1">
								<Heading
									className={webDashboardClassNames.sectionHeadingText}
									size="lg"
								>
									Movimentações do período
								</Heading>
								{movementInfoTip}
							</HStack>
						</VStack>
					</TouchableOpacity>
					<TouchableOpacity
						activeOpacity={0.85}
						onPress={handleTogglePeriodTimeline}
						style={{
							minWidth: 28,
							paddingLeft: 8,
							paddingVertical: 4,
							alignItems: 'center',
							justifyContent: 'center',
							flexShrink: 0,
						}}
					>
						<Icon
							as={isPeriodTimelineExpanded ? ChevronUpIcon : ChevronDownIcon}
							size="sm"
							className={isDarkMode ? 'text-slate-400' : 'text-slate-500'}
						/>
					</TouchableOpacity>
				</HStack>
			)}

			{isPeriodTimelineExpanded && (recentMovements?.cashIncomplete ?? movementList.cashIncomplete) ? <Text className={helperText}>Alguns saques não puderam ser exibidos. Consulte um período menor no extrato.</Text> : null}
			{isPeriodTimelineExpanded && recentMovements?.incomplete ? <Text className={helperText}>Algumas movimentações não foram carregadas. Consulte o extrato.</Text> : null}
			{isPeriodTimelineExpanded ? (
				isLoading ? (
					<View
						style={{
							marginTop: 10,
							borderRadius: 18,
							borderWidth: 1,
							borderColor: timelinePalette.cardBorder,
							paddingHorizontal: 16,
							paddingVertical: 18,
						}}
					>
						<Text style={{ color: timelinePalette.subtitle }}>
							Carregando movimentações...
						</Text>
					</View>
				) : errorMessage ? (
					<View className="gap-3 py-4">
						<Text className="text-lumus-error">{errorMessage}</Text>
						<Button variant="outline" onPress={() => void fetchMovements()}>
							<ButtonText>Tentar novamente</ButtonText>
						</Button>
					</View>
				) : visibleMovements.length === 0 ? (
					<View
						style={{
							marginTop: 10,
							paddingHorizontal: 8,
							paddingVertical: 18,
						}}
					>
						<Text style={{ color: timelinePalette.subtitle }}>
							{!recentMovements && movementList.cursor ? 'Há mais movimentações para consultar.' : 'Nenhuma movimentação foi registrada para o período informado.'}
						</Text>
						{!recentMovements && movementList.cursor ? (
							<Button variant="outline" onPress={() => void movementList.loadMore()}><ButtonText>Carregar mais</ButtonText></Button>
						) : null}
					</View>
				) : (
					<View className={webDashboardClassNames.timeline}>
						{renderedMovements.map((movement, index) => {
							const movementTone = getMovementTone(movement);
							const tagMetadata = recentMovements
								? { name: movement.tagName, icon: { iconFamily: movement.tagIconFamily, iconName: movement.tagIconName, iconStyle: movement.tagIconStyle } }
								: movement.tagId ? tagMetadataById[movement.tagId] : null;
							const movementIcon =
								tagMetadata?.icon && tagMetadata.icon.iconName
									? tagMetadata.icon
									: getFallbackMovementIcon(movement);
							const movementKey = `${movement.type}:${movement.storageSource ?? 'legacy'}:${movement.id}`;
							const isExpanded = expandedMovementIds.includes(movementKey);
							const counterpartyLabel = movement.isBankTransfer
								? movementList.transferNames[movement.id] ?? (movement.bankTransferDirection === 'outgoing'
									? movement.bankTransferTargetBankNameSnapshot ?? 'Banco de destino'
									: movement.bankTransferSourceBankNameSnapshot ?? 'Banco de origem')
								: null;
							const detailItems = [
								...(movement.personId && movementList.accounts.scope?.kind === 'group'
									? [{ label: 'Registrado por', value: movement.personId === user?.uid ? 'Você' : movement.personId }] : []),
								...(movement.isBalanceAdjustment && movement.createdBy
									? [{ label: 'Registrado por', value: movement.createdBy === user?.uid ? 'Você' : relationships?.linked.find(person => person.id === movement.createdBy)?.name ?? 'Pessoa vinculada autorizada' }]
									: []),
								{
									label: 'Tipo',
									value: resolveMovementTypeLabel(movement),
								},
								{
									label: 'Data',
									value: formatMovementDate(movement.date, movement.occurrenceTime),
								},
								{
									label: 'Categoria',
									value:
										tagMetadata?.name ??
										(movement.tagId ? movement.tagId : 'Sem categoria associada'),
								},
								{
									label: movement.moneyFormat || isCashView ? 'Origem' : 'Banco',
									value: getMovementPrimarySourceLabel(movement),
								},
								...(movement.paymentMethod ? [{ label: 'Pagamento', value: movement.paymentMethod === 'credit' ? 'Crédito' : 'Débito' }] : []),
				...(movement.paymentMethod === 'credit' ? [{ label: 'Fatura', value: movement.creditPaymentStatus === 'paid' ? 'Paga' : 'Em aberto' }] : []),
								...(movement.plannedInstallmentCents !== undefined ? [
									{ label: 'Valor previsto', value: formatCurrencyBRL(movement.plannedInstallmentCents) },
									{ label: 'Diferença', value: formatCurrencyBRL(movement.valueInCents - movement.plannedInstallmentCents) },
								] : []),
							];
							const syncMetadataItems = movement.isFinanceInvestmentSync
								? [
									{
										label: 'Valor anterior',
										value:
											typeof movement.investmentSyncPreviousValueInCents === 'number'
												? formatCurrencyBRL(movement.investmentSyncPreviousValueInCents)
												: 'Não disponível',
									},
									{
										label: 'Valor sincronizado',
										value: formatCurrencyBRL(movement.valueInCents),
									},
									{
										label: 'Variação',
										value: formatDeltaCurrencyBRL(
											typeof movement.investmentSyncPreviousValueInCents === 'number'
												? movement.valueInCents - movement.investmentSyncPreviousValueInCents
												: null,
										),
									},
									{
										label: 'Motivo',
										value: getInvestmentSyncReasonLabel(movement.investmentSyncReason),
									},
								]
								: [];
							const investmentMetadataItems = movement.isFinanceInvestment
								? [
									{
										label: 'Prazo',
										value: movement.investmentRedemptionTerm
											? redemptionTermLabels[movement.investmentRedemptionTerm]
											: 'Não informado',
									},
									{
										label: 'CDI',
										value:
											typeof movement.investmentCdiPercentage === 'number'
												? `${movement.investmentCdiPercentage}%`
												: 'Não informado',
									},
								]
								: [];
							const metadataItems = [
								...detailItems,
								...(movement.isBalanceAdjustment && typeof movement.adjustmentPreviousBalanceInCents === 'number' ? [{ label: 'Saldo anterior', value: formatCurrencyBRL(movement.adjustmentPreviousBalanceInCents ?? 0) }, { label: 'Saldo informado', value: formatCurrencyBRL(movement.adjustmentTargetBalanceInCents ?? 0) }] : []),
								...(counterpartyLabel
									? [{ label: 'Contraparte', value: counterpartyLabel }]
									: []),
								...investmentMetadataItems,
								...syncMetadataItems,
							];
							const canChangeMovement = movementList.canChange(movement) && !recentMovements && !movement.historical && movement.storageSource === 'new';
							const canReverseMandatory = movementList.canReverseMandatory(movement);
							const canChangeAdjustment = !movement.isBalanceAdjustment || (movement.adjustmentStatus === 'active' && !movement.reversesAdjustmentId);
							const canChangeAdjustmentRecord = canChangeMovement && canChangeAdjustment && movement.isBalanceAdjustment === true;
							const canSettleCredit = !recentMovements && creditPaymentSubmission.supportsNewPaymentFields && movementList.canPayCredit(movement);
							const canReverseCreditPayment = canChangeMovement && movement.isCreditCardPayment === true;
							const canChangeMovementRecord = canChangeMovement && (movement.isCashRescue === true || canReverseCreditPayment);
							const canReverseAccountPair = canChangeMovement && movement.isBankTransfer === true;
							const canEditMovement = canChangeMovement && !movement.isBankTransfer && !movement.isCashRescue && !movement.isCreditCardPayment && !movement.isBalanceAdjustment && !movement.recurringTemplateId && movement.creditPaymentStatus !== 'paid';
							const usesUndoAction = canReverseMandatory || canChangeMovementRecord || canChangeAdjustmentRecord || canReverseAccountPair || canReverseCreditPayment || movement.isBalanceAdjustment ||
								movement.isInvestmentDeposit ||
								movement.isInvestmentRedemption ||
								movement.isFinanceInvestmentSync;
							const canDeleteMovement = canReverseMandatory || canEditMovement || canReverseAccountPair || canReverseCreditPayment || canChangeAdjustmentRecord;
							const secondaryActionLabel = canReverseMandatory || canChangeMovementRecord || canChangeAdjustmentRecord || canReverseAccountPair || canReverseCreditPayment ? 'Estornar' : movement.isBalanceAdjustment ? 'Reverter ajuste' : movement.isInvestmentDeposit
								? 'Desfazer aporte'
								: movement.isInvestmentRedemption
									? 'Desfazer resgate'
									: movement.isFinanceInvestmentSync
										? 'Desfazer sync'
										: 'Excluir';
							const secondaryActionIcon = usesUndoAction ? RepeatIcon : TrashIcon;

							return (
								<View key={movementKey} className={webDashboardClassNames.timelineRow}>
									<View className={webDashboardClassNames.timelineRail}>
										<View
							className={webDashboardClassNames.timelineDotRecent}
											style={{ backgroundColor: movementTone.accentColor }}
										/>
										{index < renderedMovements.length - 1 ? (
											<View
												className={webDashboardClassNames.timelineLine}
												style={{ backgroundColor: movementTone.lineColor }}
											/>
										) : null}
									</View>

									<View className={webDashboardClassNames.timelineBody}>
										<Pressable
											onPress={() => {
												if (!isExpanded && movement.isBankTransfer) void movementList.loadTransferDetails(movement);
												if (!isExpanded && movement.recurringTemplateId) void movementList.loadMandatoryDetails(movement);
												handleToggleMovementCard(movementKey);
											}}
											accessibilityRole="button"
											accessibilityLabel={`${isExpanded ? 'Recolher' : 'Expandir'} detalhes de ${movement.name}`}
											accessibilityState={{ expanded: isExpanded }}
											className={`${webDashboardClassNames.movementHeader} min-h-touch cursor-pointer rounded-2xl py-1 focus-visible:ring-2 focus-visible:ring-lumus-focus`}
										>
											<HStack className={webDashboardClassNames.movementIdentity}>
												<View
													className={`${webDashboardClassNames.movementIcon} border border-white/10`}
													style={{ backgroundColor: movementTone.iconGradient[0] }}
												>
													<TagIcon
														iconFamily={movementIcon.iconFamily}
														iconName={movementIcon.iconName}
														iconStyle={movementIcon.iconStyle}
														size={18}
														color="#FFFFFF"
													/>
												</View>

												<View className={webDashboardClassNames.movementCopy}>
													<Text
														isTruncated
														className={`${webDashboardClassNames.movementName} ${bodyText}`}
													>
														{movement.name}{movement.ownerName ? ` · ${movement.ownerName}` : ''}
													</Text>
													<Text
														isTruncated
														className={`${webDashboardClassNames.movementSubtitle} ${helperText}`}
													>
														{getMovementSummarySubtitle(movement)}
													</Text>
												</View>
											</HStack>

											<View className={webDashboardClassNames.movementAmount}>
												<Text
													className={`${webDashboardClassNames.amount} tabular-nums`}
													style={{ color: movementTone.amountColor }}
												>
													{formatSignedCurrencyBRL(movement)}
												</Text>
												{movement.isFinanceInvestmentSync ? (
													<Text
														className={`${webDashboardClassNames.dateText} ${helperText} mt-0.5 tabular-nums`}
														isTruncated
													>
														{formatDeltaCurrencyBRL(
															typeof movement.investmentSyncPreviousValueInCents === 'number'
																? movement.valueInCents - movement.investmentSyncPreviousValueInCents
																: null,
														)}
													</Text>
												) : null}
												<HStack className={webDashboardClassNames.movementDate}>
													<Icon as={CalendarDaysIcon} size="xs" className="text-slate-500" />
													<Text
														isTruncated
														className={`${webDashboardClassNames.dateText} ${helperText}`}
													>
														{formatMovementCompactDate(movement.date)}
													</Text>
													<Icon
														as={isExpanded ? ChevronUpIcon : ChevronDownIcon}
														size="sm"
														className="text-slate-500"
													/>
												</HStack>
											</View>
										</Pressable>

										{renderedMovementIds.includes(movementKey) ? (
											<MovementDetailCard
												key={`${movementKey}:detail`}
												visible={isExpanded}
												color1={movementTone.cardGradient[0]}
												color2={movementTone.accentColor}
												color3={movementTone.cardGradient[1]}
												onDisappearanceComplete={() =>
													setRenderedMovementIds(rendered =>
														rendered.filter(id => id !== movementKey),
													)
												}
											>
												<VStack className="gap-3">
															<View className={webDashboardClassNames.detailSection}>
																<Text className={webDashboardClassNames.detailLabel}>RESUMO</Text>
																<Text className={webDashboardClassNames.detailText}>
																	{getMovementDetailMessage(movement)}
																</Text>
															</View>

															<View className={webDashboardClassNames.detailGrid}>
																{metadataItems.map(item => (
																	<View
																		key={`${movement.id}-${item.label}`}
																		className={webDashboardClassNames.detailItem}
																	>
																		<Text className={webDashboardClassNames.detailLabel}>
																			{item.label}
																		</Text>
																		<Text className={webDashboardClassNames.detailText}>
																			{item.value}
																		</Text>
																	</View>
																))}
															</View>

															{movement.explanation?.trim() &&
																getMovementDetailMessage(movement) !== movement.explanation.trim() ? (
																<View className={webDashboardClassNames.detailSection}>
																	<Text className={webDashboardClassNames.detailLabel}>DESCRIÇÃO</Text>
																	<Text className={webDashboardClassNames.detailText}>
																		{movement.explanation.trim()}
																	</Text>
																</View>
															) : null}

															<View className={webDashboardClassNames.detailActions}>
																{canEditMovement ? (
																	<Pressable
																		onPress={() => handleRequestMovementAction('edit', movement)}
																		accessibilityRole="button"
																		accessibilityLabel={`Editar ${movement.name}`}
																		className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
																	>
																		<Icon as={EditIcon} size="sm" className="text-white" />
																		<Text className="text-xs font-semibold text-white">Editar</Text>
																	</Pressable>
																) : null}

										{canSettleCredit ? (
											<Pressable onPress={() => setPendingAction({ type: 'settle-credit', movement })} accessibilityRole="button"
												accessibilityLabel={`Efetivar pagamento de ${movement.name}`} className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus">
												<Icon as={RepeatIcon} size="sm" className="text-white" />
												<Text className="text-xs font-semibold text-white">Efetivar pagamento</Text>
											</Pressable>
									) : null}

																{movement.isCashRescue && canChangeMovementRecord ? (
																	<Pressable
																		onPress={() =>
																			handleRequestMovementAction('revert-cash-rescue', movement)
																		}
																		accessibilityRole="button"
												accessibilityLabel={`Estornar saque de ${movement.name}`}
																		className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
																	>
																		<Icon as={RepeatIcon} size="sm" className="text-white" />
												<Text className="text-xs font-semibold text-white">Estornar</Text>
																	</Pressable>
																) : null}

																{canDeleteMovement ? (
																	<Pressable
																		disabled={!canChangeAdjustment}
																		onPress={() => handleRequestMovementAction('delete', movement)}
																		accessibilityRole="button"
																		accessibilityLabel={`${secondaryActionLabel} ${movement.name}`}
																		className="min-h-touch flex-row items-center gap-2 rounded-xl px-2 focus-visible:ring-2 focus-visible:ring-lumus-focus"
																		style={{ opacity: usesUndoAction || canDeleteMovement ? 1 : 0.72 }}
																	>
																		<Icon as={secondaryActionIcon} size="sm" className="text-white" />
																		<Text className="text-xs font-semibold text-white">
																			{secondaryActionLabel}
																		</Text>
																	</Pressable>
																) : null}
															</View>
												</VStack>
											</MovementDetailCard>
										) : null}
									</View>
								</View>
							);
						})}
						{!recentMovements && renderedMovements.length < visibleMovements.length ? (
							<Button variant="outline" onPress={movementList.loadMore}><ButtonText>Carregar mais</ButtonText></Button>
						) : null}
					</View>
				)
			) : null}
		</VStack>
	);
	const movementDialogs = (
		<>
			{creditPaymentSubmission.referenceDialog}
			<Modal
				isOpen={Boolean(editingFinanceMovement)}
				onClose={handleCloseFinanceEditModal}
			>
				<ModalBackdrop />
				<KeyboardAvoidingView className="min-h-0 max-h-full w-full shrink items-center"
					behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
					keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
				>
					<ModalContent className={`max-w-[380px] ${modalContentClassName}`}>
						<ModalHeader>
							<ModalTitle>Editar investimento</ModalTitle>
							<ModalCloseButton onPress={handleCloseFinanceEditModal} />
						</ModalHeader>
						<ModalBody>
							<ScrollView
								keyboardShouldPersistTaps="handled"
								keyboardDismissMode="on-drag"
								contentContainerStyle={{ paddingBottom: 24 }}
							>
								<Text className={`${bodyText} mb-4 text-sm`}>
									Ajuste os dados do investimento sem sair da tela de movimentações.
								</Text>
								<VStack>
									<VStack className="mb-4">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
											Nome do investimento
										</Text>
										<Input
											className={fieldContainerClassName}
											isDisabled={isSavingFinanceMovement}
										>
											<InputField
												value={editInvestmentName}
												onChangeText={setEditInvestmentName}
												placeholder="Digite o nome do investimento"
												className={inputField}
											/>
										</Input>
									</VStack>

									<VStack className="mb-4">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
											Valor inicial
										</Text>
										<Input
											className={fieldContainerClassName}
											isDisabled={isSavingFinanceMovement}
										>
											<InputField
												value={editInvestmentInitialInput}
												onChangeText={handleInvestmentInitialInputChange}
												placeholder="Digite o valor inicial"
												keyboardType="numeric"
												className={inputField}
											/>
										</Input>
									</VStack>

									<VStack className="mb-4">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
											CDI (%)
										</Text>
										<Input
											className={fieldContainerClassName}
											isDisabled={isSavingFinanceMovement}
										>
											<InputField
												value={editInvestmentCdiInput}
												onChangeText={(text) =>
													setEditInvestmentCdiInput(sanitizeNumberInput(text))
												}
												placeholder="Digite o percentual do CDI"
												keyboardType="decimal-pad"
												className={inputField}
											/>
										</Input>
									</VStack>

									<VStack className="mb-4">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
											Prazo de resgate
										</Text>
										<WebSelectField
											options={redemptionOptions}
											value={editInvestmentTerm}
											onChange={value => setEditInvestmentTerm(value as RedemptionTerm)}
											isDisabled={isSavingFinanceMovement}
											accessibilityLabel="Prazo de resgate"
										/>
									</VStack>

									<VStack className="mb-4">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
											Banco
										</Text>
										<WebSelectField
											options={bankOptions.length > 0
												? bankOptions.map(bankItem => ({ value: bankItem.id, label: bankItem.name }))
												: [{ value: 'no-bank', label: 'Nenhum banco disponível', disabled: true }]}
											value={editInvestmentBankId ?? ''}
											onChange={value => setEditInvestmentBankId(value)}
											placeholder="Selecione o banco"
											isDisabled={isSavingFinanceMovement || bankOptions.length === 0}
											accessibilityLabel="Banco"
										/>
									</VStack>

									<VStack className="mb-1">
										<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
											Descrição
										</Text>
										<Textarea
											className={textareaContainerClassName}
											isDisabled={isSavingFinanceMovement}
										>
											<TextareaInput
												value={editInvestmentDescription}
												onChangeText={setEditInvestmentDescription}
												placeholder="Adicione um contexto para este investimento"
												className={inputField}
											/>
										</Textarea>
									</VStack>
								</VStack>
							</ScrollView>
						</ModalBody>
						<ModalFooter className="gap-3">
							<Button
								variant="outline"
								onPress={handleCloseFinanceEditModal}
								isDisabled={isSavingFinanceMovement}
								className={submitButtonCancelClassName}
							>
								<ButtonText>Cancelar</ButtonText>
							</Button>
							<Button
								onPress={handleSubmitFinanceEdit}
								isDisabled={isSavingFinanceMovement}
								className={submitButtonClassName}
							>
								{isSavingFinanceMovement ? (
									<>
										<ButtonSpinner />
										<ButtonText>Salvando</ButtonText>
									</>
								) : (
									<ButtonText>Salvar alterações</ButtonText>
								)}
							</Button>
						</ModalFooter>
					</ModalContent>
				</KeyboardAvoidingView>
			</Modal>

			<Modal isOpen={isModalOpen} onClose={handleCloseActionModal}>
				<ModalBackdrop />
				<ModalContent className={`max-w-[360px] ${modalContentClassName}`}>
					<ModalHeader>
						<ModalTitle>{actionModalCopy.title}</ModalTitle>
						<ModalCloseButton onPress={handleCloseActionModal} />
					</ModalHeader>
					<ModalBody>
						<Text className={bodyText}>{actionModalCopy.message}</Text>
					</ModalBody>
					<ModalFooter className="gap-3">
						<Button
							variant="outline"
							onPress={handleCloseActionModal}
							isDisabled={isProcessingAction}
							className={submitButtonCancelClassName}
						>
							<ButtonText>Cancelar</ButtonText>
						</Button>
						<Button
							variant="solid"
							action={confirmButtonAction}
							onPress={handleConfirmAction}
							isDisabled={isProcessingAction}
							className={submitButtonClassName}
						>
							{isProcessingAction ? (
								<>
									<ButtonSpinner />
									<ButtonText>Processando</ButtonText>
								</>
							) : (
								<ButtonText>{actionModalCopy.confirmLabel}</ButtonText>
							)}
						</Button>
					</ModalFooter>
				</ModalContent>
			</Modal>
		</>
	);
	if(recentMovements) return <>{timelineContent}{movementDialogs}</>;

	return (
		<SafeAreaView
			className="flex-1"
			edges={['left', 'right', 'bottom']}
			style={{ backgroundColor: surfaceBackground }}
		>
			<StatusBar
				barStyle={isDarkMode ? 'light-content' : 'dark-content'}
			/>
			<GestureHandlerRootView style={{ flex: 1, width: '100%', backgroundColor: surfaceBackground }}>
				<View className="flex-1" style={{ backgroundColor: surfaceBackground }}>
					<ScrollView
							scrollEventThrottle={400}
							onScroll={({ nativeEvent }) => {
								if (nativeEvent.layoutMeasurement.height + nativeEvent.contentOffset.y >= nativeEvent.contentSize.height - 160) void movementList.loadMore();
							}}
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
						showsVerticalScrollIndicator={false}
						className="flex-1"
						contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
						refreshControl={
							<RefreshControl
								refreshing={isRefreshing}
								onRefresh={() => void fetchMovements(true)}
								tintColor="#FACC15"
							/>
						}
					>
						<View
							className="flex-1"
							style={{ backgroundColor: surfaceBackground, position: 'relative' }}
						>
							<View
								className={`absolute top-0 left-0 right-0 ${cardBackground}`}
								style={{ height: heroHeight }}
							>
								<RNImage
									source={LoginWallpaper}
									accessible={false}
									style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%', borderBottomLeftRadius: 24, borderBottomRightRadius: 24 }}
									resizeMode="cover"
								/>

								<WebScreenHero
									title={screenTitle}
									Illustration={BankMovementsIllustration}
									isDarkMode={isDarkMode}
									topPadding={insets.top + 24}
								/>
							</View>

							<View
								className={`flex-1 rounded-t-3xl ${cardBackground} ${bankMovementsSheetClassName}`}
								style={{
									marginTop: heroHeight - 64,
									backgroundColor: surfaceBackground,
									position: 'relative',
									zIndex: 3,
								}}
							>
								<VStack
									className={`justify-between ${webDashboardClassNames.webContentFrame} ${webDashboardClassNames.webContentPadding} ${webDashboardClassNames.bankMovementsContentPadding}`}
									style={{ marginTop: 0 }}
								>


<VStack className="w-full mb-4">
										<VStack className="gap-2">
											{!isCashView ? (
												<VStack>
													<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Banco</Text>
													<BankActionsheetSelector
														options={bankOptions}
														selectedId={activeBankId || null}
														selectedLabel={activeBankId ? bankName : null}
														selectedOption={selectedBankOption}
														onSelect={handleSelectBank}
														onEndReached={() => void movementList.accounts.load('active', true)}
														isDarkMode={isDarkMode}
														bodyTextClassName={bodyText}
														helperTextClassName={helperText}
														triggerClassName={fieldBankContainerClassName}
														placeholder="Escolha o banco para consultar"
														sheetTitle="Escolher banco"
														emptyMessage="Nenhum banco ativo está disponível. Cadastre um banco para consultar movimentos."
														triggerHint="Selecione a conta que deseja consultar."
														accessibilityLabel="Escolher banco para consultar movimentações"
													/>
												</VStack>
											) : null}
											<HStack className="w-full gap-4">
												<VStack className="flex-1">
													<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Data inicial</Text>
													<DatePickerField
														value={startDateInput}
														onChange={formatted => handleDateSelect(formatted, 'start')}
														triggerClassName={fieldContainerClassName}
														inputClassName={inputField}
														placeholder="Selecione a data inicial"
														isDisabled={isMovementFilterDisabled}
													/>
												</VStack>

												<VStack className="flex-1">
													<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Data final</Text>
													<DatePickerField
														value={endDateInput}
														onChange={formatted => handleDateSelect(formatted, 'end')}
														triggerClassName={fieldContainerClassName}
														inputClassName={inputField}
														placeholder="Selecione a data final"
														isDisabled={isMovementFilterDisabled}
													/>
												</VStack>
											</HStack>
											<VStack>
												<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>
													Tipo de movimentação
												</Text>
												<View className={`${notTintedCardClassName} w-full p-1.5`}>
													<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
														<MantineTabs
															value={movementFilter}
															onChange={value => {
																if (isMovementFilterDisabled) {
																	return;
																}

																if (value === 'all' || value === 'gain' || value === 'expense') {
																	setMovementFilter(value);
																}
															}}
															variant="pills"
															radius="md"
															color="yellow"
															style={MANTINE_MOVEMENT_TABS_CSS_VARIABLES}
															classNames={MANTINE_MOVEMENT_TABS_CLASS_NAMES}
															styles={movementFilterTabsStyles}
														>
															<MantineTabs.List grow aria-label="Tipo de movimentação">
																{movementFilterOptions.map(option => {
																	const isSelected = movementFilter === option.value;

																	return (
																		<MantineTabs.Tab
																			key={option.value}
																			value={option.value}
																			disabled={isMovementFilterDisabled}
																			leftSection={
																				<Icon
																					as={option.icon}
																					size="sm"
																					className={
																						isSelected
																							? 'text-white'
																							: movementFilterPalette.unselectedIconClassName
																					}
																				/>
																			}
																		>
																			{option.label}
																		</MantineTabs.Tab>
																	);
																})}
															</MantineTabs.List>
														</MantineTabs>
													</MantineProvider>
												</View>
											</VStack>

											<VStack>
												<HStack className="items-center justify-between gap-3">
													<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Categorias</Text>
												</HStack>

												<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
													<TagsInput
														aria-label="Filtrar movimentações por categoria"
														data={tagInputData}
														value={selectedTagFilterIds}
														onChange={handleTagInputChange}
														acceptValueOnBlur={false}
														clearable
														clearButtonProps={{
															'aria-label': 'Limpar todas as categorias',
															style: MANTINE_TAGS_INPUT_CLEAR_BUTTON_STYLE,
														}}
														filter={tagInputFilter}
														maxDropdownHeight={240}
														disabled={isMovementFilterDisabled || availableTagFilters.length === 0}
														placeholder={
															!canUseMovementFilters
																? 'Selecione um banco para filtrar categorias'
																: selectedTagFilterIds.length > 0
																	? undefined
																	: availableTagFilters.length > 0
																		? 'Selecione alguma categoria'
																		: 'Sem categorias disponíveis para este filtro'
														}
														classNames={MANTINE_TAGS_INPUT_CLASS_NAMES}
														styles={tagInputStyles}
														renderOption={({ option }) => {
															const tagOption = availableTagFilters.find(item => item.id === String(option.value));
															const iconColor = LUMUS_RUNTIME_COLORS.light.surface;

															return (
																<span className="flex w-full items-center justify-between gap-2.5">
																	<span className="inline-flex items-center gap-2">
																		{tagOption?.icon?.iconName ? (
																			<TagIcon
																				iconFamily={tagOption.icon.iconFamily}
																				iconName={tagOption.icon.iconName}
																				iconStyle={tagOption.icon.iconStyle}
																				size={14}
																				color={iconColor}
																			/>
																		) : (
																			<TagsIcon size={14} color={iconColor} />
																		)}
																		<span>{tagOption?.label ?? String(option.value)}</span>
																	</span>
																	<span className="text-xs text-white">
																		{tagOption?.movementCount ?? 0}
																	</span>
																</span>
															);
														}}
														renderPill={({ option, onRemove, disabled }) => {
															const tagOption = availableTagFilters.find(item => item.id === String(option.value));

															return (
																<Pill
																	withRemoveButton={!disabled}
																	onRemove={onRemove}
																	disabled={disabled}
																	size="sm"
																	removeButtonProps={{
																		'aria-label': `Remover a categoria ${tagOption?.label ?? String(option.value)}`,
																	}}
																	styles={MANTINE_SELECTED_PILL_STYLES}
																>
																	{tagOption?.label ?? String(option.value)}
																</Pill>
															);
														}}
													/>
												</MantineProvider>
											</VStack>

										</VStack>
									</VStack>

									{errorMessage && (
										<View className={`${fieldContainerCardClassName} px-4 py-4 mb-4`}>
											<Text accessibilityLiveRegion="polite" className="text-sm text-red-600 dark:text-red-400">{errorMessage}</Text>
										<Button className="mt-3 min-h-touch rounded-control lumus-focus" action="primary" onPress={() => void fetchMovements()}>
											<ButtonText className="text-white">Tentar novamente</ButtonText>
										</Button>
										</View>
									)}

									<VStack className="mb-5">
										<VStack className="px-2 pb-3 gap-1">
											<Heading className="text-lg uppercase tracking-widest" size="lg">
												{filteredSummaryTitle}
											</Heading>
										</VStack>

						<HStack className="mb-3 gap-3">
							<View accessibilityLiveRegion="polite" style={{ flex: 1, minHeight: 100, borderRadius: 24, borderWidth: 1, borderColor: periodSummaryPalette.neutralBorder, paddingHorizontal: 16, paddingVertical: 12 }} className="min-h-24 rounded-section px-4 py-3">
								<VStack className="flex-1 justify-between">
									<Text className="text-xs uppercase tracking-wide" style={{ color: periodSummaryPalette.subtitle }}>{summaryPrimaryBalanceLabel}</Text>
									<Heading size="md" className={`tabular-nums ${summaryPrimaryBalanceValueClassName}`}>{summaryPrimaryBalanceValue}</Heading>
								</VStack>
							</View>
							{!isCashView ? (
								<View accessibilityLiveRegion="polite" style={{ flex: 1, minHeight: 100, borderRadius: 24, borderWidth: 1, borderColor: periodSummaryPalette.neutralBorder, paddingHorizontal: 16, paddingVertical: 12 }} className="min-h-24 rounded-section px-4 py-3">
									<VStack className="flex-1 justify-between">
										<Text className="text-xs uppercase tracking-wide" style={{ color: periodSummaryPalette.subtitle }}>Fatura em aberto</Text>
										<Heading size="md" numberOfLines={1} adjustsFontSizeToFit className="tabular-nums" style={{ color: LUMUS_CREDIT_MOVEMENT_TONE.accentColor }}>{creditOutstandingValue}</Heading>
										<Text className="text-xs" style={{ color: periodSummaryPalette.subtitle }}>{creditPurchaseCountValue}</Text>
									</VStack>
								</View>
							) : null}
						</HStack>

										<HStack className="gap-3">
											<View
												style={{
													flex: 1,
													minHeight: 100,
													borderRadius: 24,
													borderWidth: 1,
													borderColor: periodSummaryPalette.neutralBorder,
													paddingHorizontal: 16,
													paddingVertical: 12,
												}}
											>
												<VStack className="flex-1 justify-between">
													<HStack className="items-center justify-between gap-2">
														<Text
															className="text-xs uppercase tracking-wide"
															style={{ color: periodSummaryPalette.subtitle }}
														>
															Ganhos
														</Text>
														<Icon as={ArrowUpIcon} size="sm" className="text-emerald-500" />
													</HStack>
													<Heading size="md" style={{ color: periodSummaryPalette.gainText }}>
														{formatPeriodTotal(filteredTotals.totalGains)}
													</Heading>
												</VStack>
											</View>

											<View
												style={{
													flex: 1,
													minHeight: 100,
													borderRadius: 24,
													borderWidth: 1,
													borderColor: periodSummaryPalette.neutralBorder,
													paddingHorizontal: 16,
													paddingVertical: 12,
												}}
											>
												<VStack className="flex-1 justify-between">
													<HStack className="items-center justify-between gap-2">
														<Text
															className="text-xs uppercase tracking-wide"
															style={{ color: periodSummaryPalette.subtitle }}
														>
															Despesas
														</Text>
														<Icon as={ArrowDownIcon} size="sm" className="text-rose-500" />
													</HStack>
													<Heading size="md" style={{ color: periodSummaryPalette.expenseText }}>
														{formatPeriodTotal(filteredTotals.totalExpenses)}
													</Heading>
												</VStack>
											</View>
										</HStack>

										<View
											style={{
												marginTop: 12,
												borderRadius: 24,
												borderWidth: 1,
												borderColor: periodSummaryPalette.neutralBorder,
												paddingHorizontal: 16,
												paddingVertical: 14,
											}}
										>
											<VStack className="gap-3">
												<HStack className="items-center justify-between gap-3">
													<VStack className="flex-1 gap-1">
														<Text
															className="text-xs uppercase tracking-wide"
															style={{ color: periodSummaryPalette.subtitle }}
														>
															Saldo do filtro
														</Text>
														<Heading
															size="sm"
															style={{
																color:
																	filteredBalanceInCents >= 0
																		? periodSummaryPalette.gainText
																		: periodSummaryPalette.expenseText,
															}}
														>
															{formatPeriodTotal(filteredBalanceInCents)}
														</Heading>
													</VStack>

													<VStack className="items-end gap-1">
														<Text
															className="text-xs uppercase tracking-wide"
															style={{ color: periodSummaryPalette.subtitle }}
														>
															Movimentações
														</Text>
														<Text
															style={{
																color: periodSummaryPalette.title,
																fontSize: 20,
																fontWeight: '700',
															}}
														>
															{visibleMovements.length}
														</Text>
													</VStack>
												</HStack>
											</VStack>
										</View>

										<Button
											className={`${submitButtonClassName} mt-4`}
											onPress={() => {
												void handleExportPeriodSummaryPdf();
											}}
											isDisabled={
												isMovementFilterDisabled ||
												Boolean(errorMessage) || isExportingPdf ||
												!parseDateFromBR(startDateInput) ||
												!parseDateFromBR(endDateInput)
											}
										>
											{isExportingPdf ? (
												<>
													<ButtonSpinner />
													<ButtonText>Gerando PDF</ButtonText>
												</>
											) : (
												<>
													<Icon
														as={DownloadIcon}
														size="sm"
														className="text-white"
													/>
													<ButtonText>Baixar resumo em PDF</ButtonText>
												</>
											)}
										</Button>
									</VStack>

									{(activeBankId || isCashView) &&
										(isLoading || (!errorMessage && dailyMovementChartData.length > 0)) ? (
										<VStack className="mb-4">
											<VStack className="px-2 pb-1">
												<Heading className={webDashboardClassNames.sectionHeadingText} size="lg">
													Ganhos e despesas por dia
												</Heading>
											</VStack>

											{isLoading || isRefreshing || errorMessage ? (
												<Text className={`${helperText} px-2 py-3`}>
													{errorMessage ? 'Gráfico indisponível. Tente carregar o extrato novamente.' : 'Atualizando o gráfico do período...'}
												</Text>
											) : (
												<BankMovementsDailyAreaChart
													data={dailyMovementChartData}
													isDarkMode={isDarkMode}
													shouldHideValues={shouldHideValues}
												/>
											)}
										</VStack>
									) : null}

									{timelineContent}
								</VStack>
							</View>
						</View>
					</ScrollView>
				</View>

				<View
					style={{
						marginHorizontal: 0,
						paddingBottom: 0,
						flexShrink: 0,
					}}
				>
					<Navigator defaultValue={0} onHardwareBack={handleBackToHome} />
				</View>

				{movementDialogs}
			</GestureHandlerRootView>
		</SafeAreaView>
	);
}
