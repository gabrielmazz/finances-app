import { Input, InputField } from '@/components/ui/input';
import LegacyRecordLookup from '@/components/uiverse/shared/legacy-record-lookup';
import { useConfigurationBanks } from '@/hooks/useConfigurationBanks';
import { showFeatureUnavailable } from '@/components/app/feature-unavailable';
import type { TagReferenceSummary } from '@/types/presentation/tag';
import type { Category, CategorySource } from '@/domain/categories';
import { useCategories } from '@/hooks/useCategories';
import { errorMessage } from '@/application/errors';
import { showNotifierAlert } from '@/components/uiverse/feedback/notifier-alert';

import React from 'react';
import { Pressable,Text as RNText,ScrollView } from 'react-native';
import {
	MANTINE_MOVEMENT_TABS_CLASS_NAMES,
	MANTINE_MOVEMENT_TABS_CSS_VARIABLES,
	getMantineTabsStyles,
} from '@/design-system/mantine';
import { MantineProvider,Tabs as MantineTabs } from '@mantine/core';
import '@mantine/core/styles.css';

// Importações relacionadas ao Gluestack UI
import {
Accordion,
AccordionContent,
AccordionHeader,
AccordionIcon,
AccordionItem,
AccordionTitleText,
AccordionTrigger
} from '@/components/ui/accordion';
import { Button,ButtonIcon,ButtonSpinner,ButtonText } from '@/components/ui/button';
import { Heading } from '@/components/ui/heading';
import { AddIcon,ChevronDownIcon,ChevronUpIcon,EditIcon,TrashIcon } from '@/components/ui/icon';
import { Image } from '@/components/ui/image';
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
import { Skeleton } from '@/components/ui/skeleton';
import {
Table,
TableBody,
TableCaption,
TableData,
TableHead,
TableHeader,
TableRow,
} from '@/components/ui/table';
import { Text } from '@/components/ui/text';

// Importações relacionadas à navegação e autenticação

// Componentes do Uiverse
import CategoryAvailabilitySelector from '@/components/uiverse/categories/category-availability-selector';
import type { TagActionsheetOption } from '@/components/uiverse/categories/tag-actionsheet-selector';
import TagActionsheetSelector from '@/components/uiverse/categories/tag-actionsheet-selector';
import Navigator from '@/components/uiverse/navigation/navigator';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';

import LoginWallpaper from '@/assets/Background/wallpaper01.png';
import { Box } from '@/components/ui/box';
import { HStack } from '@/components/ui/hstack';
import { Switch } from '@/components/ui/switch';
import { VStack } from '@/components/ui/vstack';

import { useRouteVisibility } from '@/contexts/RouteVisibilityContext';
import { useAppTheme } from '@/contexts/ThemeContext';
import { useValueVisibility } from '@/contexts/ValueVisibilityContext';
import { BankIcon } from '@/hooks/useBankIcons';
import { useScreenStyles } from '@/hooks/useScreenStyle';
import type { TagIconFamily,TagIconStyle } from '@/hooks/useTagIcons';
import { TagIcon } from '@/hooks/useTagIcons';
import {
getCategoryAvailabilitySummary,
isCategoryAvailabilityPreset,
type CategoryAvailabilityFields,
type CategoryAvailabilityPreset,
} from '@/utils/categoryAvailability';
import { APP_ROUTE_PATHS,getRouteVisibilityKeyForPath,navigateToRoute,type AppRoutePath } from '@/utils/navigation';
import type { TagUsageType } from '@/utils/tagUsage';

// Importação do SVG
import BankBalanceAdjustmentIllustration from '@/assets/UnDraw/bankBalanceAdjustmentScreen.svg';
import AddRegisterBankScreenIllustration from '../../assets/UnDraw/addRegisterBankScreen.svg';
import AddRegisterTagScreenIllustration from '../../assets/UnDraw/addRegisterTagScreen.svg';
import ConfigurationIllustration from '../../assets/UnDraw/configurationsScreen.svg';
import FinancialListIllustration from '../../assets/UnDraw/financialListScreen.svg';
import ScreenConfigurationsSettingsIllustration from '../../assets/UnDraw/screenConfigurationsSettings.svg';

import { Info,Power,PowerOff } from 'lucide-react-native';

type AccordionItem = {
	id: string;
	group: 'relations' | 'advanced';
	title: string;
	content: string;
	cardTitle?: string;
	Illustration: React.ComponentType<any>;
	action?: { route: AppRoutePath; label: string };
	showBanksTable?: boolean;
	showTagsTable?: boolean;
	showValueVisibilitySwitch?: boolean;
	showThemeSwitch?: boolean;
	showActionShortcut?: boolean;
};

const accordionItems: AccordionItem[] = [
	{
		id: 'bank-balance-adjustment', group: 'relations', title: 'Ajuste de saldo',
		content: 'Corrija uma diferença entre o saldo real do banco e o Lumus quando não conseguir identificar sua origem. O ajuste pode ser editado ou revertido nas movimentações.',
		cardTitle: 'Conferir o saldo do banco', Illustration: BankBalanceAdjustmentIllustration,
		showActionShortcut: true,
		action: { route: APP_ROUTE_PATHS.bankBalanceAdjustment, label: 'Ajustar saldo do banco' },
	},
	{
		id: 'item-2',
		group: 'relations',
		title: 'Bancos',
		content:
			'Para adicionar um novo banco, acesse a seção de configurações e clique em "Adicionar Banco". Insira os detalhes do banco e confirme para salvar.',
		cardTitle: 'Bancos cadastrados',
		Illustration: AddRegisterBankScreenIllustration,
		showBanksTable: true,
		action: {
			route: APP_ROUTE_PATHS.addRegisterBank,
			label: 'Adicionar Banco',
		},
	},
	{
		id: 'item-3',
		group: 'relations',
		title: 'Categorias',
		content:
			'Para adicionar uma nova categoria, acesse a seção de configurações e clique em "Adicionar Categoria". Insira o nome desejado e confirme para salvar.',
		cardTitle: 'Categorias do aplicativo',
		Illustration: AddRegisterTagScreenIllustration,
		showTagsTable: true,
		action: {
			route: APP_ROUTE_PATHS.addRegisterTag,
			label: 'Adicionar Categoria',
		},
	},
	{
		id: 'item-5',
		group: 'advanced',
		title: 'Preferências de valores financeiros',
		content: 'Ative ou desative a exibição de valores financeiros em todo o aplicativo.',
		cardTitle: 'Privacidade dos valores',
		Illustration: FinancialListIllustration,
		showValueVisibilitySwitch: true,
	},
	{
		id: 'item-6',
		group: 'advanced',
		title: 'Configurações das telas',
		content:
			'Configure o comportamento de retorno e limpeza dos campos depois de salvar registros nas telas do aplicativo.',
		cardTitle: 'Configurações por tela',
		Illustration: ScreenConfigurationsSettingsIllustration,
		showActionShortcut: true,
		action: {
			route: APP_ROUTE_PATHS.screenSettings,
			label: 'Abrir configurações das telas',
		},
	},
	{
		id: 'item-7',
		group: 'advanced',
		title: 'Tema do aplicativo',
		content: 'Alterne entre o modo claro e escuro para personalizar a aparência do app.',
		cardTitle: 'Aparência do aplicativo',
		Illustration: ConfigurationIllustration,
		showThemeSwitch: true,
	},
];

type PendingAction =
	| {
		type: 'delete-bank';
		payload: { bankId: string; bankName: string; archived?: boolean; financialSource?: string };
	}
	| {
		type: 'toggle-bank-status';
		payload: { bankId: string; bankName: string; isActive: boolean };
	}
	| {
		type: 'edit-bank';
		payload: {
			bank: { id: string; name: string; colorHex?: string | null; iconKey?: string | null; isActive: boolean };
		};
	}
	| {
		type: 'delete-tag';
		payload: { tagId: string; tagName: string; source: CategorySource };
	}
	| {
		type: 'tag-in-use';
		payload: { tagName: string; references: TagReferenceSummary };
	};

type TablePaginationKey = 'banks' | 'tags';
type CategoryFilterValue = 'all' | 'expense' | 'mandatory-expense' | 'gain' | 'mandatory-gain';

type PaginatedTableResult<T> = {
	items: T[];
	currentPage: number;
	totalPages: number;
	totalItems: number;
	startIndex: number;
	endIndex: number;
	hasPagination: boolean;
	hasMore?: boolean;
};

// Limite por página segue a convenção documentada em [[Configurações]].
const CONFIGURATIONS_TABLE_PAGE_SIZE = 5;
const CONFIGURATION_ACCORDION_ILLUSTRATION_SIZE = 82;

const getTagReferenceMessage = (references: TagReferenceSummary) => {
	const items = [
		references.expenses ? `${references.expenses} despesa(s)` : null,
		references.gains ? `${references.gains} ganho(s)` : null,
		references.mandatoryExpenses ? `${references.mandatoryExpenses} despesa(s) recorrente(s)` : null,
		references.mandatoryGains ? `${references.mandatoryGains} ganho(s) recorrente(s)` : null,
	].filter((item): item is string => Boolean(item));

	return items.join(', ');
};

function paginateTableItems<T>(items: T[], requestedPage: number): PaginatedTableResult<T> {
	const totalItems = items.length;
	const totalPages = Math.max(1, Math.ceil(totalItems / CONFIGURATIONS_TABLE_PAGE_SIZE));
	const currentPage = Math.min(Math.max(requestedPage, 1), totalPages);
	const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * CONFIGURATIONS_TABLE_PAGE_SIZE;
	const endIndex = totalItems === 0 ? 0 : Math.min(startIndex + CONFIGURATIONS_TABLE_PAGE_SIZE, totalItems);

	return {
		items: items.slice(startIndex, endIndex),
		currentPage,
		totalPages,
		totalItems,
		startIndex,
		endIndex,
		hasPagination: totalItems > CONFIGURATIONS_TABLE_PAGE_SIZE,
	};
}

function ConfigurationsSkeleton({
	topSummaryCardClassName,
	compactCardClassName,
	notTintedCardClassName,
	fieldContainerClassName,
	addTagButtonClassName,
	skeletonBaseColor,
	skeletonHighlightColor,
	skeletonMutedBaseColor,
	skeletonMutedHighlightColor,
}: {
	topSummaryCardClassName: string;
	compactCardClassName: string;
	notTintedCardClassName: string;
	fieldContainerClassName: string;
	addTagButtonClassName: string;
	skeletonBaseColor: string;
	skeletonHighlightColor: string;
	skeletonMutedBaseColor: string;
	skeletonMutedHighlightColor: string;
}) {
	const renderTableRow = ({
		key,
		actionCount,
		showColorIndicator = false,
		showTagIcon = false,
		showMetaLine = false,
	}: {
		key: string;
		actionCount: number;
		showColorIndicator?: boolean;
		showTagIcon?: boolean;
		showMetaLine?: boolean;
	}) => (
		<HStack key={key} className="items-center gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
			<HStack className="min-w-0 flex-1 items-center gap-3">
				{showColorIndicator ? (
					<Skeleton
						className="h-3 w-3 rounded-full"
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
				) : null}
				{showTagIcon ? (
					<Skeleton
						className="h-11 w-11 rounded-2xl"
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
				) : null}
				<VStack className="min-w-0 flex-1 gap-2">
					<Skeleton
						className="h-4 w-40 max-w-full"
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
					{showMetaLine ? (
						<Skeleton
							className="h-3 w-32 max-w-full"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
					) : null}
					<Skeleton
						className="h-3 w-28 max-w-full"
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
				</VStack>
			</HStack>
			<HStack className="items-center gap-2">
				{Array.from({ length: actionCount }).map((_, index) => (
					<Skeleton
						key={`${key}-action-${index}`}
						className="h-10 w-10 rounded-2xl"
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
				))}
			</HStack>
		</HStack>
	);

	const renderTableSection = ({
		titleWidthClassName,
		actionHeaderWidthClassName,
		actionCount,
		showColorIndicator = false,
		showTagIcon = false,
		showMetaLine = false,
		showFilter = false,
	}: {
		titleWidthClassName: string;
		actionHeaderWidthClassName: string;
		actionCount: number;
		showColorIndicator?: boolean;
		showTagIcon?: boolean;
		showMetaLine?: boolean;
		showFilter?: boolean;
	}) => (
		<VStack className="gap-3">
			<Skeleton
				className="h-10 rounded-2xl"
				baseColor={skeletonBaseColor}
				highlightColor={skeletonHighlightColor}
			/>

			{showFilter ? (
				<Box className={`${notTintedCardClassName} px-4 py-4`}>
					<VStack className="gap-2">
						<Skeleton
							className="h-4 w-36"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
						<Skeleton
							className={`${fieldContainerClassName} w-full`}
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
					</VStack>
				</Box>
			) : null}

			<Box className={`${notTintedCardClassName} overflow-hidden`}>
				<HStack className="items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
					<Skeleton
						className={`h-4 ${titleWidthClassName}`}
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
					<Skeleton
						className={`h-4 ${actionHeaderWidthClassName}`}
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
				</HStack>
				{renderTableRow({
					key: `${titleWidthClassName}-row-1`,
					actionCount,
					showColorIndicator,
					showTagIcon,
					showMetaLine,
				})}
				{renderTableRow({
					key: `${titleWidthClassName}-row-2`,
					actionCount,
					showColorIndicator,
					showTagIcon,
					showMetaLine,
				})}
				<VStack className="gap-3 px-4 py-4">
					<Skeleton
						className="h-3 w-44"
						baseColor={skeletonBaseColor}
						highlightColor={skeletonHighlightColor}
					/>
					<HStack className="justify-center gap-2">
						<Skeleton
							className="h-8 w-8 rounded-2xl"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
						<Skeleton
							className="h-8 w-8 rounded-2xl"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
						<Skeleton
							className="h-8 w-8 rounded-2xl"
							baseColor={skeletonBaseColor}
							highlightColor={skeletonHighlightColor}
						/>
					</HStack>
				</VStack>
			</Box>
		</VStack>
	);

	const renderAccordionHeader = (titleWidthClassName: string) => (
		<HStack className="items-center justify-between gap-3 py-2">
			<Skeleton
				className={`h-5 ${titleWidthClassName} max-w-[85%]`}
				baseColor={skeletonBaseColor}
				highlightColor={skeletonHighlightColor}
			/>
			<Skeleton
				className="h-5 w-5 rounded-full"
				baseColor={skeletonBaseColor}
				highlightColor={skeletonHighlightColor}
			/>
		</HStack>
	);

	return (
		<VStack className="mt-4 gap-5">
			<VStack className="gap-4">
				<Skeleton
					className="h-5 w-44"
					baseColor={skeletonMutedBaseColor}
					highlightColor={skeletonMutedHighlightColor}
				/>

				<HStack className="gap-3">
					{Array.from({ length: 2 }).map((_, index) => (
						<Box
							key={`configurations-summary-skeleton-${index}`}
							className={`${notTintedCardClassName} min-w-[145px] flex-1 px-4 py-4`}
						>
							<VStack className="gap-3">
								<Skeleton
									className="h-3 w-20"
									baseColor={skeletonMutedBaseColor}
									highlightColor={skeletonMutedHighlightColor}
								/>
								<Skeleton
									className="h-6 w-24"
									baseColor={skeletonMutedBaseColor}
									highlightColor={skeletonMutedHighlightColor}
								/>
							</VStack>
						</Box>
					))}
				</HStack>

				<VStack className="gap-3">
					<VStack className="gap-2">
						<Skeleton
							className="h-3 w-24"
							baseColor={skeletonMutedBaseColor}
							highlightColor={skeletonMutedHighlightColor}
						/>
						<Skeleton
							className={`${fieldContainerClassName} w-full`}
							baseColor={skeletonMutedBaseColor}
							highlightColor={skeletonMutedHighlightColor}
						/>
					</VStack>

					<HStack className="items-end gap-3">
						<VStack className="flex-1 gap-2">
							<Skeleton
								className="h-3 w-24"
								baseColor={skeletonMutedBaseColor}
								highlightColor={skeletonMutedHighlightColor}
							/>
							<Skeleton
								className={`${fieldContainerClassName} w-full`}
								baseColor={skeletonMutedBaseColor}
								highlightColor={skeletonMutedHighlightColor}
							/>
						</VStack>
						<Skeleton
							className={addTagButtonClassName}
							baseColor={skeletonMutedBaseColor}
							highlightColor={skeletonMutedHighlightColor}
						/>
					</HStack>
				</VStack>
			</VStack>

			<VStack className="gap-4">
				<Skeleton
					className="h-5 w-56"
					baseColor={skeletonMutedBaseColor}
					highlightColor={skeletonMutedHighlightColor}
				/>

				<VStack className="gap-4">
					<Box className={`${compactCardClassName} px-0 py-1`}>
						<VStack className="gap-3">
							{renderAccordionHeader('w-[78%]')}
							{renderTableSection({
								titleWidthClassName: 'w-20',
								actionHeaderWidthClassName: 'w-12',
								actionCount: 1,
							})}
						</VStack>
					</Box>

					<Box className={`${compactCardClassName} px-0 py-1`}>
						<VStack className="gap-3">
							{renderAccordionHeader('w-[74%]')}
							{renderTableSection({
								titleWidthClassName: 'w-16',
								actionHeaderWidthClassName: 'w-24',
								actionCount: 3,
								showColorIndicator: true,
							})}
						</VStack>
					</Box>

					<Box className={`${compactCardClassName} px-0 py-1`}>
						<VStack className="gap-3">
							{renderAccordionHeader('w-[70%]')}
							{renderTableSection({
								titleWidthClassName: 'w-12',
								actionHeaderWidthClassName: 'w-16',
								actionCount: 2,
								showTagIcon: true,
								showMetaLine: true,
								showFilter: true,
							})}
						</VStack>
					</Box>

					<Box className={`${compactCardClassName} px-0 py-1`}>
						<VStack className="gap-3">
							{renderAccordionHeader('w-[76%]')}
							{renderTableSection({
								titleWidthClassName: 'w-28',
								actionHeaderWidthClassName: 'w-12',
								actionCount: 1,
							})}
						</VStack>
					</Box>

					<Box className={`${compactCardClassName} px-0 py-1`}>
						<VStack className="gap-3">
							{renderAccordionHeader('w-[58%]')}
							<Box className={`${notTintedCardClassName} px-4 py-4`}>
								<HStack className="items-center justify-between gap-4">
									<HStack className="min-w-0 flex-1 items-center gap-2">
										<Skeleton
											className="h-4 w-28"
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
										<Skeleton
											className="h-4 w-4 rounded-full"
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
									</HStack>
									<Skeleton
										className="h-7 w-12 rounded-full"
										baseColor={skeletonBaseColor}
										highlightColor={skeletonHighlightColor}
									/>
								</HStack>
							</Box>
						</VStack>
					</Box>

					<Box className={`${compactCardClassName} px-0 py-1`}>
						<VStack className="gap-3">
							{renderAccordionHeader('w-[48%]')}
							<Box className={`${notTintedCardClassName} px-4 py-4`}>
								<HStack className="items-center justify-between gap-4">
									<HStack className="min-w-0 flex-1 items-center gap-2">
										<Skeleton
											className="h-4 w-24"
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
										<Skeleton
											className="h-4 w-4 rounded-full"
											baseColor={skeletonBaseColor}
											highlightColor={skeletonHighlightColor}
										/>
									</HStack>
									<Skeleton
										className="h-7 w-12 rounded-full"
										baseColor={skeletonBaseColor}
										highlightColor={skeletonHighlightColor}
									/>
								</HStack>
							</Box>
						</VStack>
					</Box>
				</VStack>
			</VStack>
		</VStack>
	);
}

type ConfigurationActionButtonProps = {
	label?: string;
	icon: React.ElementType;
	iconClassName?: string;
	onPress: () => void;
	disabled?: boolean;
	variant?: 'solid' | 'outline' | 'link';
	action?: 'primary' | 'secondary' | 'positive' | 'negative' | 'default';
	size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
	className?: string;
	isLoading?: boolean;
	spinnerColor?: string;
	accessibilityLabel?: string;
	accessibilityHint?: string;
};

// Segue o padrão visual documentado em [[Configurações]] e [[Sistema de Temas]].
function ConfigurationActionButton({
	label,
	icon,
	iconClassName,
	onPress,
	disabled = false,
	variant = 'outline',
	action = 'primary',
	size = 'sm',
	className,
	isLoading = false,
	spinnerColor,
	accessibilityLabel,
	accessibilityHint,
}: ConfigurationActionButtonProps) {
	return (
		<Button
			size={size}
			variant={variant}
			action={action}
			onPress={onPress}
			isDisabled={disabled}
			className={className}
			accessibilityLabel={accessibilityLabel ?? label}
			accessibilityHint={accessibilityHint}
		>
			{isLoading ? (
				<ButtonSpinner color={spinnerColor} />
			) : (
				<>
					<ButtonIcon as={icon} size={size} className={iconClassName} />
					{label ? <ButtonText>{label}</ButtonText> : null}
				</>
			)}
		</Button>
	);
}

function ActionButtonsRow({
	children,
	align = 'flex-end',
}: {
	children: React.ReactNode;
	align?: 'flex-start' | 'center' | 'flex-end';
}) {
	const justifyClassName =
		align === 'flex-start' ? 'justify-start' : align === 'center' ? 'justify-center' : 'justify-end';

	return (
		<HStack className={`flex-wrap items-center gap-1 ${justifyClassName}`}>
			{children}
		</HStack>
	);
}

function TableActionsHeader({
	widthClassName,
	headerClassName,
	textClassName,
}: {
	widthClassName: string;
	headerClassName: string;
	textClassName: string;
}) {
	return (
		<TableHead className={`${widthClassName} ${headerClassName}`}>
			<Text className={textClassName}>Ações</Text>
		</TableHead>
	);
}

function TableActionsCell({
	widthClassName,
	cellClassName,
	children,
}: {
	widthClassName: string;
	cellClassName: string;
	children: React.ReactNode;
}) {
	return (
		<TableData className={`${widthClassName} ${cellClassName}`}>
			<ActionButtonsRow align="center">{children}</ActionButtonsRow>
		</TableData>
	);
}

function TablePaginationControls({
	pagination,
	onPageChange,
	containerClassName,
	listClassName,
	buttonClassName,
	activeButtonClassName,
	infoTextClassName,
}: {
	pagination: PaginatedTableResult<unknown>;
	onPageChange: (page: number) => void;
	containerClassName: string;
	listClassName: string;
	buttonClassName: string;
	activeButtonClassName: string;
	infoTextClassName: string;
}) {
	if (!pagination.hasPagination) {
		return null;
	}

	const pages = Array.from({ length: pagination.totalPages }, (_, index) => index + 1);

	return (
		<VStack className={containerClassName}>
			<HStack className={listClassName}>
				{pages.map(page => {
					const isActive = page === pagination.currentPage;

					return (
						<Button
							key={`table-pagination-page-${page}`}
							size="sm"
							variant={isActive ? 'solid' : 'outline'}
							action={isActive ? 'primary' : 'secondary'}
							className={isActive ? activeButtonClassName : buttonClassName}
							onPress={() => onPageChange(page)}
						>
							<ButtonText>{page}</ButtonText>
						</Button>
					);
				})}
			</HStack>
			<Text className={infoTextClassName}>
				Mostrando {pagination.startIndex + (pagination.totalItems ? 1 : 0)}-{pagination.endIndex}{pagination.hasMore ? '' : ` de ${pagination.totalItems}`}
			</Text>
		</VStack>
	);
}

// ================================== Relacionamento de Admin (Bancos) ============================================== //

export async function handleAddBank(bankName: string) { showFeatureUnavailable(); }

export async function handleDeleteBank(bankId: string) { showFeatureUnavailable(); }

export async function handleUpdateBankStatus(bankId: string, isActive: boolean) { showFeatureUnavailable(); }

export async function fetchAllBanks(personId: string) { showFeatureUnavailable(); }

// ================================== Relacionamento de Admin (Tags) =============================================== //

export async function handleDeleteTag(tagId: string) { showFeatureUnavailable(); }

export async function fetchAllTags(personId: string) { showFeatureUnavailable(); }

// ================================================================================================================= //

export default function ConfigurationsScreen() {
	const { isRouteVisible } = useRouteVisibility();
	const visibleAccordionItems = accordionItems.filter(item => {
		const key = item.action ? getRouteVisibilityKeyForPath(item.action.route) : null;
		return !key || isRouteVisible(key);
	});

	const {
		surfaceBackground,
		cardBackground,
		bodyText,
		helperText,
		fieldContainerClassName,
		fieldContainerCardClassName,
		addTagButtonClassName,
		compactCardClassName,
		tintedCardClassName,
		notTintedCardClassName,
		topSummaryCardClassName,
		submitButtonClassName,
		accordionSectionButtonClassName,
		submitButtonCancelClassName,
		modalContentClassName,
		tableBaseClassName,
		tableHeaderRowClassName,
		tableRowClassName,
		tableHeadTextClassName,
		tableActionsHeaderTextClassName,
		tableContentCellClassName,
		tableCaptionClassName,
		tableActionsHeaderClassName,
		tableActionsCellClassName,
		tableDoubleActionColumnClassName,
		tableIconButtonClassName,
		tablePrimaryIconClassName,
		tablePaginationContainerClassName,
		tablePaginationListClassName,
		tablePaginationButtonClassName,
		tablePaginationActiveButtonClassName,
		tablePaginationInfoTextClassName,
		heroHeight,
		insets,
		skeletonBaseColor,
		skeletonHighlightColor,
		skeletonMutedBaseColor,
		skeletonMutedHighlightColor,
		infoCardStyle,
		switchTrackColor,
		switchThumbColor,
		switchIosBackgroundColor,
		webExpenseClassNames,
		webDashboardClassNames,
	} = useScreenStyles();

	const configurationBanks = useConfigurationBanks();
	const bankData = configurationBanks.items;
	const [tagFilter, setTagFilter] = React.useState<CategoryFilterValue>('all');
	const tagFilterLabels: Record<CategoryFilterValue, string> = {
		all: 'Todas',
		expense: 'Despesas do dia a dia',
		'mandatory-expense': 'Despesas recorrentes',
		gain: 'Ganhos do dia a dia',
		'mandatory-gain': 'Ganhos recorrentes',
	};
	const tagFilterOptions = React.useMemo(
		(): TagActionsheetOption[] =>
			[
				{ id: 'all' satisfies CategoryFilterValue, name: 'Todas', description: 'Exibe todas as categorias cadastradas.' },
				{ id: 'expense' satisfies CategoryFilterValue, name: 'Despesas do dia a dia', description: 'Categorias disponíveis em despesas comuns.' },
				{
					id: 'mandatory-expense' satisfies CategoryFilterValue,
					name: 'Despesas recorrentes',
					description: 'Categorias disponíveis em despesas recorrentes.',
				},
				{ id: 'gain' satisfies CategoryFilterValue, name: 'Ganhos do dia a dia', description: 'Categorias disponíveis em ganhos comuns.' },
				{
					id: 'mandatory-gain' satisfies CategoryFilterValue,
					name: 'Ganhos recorrentes',
					description: 'Categorias disponíveis em ganhos recorrentes.',
				},
			],
		[],
	);
	const [pendingAction, setPendingAction] = React.useState<PendingAction | null>(null);
	const [isProcessingAction, setIsProcessingAction] = React.useState(false);
	const [isCheckingTagUsageId] = React.useState<string | null>(null);
	const [isCategoryPlacementSelectorOpen, setIsCategoryPlacementSelectorOpen] = React.useState(false);
	const [openConfigurationSection, setOpenConfigurationSection] = React.useState<string | null>(null);
	const [categoryName, setCategoryName] = React.useState('');
	const [categorySearch, setCategorySearch] = React.useState('');
	const [categoryStatus, setCategoryStatus] = React.useState<'active' | 'archived' | 'all'>('active');
	React.useEffect(() => {
		const timeoutId = setTimeout(() => setCategorySearch(categoryName.trim()), 300);
		return () => clearTimeout(timeoutId);
	}, [categoryName]);
	const categories = useCategories(openConfigurationSection === 'item-3', {
		destination: tagFilter, status: categoryStatus, name: categorySearch,
	});
	const tagData = categories.items;
	const [tablePages, setTablePages] = React.useState<Record<TablePaginationKey, number>>({
		banks: 1,
		tags: 1,
	});
	const { shouldHideValues, setShouldHideValues, isLoadingPreference } = useValueVisibility();
	const { isDarkMode, setThemeMode, isLoadingTheme } = useAppTheme();
	const categoryStatusTabsStyles = React.useMemo(
		() => ({
			...getMantineTabsStyles(isDarkMode),
			root: MANTINE_MOVEMENT_TABS_CSS_VARIABLES,
		}),
		[isDarkMode],
	);
	const trustedDeviceCache = { enabled: false };
 const isCacheHydrated = true;
 const setTrustedDeviceCache = (_value: boolean) => showFeatureUnavailable();

	const handleToggleValueVisibility = React.useCallback(
		(value: boolean) => {
			setShouldHideValues(value);
		},
		[setShouldHideValues],
	);

	const handleToggleDarkMode = React.useCallback(
		(value: boolean) => {
			if (isLoadingTheme || value === isDarkMode) {
				return;
			}
			setThemeMode(value ? 'dark' : 'light');
		},
		[isDarkMode, isLoadingTheme, setThemeMode],
	);

	const themePopoverText =
		'Aplica o modo claro ou escuro em toda a interface do app e mantém a preferência salva para as próximas sessões.';

	// O toggle segue a padronização visual descrita em [[Configurações]] e o fluxo de [[Privacidade de Valores]].
	const valueVisibilityPopoverText =
		'Oculta saldos, totais e outros valores monetários nas telas do app. A preferência fica salva para as próximas sessões, mas a ocultação é apenas visual.';
	const trustedCacheStatusText = !isCacheHydrated
		? 'Verificando a preferência deste dispositivo...'
		: trustedDeviceCache?.enabled
			? 'Dados financeiros poderão permanecer neste dispositivo por até 10 minutos.'
			: 'Dados financeiros não serão gravados neste dispositivo.';

	const filteredTags = tagData;

	const banksTable = React.useMemo(() => {
		const page = paginateTableItems(bankData, tablePages.banks);
		return configurationBanks.hasMore ? { ...page, totalPages: page.totalPages + 1, hasPagination: true, hasMore: true } : page;
	}, [bankData, tablePages.banks, configurationBanks.hasMore]);

	const tagsTable = React.useMemo(() => {
		const page = paginateTableItems(filteredTags, tablePages.tags);
		return categories.hasMore ? { ...page, totalPages: page.totalPages + 1, hasPagination: true, hasMore: true } : page;
	}, [filteredTags, tablePages.tags, categories.hasMore]);
	React.useEffect(() => {
		if (categories.error && categories.items.length) showNotifierAlert({ type: 'error', description: categories.error });
	}, [categories.error, categories.items.length]);

	// Esta tela usa notifier-alert para feedback in-app, conforme [[Notificações]].

	const handleTablePageChange = React.useCallback(async (tableKey: TablePaginationKey, page: number) => {
		if (tableKey === 'banks' && page > Math.ceil(bankData.length / CONFIGURATIONS_TABLE_PAGE_SIZE)) {
			if (!configurationBanks.hasMore) return;
			await configurationBanks.loadMore();
		}
		if (tableKey === 'tags' && page > Math.ceil(filteredTags.length / CONFIGURATIONS_TABLE_PAGE_SIZE)) {
			if (!await categories.loadMore()) return;
		}
		setTablePages(previousPages =>
			previousPages[tableKey] === page
				? previousPages
				: {
					...previousPages,
					[tableKey]: page,
				},
		);
	}, [categories.loadMore, filteredTags.length, bankData.length, configurationBanks.hasMore, configurationBanks.loadMore]);

	React.useEffect(() => {
		setTablePages(previousPages => {
			const normalizedPages = {
				banks: banksTable.currentPage,
				tags: tagsTable.currentPage,
			};

			if (
				previousPages.banks === normalizedPages.banks &&
				previousPages.banks === normalizedPages.banks &&
				previousPages.tags === normalizedPages.tags
			) {
				return previousPages;
			}

			return normalizedPages;
		});
	}, [
		banksTable.currentPage,
		tagsTable.currentPage,
	]);

	React.useEffect(() => {
		setTablePages(previousPages =>
			previousPages.tags === 1
				? previousPages
				: {
					...previousPages,
					tags: 1,
				},
		);
	}, [tagFilter, categorySearch, categoryStatus]);

	const handleBankRemoval = React.useCallback(
		async (bankId: string, _bankName: string, _archived = false, source?: string) => {
			try { await configurationBanks.archive(bankId, source); showNotifierAlert({ type: 'success', description: 'Banco arquivado.' }); }
			catch (error) { showNotifierAlert({ type: 'error', description: errorMessage(error) }); }
		}, [configurationBanks.archive],
	);

	const handleBankStatusChange = React.useCallback(
		async (bankId: string, bankName: string, isActive: boolean) => { showFeatureUnavailable(); },
		[],
	);

	const handleBankEdit = React.useCallback(
		(bank: { id: string; name: string; colorHex?: string | null; iconKey?: string | null; isActive: boolean; financialSource?: string }) => {
			if (!bank?.id) {
				return;
			}

			navigateToRoute(APP_ROUTE_PATHS.addRegisterBank, {
				bankId: bank.id,
				bankSource: bank.financialSource,
			});
		},
		[],
	);

	const handleTagRemoval = React.useCallback(async (tagId: string, tagName: string, source: CategorySource) => {
		const item = tagData.find(tag => tag.id === tagId && tag.source === source);
		if (!item) return;
		try {
			await categories.archive(item);
			showNotifierAlert({ type: 'success', description: 'Categoria arquivada.' });
		} catch (error) {
			showNotifierAlert({ type: 'error', description: errorMessage(error) });
		}
	}, [tagData, categories.archive]);

	const handleRequestTagRemoval = React.useCallback((tag: Category) => {
		setPendingAction({ type: 'delete-tag', payload: { tagId: tag.id, tagName: tag.name, source: tag.source } });
	}, []);

	const handleCloseActionModal = React.useCallback(() => {
		if (isProcessingAction) {
			return;
		}
		setPendingAction(null);
	}, [isProcessingAction]);

	const handleConfirmAction = React.useCallback(async () => {
		if (!pendingAction) {
			return;
		}

		if (pendingAction.type === 'edit-bank') {
			handleBankEdit(pendingAction.payload.bank);
			setPendingAction(null);
			return;
		}

		if (pendingAction.type === 'tag-in-use') {
			setPendingAction(null);
			return;
		}

		setIsProcessingAction(true);

		try {
			if (pendingAction.type === 'delete-bank') {
				await handleBankRemoval(pendingAction.payload.bankId, pendingAction.payload.bankName, pendingAction.payload.archived, pendingAction.payload.financialSource);
			} else if (pendingAction.type === 'toggle-bank-status') {
				await handleBankStatusChange(
					pendingAction.payload.bankId,
					pendingAction.payload.bankName,
					pendingAction.payload.isActive,
				);
			} else if (pendingAction.type === 'delete-tag') {
				await handleTagRemoval(pendingAction.payload.tagId, pendingAction.payload.tagName, pendingAction.payload.source);
			}
		} finally {
			setIsProcessingAction(false);
			setPendingAction(null);
		}
	}, [
		pendingAction,
		handleBankEdit,
		handleBankRemoval,
		handleBankStatusChange,
		handleTagRemoval,
	]);

	const actionModalCopy = React.useMemo(() => {
		if (!pendingAction) {
			return {
				title: '',
				message: '',
				confirmLabel: 'Confirmar',
				isDestructive: false,
			};
		}

		switch (pendingAction.type) {
			case 'delete-bank':
				return {
					title: 'Excluir banco',
					message: `Tem certeza de que deseja excluir o banco ${pendingAction.payload.bankName || 'selecionado'
						}? Esta ação removerá todas as referências a ele.`,
					confirmLabel: 'Excluir',
					isDestructive: true,
				};
			case 'toggle-bank-status':
				return {
					title: pendingAction.payload.isActive ? 'Reativar banco' : 'Desativar banco',
					message: pendingAction.payload.isActive
						? `Deseja reativar o banco ${pendingAction.payload.bankName || 'selecionado'}? Ele voltará a aparecer nos seletores de banco.`
						: `Deseja desativar o banco ${pendingAction.payload.bankName || 'selecionado'}? O cadastro e o histórico serão preservados, mas ele deixará de aparecer nos seletores de banco.`,
					confirmLabel: pendingAction.payload.isActive ? 'Reativar' : 'Desativar',
					isDestructive: !pendingAction.payload.isActive,
				};
			case 'edit-bank':
				return {
					title: 'Editar banco',
					message: `Deseja editar o banco ${pendingAction.payload.bank.name}? Você será redirecionado para a tela de edição.`,
					confirmLabel: 'Editar',
					isDestructive: false,
				};
			case 'delete-tag':
				return {
					title: 'Arquivar categoria',
					message: `Arquivar “${pendingAction.payload.tagName}”? A categoria continuará visível no histórico.`,
					confirmLabel: 'Arquivar',
					isDestructive: true,
				};
			case 'tag-in-use':
				return {
					title: 'Categoria em uso',
					message: pendingAction.payload.references.permanentHistory ? `“${pendingAction.payload.tagName}” pertence ao histórico financeiro e precisa ser preservada, inclusive após estornos.` : `“${pendingAction.payload.tagName}” está vinculada a ${getTagReferenceMessage(pendingAction.payload.references)}. Reclassifique esses registros antes de excluir a categoria.`,
					confirmLabel: 'Entendi',
					isDestructive: false,
				};
			default:
				return {
					title: '',
					message: '',
					confirmLabel: 'Confirmar',
					isDestructive: false,
				};
		}
	}, [pendingAction]);

	const isModalOpen = Boolean(pendingAction);
	const confirmButtonAction = actionModalCopy.isDestructive ? 'negative' : 'primary';

	const getTagBadgeLabels = React.useCallback(
		(tag: (typeof tagData)[number]) => {
			const fields: Partial<CategoryAvailabilityFields> = {
				usageType: tag.usageType ?? undefined,
				isMandatoryExpense: tag.isMandatoryExpense,
				isMandatoryGain: tag.isMandatoryGain,
				showInBothLists: tag.showInBothLists,
			};
			return [getCategoryAvailabilitySummary(fields)];
		},
		[],
	);

	const renderEmptyTableState = React.useCallback(
		(message: string) => (
			<Box className={`${tintedCardClassName} mt-4 px-4 py-5`}>
				<Text className={`${helperText} text-sm`}>{message}</Text>
			</Box>
		),
		[helperText, tintedCardClassName],
	);

	const handleCategoryPlacementSelection = React.useCallback(
		(value: CategoryAvailabilityPreset) => {
			if (!isCategoryAvailabilityPreset(value)) {
				return;
			}

			setIsCategoryPlacementSelectorOpen(false);
			navigateToRoute(APP_ROUTE_PATHS.addRegisterTag, { availabilityPreset: value });
		},
		[],
	);

	const renderSectionAction = React.useCallback(
		(action: AccordionItem['action'] | undefined, disabled = false) => {
			if (!action) {
				return null;
			}

			return (
				<Box className="w-full">
					<ConfigurationActionButton
						label={action.label}
						icon={AddIcon}
						onPress={() => {
							if (action.route === APP_ROUTE_PATHS.addRegisterTag) {
								setIsCategoryPlacementSelectorOpen(true);
								return;
							}

							navigateToRoute(action.route);
						}}
						disabled={disabled}
						size="md"
						variant="solid"
						className={accordionSectionButtonClassName}
					/>
				</Box>
			);
		},
		[accordionSectionButtonClassName],
	);

	const renderAccordionCard = React.useCallback(
		(
			item: AccordionItem,
			{
				children,
				action,
			}: {
				children?: React.ReactNode;
				action?: React.ReactNode;
			} = {},
		) => {
			const Illustration = item.Illustration;

			return (
				<Box className={`${notTintedCardClassName} px-4 py-4`}>
					<VStack className="gap-4">
						<HStack className="items-center gap-4">
							<Box
								className="shrink-0 items-center justify-center"
								style={{
									width: CONFIGURATION_ACCORDION_ILLUSTRATION_SIZE,
									height: CONFIGURATION_ACCORDION_ILLUSTRATION_SIZE,
								}}
							>
								<Illustration
									width={CONFIGURATION_ACCORDION_ILLUSTRATION_SIZE}
									height={CONFIGURATION_ACCORDION_ILLUSTRATION_SIZE}
									className="opacity-90"
								/>
							</Box>
							<VStack className="min-w-0 flex-1 gap-1">
								<Text className="text-base font-semibold">
									{item.cardTitle ?? item.title}
								</Text>
								<Text className={`${helperText} text-sm leading-5`}>
									{item.content}
								</Text>
							</VStack>
						</HStack>
						{children}
						{action}
					</VStack>
				</Box>
			);
		},
		[helperText, notTintedCardClassName],
	);

	const renderTablePagination = React.useCallback(
		(tableKey: TablePaginationKey, pagination: PaginatedTableResult<unknown>) => (
			<TablePaginationControls
				pagination={pagination}
				onPageChange={page => handleTablePageChange(tableKey, page)}
				containerClassName={tablePaginationContainerClassName}
				listClassName={tablePaginationListClassName}
				buttonClassName={tablePaginationButtonClassName}
				activeButtonClassName={tablePaginationActiveButtonClassName}
				infoTextClassName={tablePaginationInfoTextClassName}
			/>
		),
		[
			handleTablePageChange,
			tablePaginationActiveButtonClassName,
			tablePaginationButtonClassName,
			tablePaginationContainerClassName,
			tablePaginationInfoTextClassName,
			tablePaginationListClassName,
		],
	);

	// Busca bancos e categorias somente quando o accordion correspondente é aberto.

	// ================================================================================================================= //

	// Carrega bancos e categorias sob demanda, dentro dos accordions.
	const isInitialLoading = false;

	return (
		<Box className="flex-1 w-screen" style={{ backgroundColor: surfaceBackground }}>
			<Box className="flex-1 w-screen" style={{ backgroundColor: surfaceBackground }}>
				<Box className="flex-1 web:w-screen" style={{ backgroundColor: surfaceBackground }}>
					<Box className={`absolute top-0 left-0 right-0 web:w-screen ${cardBackground}`} style={{ height: heroHeight }}>
						<Image
							source={LoginWallpaper}
							alt="Background da tela de configurações"
							className="absolute h-full w-full rounded-b-3xl"
							resizeMode="cover"
						/>

						<WebScreenHero
					title="Menu de Configurações"
					Illustration={ConfigurationIllustration}
					isDarkMode={isDarkMode}
					topPadding={insets.top + 24}
					illustrationWidth="38%"
					illustrationHeight="38%"
				/>
					</Box>

					<ScrollView
						keyboardShouldPersistTaps="handled"
						keyboardDismissMode="on-drag"
						contentContainerStyle={{ paddingBottom: 48 }}
						nestedScrollEnabled
						showsVerticalScrollIndicator={false}
						className={`flex-1 rounded-t-3xl ${cardBackground} px-6 pb-1 ${webDashboardClassNames.webSheet}`}
						style={{ marginTop: heroHeight - 64 }}
					>
						{isInitialLoading ? (
							<ConfigurationsSkeleton
								topSummaryCardClassName={topSummaryCardClassName}
								compactCardClassName={compactCardClassName}
								notTintedCardClassName={notTintedCardClassName}
								fieldContainerClassName={fieldContainerClassName}
								addTagButtonClassName={addTagButtonClassName}
								skeletonBaseColor={skeletonBaseColor}
								skeletonHighlightColor={skeletonHighlightColor}
								skeletonMutedBaseColor={skeletonMutedBaseColor}
								skeletonMutedHighlightColor={skeletonMutedHighlightColor}
							/>
						) : (

							<VStack className={`mt-4 gap-4 ${webDashboardClassNames.webContentFrame} ${webDashboardClassNames.webContentPadding}`}>

								{visibleAccordionItems.some(item => item.group === 'relations') ? (
									<Heading className="text-lg uppercase tracking-widest" size="lg">
										Relações dentro do Aplicativo
									</Heading>
								) : null}

								<Accordion
									size="md"
									variant="unfilled"
									type="single"
									isCollapsible
									value={openConfigurationSection ? [openConfigurationSection] : []}
									onValueChange={value => setOpenConfigurationSection(value[0] ?? null)}
									className="w-full"
								>
									{visibleAccordionItems
										.map((item, index, visibleItems) => {
											const startsAdvancedGroup =
												item.group === 'advanced' &&
												(index === 0 || visibleItems[index - 1]?.group !== item.group);
											return (
												<React.Fragment key={item.id}>
													{startsAdvancedGroup ? (
														<Heading className="mt-6 text-lg uppercase tracking-widest" size="lg">
															Configurações avançadas
														</Heading>
													) : null}
													<AccordionItem value={item.id} className={``}>
												<AccordionHeader>
													<AccordionTrigger className="px-0">
														{({ isExpanded }: { isExpanded: boolean }) => (
															<Box className="flex-row items-center justify-between w-full">
																<AccordionTitleText className="font-semibold leading-5">
																	{item.title}
																</AccordionTitleText>
																<AccordionIcon
																	as={isExpanded ? ChevronUpIcon : ChevronDownIcon}
																	className={helperText}
																/>
															</Box>
														)}
													</AccordionTrigger>
												</AccordionHeader>

												<AccordionContent className="px-0">

													{item.showBanksTable ? (
														<VStack className="gap-3">
															{renderAccordionCard(item, {
																action: renderSectionAction(item.action),
															})}
															{banksTable.totalItems > 0 ? (
																<Box className={`${notTintedCardClassName} overflow-hidden`}>
																	<Table className={tableBaseClassName}>
																		<TableHeader>
															<TableRow className={tableHeaderRowClassName}>
																<TableHead className={`${tableHeadTextClassName} ${webExpenseClassNames.fieldInlineLabel}`}>Nome do banco</TableHead>
																<TableActionsHeader
																	widthClassName="w-40"
																	headerClassName={tableActionsHeaderClassName}
																	textClassName={`${tableActionsHeaderTextClassName} ${webExpenseClassNames.fieldInlineLabel}`}
																/>
															</TableRow>
																		</TableHeader>
																		<TableBody>
																			{banksTable.items.map(bank => (
																				<TableRow
																					key={`${bank.financialSource}:${bank.id}`}
																					className={tableRowClassName}
																				>
																					<TableData className={tableContentCellClassName}>
																						<HStack className="min-w-0 items-center gap-3">
																							<BankIcon
																								iconKey={bank.iconKey}
																								name={bank.name}
																								colorHex={bank.colorHex}
																								size={30}
																							/>
																					<VStack className="min-w-0 flex-1 gap-1">
																					<Text className="text-sm font-semibold" isTruncated>
																						{bank.name}
																					</Text>
																					<Text className={`${helperText} text-xs`}>
																						{bank.archived ? 'Arquivado' : bank.isActive ? 'Ativo' : 'Desativado'}
																					</Text>
																					<Text className={`${helperText} text-xs`} isTruncated>
																							ID: {bank.id}
																					</Text>
																				</VStack>
																						</HStack>
																					</TableData>
													<TableActionsCell
														widthClassName="w-40"
														cellClassName={tableActionsCellClassName}
													>
														<ConfigurationActionButton
															icon={bank.isActive ? PowerOff : Power}
															variant="link"
															action={bank.isActive ? 'negative' : 'positive'}
															className={tableIconButtonClassName}
															iconClassName={bank.isActive ? undefined : tablePrimaryIconClassName}
															accessibilityLabel={`${bank.isActive ? 'Desativar' : 'Reativar'} banco ${bank.name}`}
															onPress={() =>
																setPendingAction({
																	type: 'toggle-bank-status',
																	payload: {
																		bankId: bank.id,
																		bankName: bank.name,
																		isActive: !bank.isActive,
																	},
																	})
															}
															disabled={isProcessingAction || !configurationBanks.canWrite}
														/>
																<ConfigurationActionButton
																							icon={EditIcon}
																							variant="link"
																							action="default"
																							className={tableIconButtonClassName}
																							iconClassName={tablePrimaryIconClassName}
																							accessibilityLabel={`Editar banco ${bank.name}`}
																	disabled={!configurationBanks.canWrite || bank.blocked}
																							onPress={() =>
																								setPendingAction({
																									type: 'edit-bank',
																									payload: { bank },
																								})
																							}
																						/>
																						<ConfigurationActionButton
																							icon={TrashIcon}
																							variant="link"
																							className={tableIconButtonClassName}
																							action="negative"
																							accessibilityLabel={`${'Excluir'} banco ${bank.name}`}
																	disabled={!configurationBanks.canWrite || bank.blocked}
																							onPress={() =>
																								setPendingAction({
																									type: 'delete-bank',
																									payload: {
																										bankId: bank.id,
																										bankName: bank.name,
								archived: bank.archived, financialSource: bank.financialSource,
																									},
																								})
																							}
																						/>
																					</TableActionsCell>
																				</TableRow>
																			))}
																		</TableBody>
																		<TableCaption className={tableCaptionClassName}>
																			{banksTable.totalItems} banco(s) cadastrados.
																		</TableCaption>
																	</Table>
																	{renderTablePagination('banks', banksTable)}
																</Box>
															) : (
																		<>
																						{renderEmptyTableState(configurationBanks.error || (configurationBanks.loading ? 'Carregando bancos…' : configurationBanks.warning || (configurationBanks.hasMore ? 'Nenhum banco nesta parte da lista.' : 'Nenhum banco encontrado.')))}
																			{configurationBanks.hasMore && !configurationBanks.loading && !configurationBanks.error && renderTablePagination('banks', banksTable)}
																	</>
															)}
														{configurationBanks.warning && <LegacyRecordLookup kind="bank" />}
												</VStack>
													) : null}

													{item.showTagsTable ? (
														<VStack className="gap-3">
															{renderAccordionCard(item, {
																action: renderSectionAction(item.action),
															})}
															<Box className={`${notTintedCardClassName} px-4 py-4`}>
																<VStack className="gap-3">
																	<MantineProvider forceColorScheme={isDarkMode ? 'dark' : 'light'}>
																		<MantineTabs
																			value={categoryStatus}
																			onChange={value => {
																				if (value === 'active' || value === 'archived' || value === 'all') {
																					setCategoryStatus(value);
																				}
																			}}
																			variant="pills"
																			radius="md"
																			color="yellow"
										classNames={MANTINE_MOVEMENT_TABS_CLASS_NAMES}
																			styles={categoryStatusTabsStyles}
																		>
																			<MantineTabs.List grow aria-label="Situação das categorias">
																				{(['active', 'archived', 'all'] as const).map(status => (
																					<MantineTabs.Tab
																						key={status}
																						value={status}
																						aria-label={status === 'all' ? 'Todas as situações' : undefined}
																					>
																						{status === 'active' ? 'Ativas' : status === 'archived' ? 'Arquivadas' : 'Todas'}
																					</MantineTabs.Tab>
																				))}
																			</MantineTabs.List>
																		</MantineTabs>
																	</MantineProvider>
																	<VStack>
																		<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Buscar categoria por nome</Text>
																		<Input className="w-full">
																			<InputField accessibilityLabel="Buscar categoria por nome" placeholder="Buscar por nome"
																				value={categoryName} onChangeText={setCategoryName} />
																		</Input>
																	</VStack>
																	<VStack>
																		<Text className={`${webExpenseClassNames.fieldLabel} ${bodyText}`}>Filtrar categorias por tipo</Text>
																		<TagActionsheetSelector
																			options={tagFilterOptions}
																			selectedId={tagFilter}
																			selectedLabel={tagFilterLabels[tagFilter]}
																			onSelect={option => setTagFilter(option.id as CategoryFilterValue)}
																			isDarkMode={isDarkMode}
																			bodyTextClassName={bodyText}
																			helperTextClassName={helperText}
																			triggerClassName={fieldContainerCardClassName}
																			placeholder="Selecione um filtro"
																			sheetTitle="Filtrar categorias"
																			emptyMessage="Nenhum filtro disponível."
																			triggerHint="Toque para escolher um tipo de categoria."
																			accessibilityLabel="Filtrar categorias por tipo"
																		/>
																	</VStack>
																</VStack>
															</Box>
															{tagsTable.totalItems > 0 ? (
																<Box className={`${notTintedCardClassName} overflow-hidden`}>
																	<Table className={tableBaseClassName}>
																		<TableHeader>
																			<TableRow className={tableHeaderRowClassName}>
																				<TableHead className={`${tableHeadTextClassName} ${webExpenseClassNames.fieldInlineLabel}`}>Nome da categoria</TableHead>
																				<TableActionsHeader
																					widthClassName={tableDoubleActionColumnClassName}
																					headerClassName={tableActionsHeaderClassName}
																					textClassName={`${tableActionsHeaderTextClassName} ${webExpenseClassNames.fieldInlineLabel}`}
																				/>
																			</TableRow>
																		</TableHeader>
																		<TableBody>
																			{tagsTable.items.map(tag => (
																				<TableRow
																					key={`${tag.source}:${tag.id}`}
																					className={tableRowClassName}
																				>
																					<TableData className={tableContentCellClassName}>
																						<HStack className="min-w-0 items-start gap-3">
																							<Box className={`${notTintedCardClassName} h-11 w-11 items-center justify-center`}>
																								<TagIcon
																									iconFamily={tag.iconFamily}
																									iconName={tag.iconName}
																									iconStyle={tag.iconStyle}
																									size={20}
																									color={isDarkMode ? '#FCD34D' : '#D97706'}
																								/>
																							</Box>
																							<VStack className="min-w-0 flex-1 gap-1">
																								<Text className="text-sm font-semibold" isTruncated>
																									{tag.name}{tag.status === 'archived' ? ' (arquivada)' : ''}
																								</Text>
																								<RNText className={`${helperText} text-xs`} numberOfLines={2}>
																									{getTagBadgeLabels(tag).join(' • ')}
																								</RNText>
																								<Text className={`${helperText} text-xs`} isTruncated>
																									ID: {tag.id}
																								</Text>
																							</VStack>
																						</HStack>
																					</TableData>
																					<TableActionsCell
																						widthClassName={tableDoubleActionColumnClassName}
																						cellClassName={tableActionsCellClassName}
																					>
																						<ConfigurationActionButton
																							icon={EditIcon}
																							variant="link"
																							action="default"
													className={tableIconButtonClassName}
													iconClassName={tablePrimaryIconClassName}
													accessibilityLabel={`Editar categoria ${tag.name}`}
							disabled={!configurationBanks.canWrite || tag.status === 'archived' || tag.blocked}
													onPress={() => navigateToRoute(APP_ROUTE_PATHS.addRegisterTag, { tagId: tag.id, tagSource: tag.source })}
												/>
																						<ConfigurationActionButton
																							icon={TrashIcon}
																							variant="link"
													className={tableIconButtonClassName}
													action="negative"
													accessibilityLabel={`Arquivar categoria ${tag.name}`}
													disabled={!configurationBanks.canWrite || tag.status === 'archived' || tag.blocked || isCheckingTagUsageId === tag.id}
													onPress={() => {
														handleRequestTagRemoval(tag);
													}}
																						/>
																					</TableActionsCell>
																				</TableRow>
																			))}
																		</TableBody>
																		<TableCaption className={tableCaptionClassName}>
																			{categories.hasMore ? '' : `${tagsTable.totalItems} categoria(s) encontradas para o filtro atual.`}
																		</TableCaption>
																	</Table>
																	{renderTablePagination('tags', tagsTable)}
																</Box>
															) : (
														<Box>
															{renderEmptyTableState(categories.loading ? 'Carregando categorias...' : categories.error ?? (categories.hasMore ? 'Nenhuma categoria nesta parte da lista.' : 'Nenhuma categoria encontrada.'))}
															{categories.hasMore && renderTablePagination('tags', tagsTable)}
														</Box>
															)}
														{categories.error && <LegacyRecordLookup kind="category" />}
												</VStack>
													) : null}

													{item.showActionShortcut ? (
														renderAccordionCard(item, {
															action: renderSectionAction(item.action),
														})
													) : null}

											{item.showValueVisibilitySwitch ? (
												renderAccordionCard(item, {
													children: (
														<VStack className="gap-4">
															<HStack className="items-center justify-between gap-4">
																<VStack className="min-w-0 flex-1 gap-1">
																	<HStack className="min-w-0 items-center gap-1">
																		<Text className="text-base font-semibold">Ocultar valores</Text>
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
																				accessibilityLabel="Informações sobre a ocultação de valores"
																			>
																				<Info
																					size={14}
																				color={isDarkMode ? '#94A3B8' : '#64748B'}
																				style={{ marginLeft: 4 }}
																				/>
																			</Pressable>
																	)}
																	>
																	<PopoverBackdrop className="bg-transparent" />
																	<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
																		<PopoverBody className="px-3 py-3">
																			<Text className={`${bodyText} text-xs leading-5`}>
																				{valueVisibilityPopoverText}
																			</Text>
																		</PopoverBody>
																	</PopoverContent>
																</Popover>
																	</HStack>
																</VStack>
																<Switch
																	value={shouldHideValues}
																	onValueChange={handleToggleValueVisibility}
																	isDisabled={isLoadingPreference}
																	trackColor={switchTrackColor}
																	thumbColor={switchThumbColor}
																	ios_backgroundColor={switchIosBackgroundColor}
																/>
															</HStack>
															<HStack className="items-center justify-between gap-4">
																<VStack className="min-w-0 flex-1 gap-1">
																	<Text className="text-base font-semibold">Confiar neste dispositivo</Text>
																	<Text className={`${bodyText} text-xs leading-5`}>{trustedCacheStatusText}</Text>
																</VStack>
																<Switch
																	value={trustedDeviceCache?.enabled === true}
																	onValueChange={value => void setTrustedDeviceCache(value)}
																	isDisabled={!isCacheHydrated}
																	accessibilityLabel="Confiar neste dispositivo para manter dados financeiros em cache"
																	trackColor={switchTrackColor}
																	thumbColor={switchThumbColor}
																	ios_backgroundColor={switchIosBackgroundColor}
																/>
															</HStack>
														</VStack>
													),
												})
											) : null}

													{item.showThemeSwitch ? (
														renderAccordionCard(item, {
															children: (
																<HStack className="items-center justify-between gap-4">
																	<VStack className="min-w-0 flex-1 gap-1">
																		<HStack className="min-w-0 items-center gap-1">
																			<Text className="text-base font-semibold">Modo escuro</Text>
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
																						accessibilityLabel="Informações sobre o tema do aplicativo"
																					>
																						<Info
																							size={14}
																							color={isDarkMode ? '#94A3B8' : '#64748B'}
																							style={{ marginLeft: 4 }}
																						/>
																					</Pressable>
																				)}
																			>
																				<PopoverBackdrop className="bg-transparent" />
																				<PopoverContent className="max-w-[260px]" style={infoCardStyle}>
																					<PopoverBody className="px-3 py-3">
																						<Text className={`${bodyText} text-xs leading-5`}>
																							{themePopoverText}
																						</Text>
																					</PopoverBody>
																				</PopoverContent>
																			</Popover>
																		</HStack>
																	</VStack>
																	<Switch
																		value={isDarkMode}
																		onValueChange={handleToggleDarkMode}
																		isDisabled={isLoadingTheme}
																		trackColor={switchTrackColor}
																		thumbColor={switchThumbColor}
																		ios_backgroundColor={switchIosBackgroundColor}
																	/>
																</HStack>
															),
														})
													) : null}

												</AccordionContent>
													</AccordionItem>
												</React.Fragment>
											);
									})}
								</Accordion>
							</VStack>
						)}
					</ScrollView>
					<Navigator defaultValue={2} />
				</Box>

				<CategoryAvailabilitySelector
					mode="preset"
					isOpen={isCategoryPlacementSelectorOpen}
					onClose={() => setIsCategoryPlacementSelectorOpen(false)}
					onSelect={handleCategoryPlacementSelection}
					isDarkMode={isDarkMode}
				/>

				<Modal isOpen={isModalOpen} onClose={handleCloseActionModal}>
					<ModalBackdrop />
					<ModalContent className={`max-w-[360px] ${modalContentClassName}`}>
						<ModalHeader>
							<ModalTitle>{actionModalCopy.title}</ModalTitle>
							<ModalCloseButton onPress={handleCloseActionModal} />
						</ModalHeader>
						<ModalBody>
							<Text className={`${bodyText} text-sm`}>{actionModalCopy.message}</Text>
						</ModalBody>
						<ModalFooter className="gap-3">
							<Button
								variant="outline"
								onPress={handleCloseActionModal}
								isDisabled={isProcessingAction}
								className={submitButtonCancelClassName}>
								<ButtonText>{pendingAction?.type === 'tag-in-use' ? 'Fechar' : 'Cancelar'}</ButtonText>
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
										<ButtonSpinner color="white" />
										<ButtonText>Processando</ButtonText>
									</>
								) : (
									<ButtonText>{actionModalCopy.confirmLabel}</ButtonText>
								)}
							</Button>
						</ModalFooter>
					</ModalContent>
				</Modal>
			</Box>
		</Box>
	);
}
