import React from 'react';
import { Pressable, View } from 'react-native';

import { Button, ButtonText } from '@/components/ui/button';
import {
	ChevronDownIcon,
	ChevronUpIcon,
	Icon,
} from '@/components/ui/icon';
import { HStack } from '@/components/ui/hstack';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import { WEB_DASHBOARD_CLASS_NAMES } from '@/design-system/web-dashboard';
import { cn } from '@/lib/utils';
import { reversibleInvestmentKinds } from '@/domain/investments';
import type { InvestmentEvent } from '@/firebase/investments';

const eventLabels: Record<string, string> = {
	'initial-deposit': 'Aporte inicial',
	opening: 'Posição inicial',
	deposit: 'Aporte',
	redemption: 'Resgate líquido',
	distribution: 'Proventos',
	valuation: 'Avaliação',
	archive: 'Arquivamento',
	restore: 'Restauração',
	edit: 'Edição',
};

const eventAmountLabels: Record<string, string> = {
	'initial-deposit': 'Capital inicial',
	opening: 'Capital inicial',
	deposit: 'Aporte',
	redemption: 'Resgate líquido',
	distribution: 'Proventos',
	valuation: 'Saldo informado',
};

const formatEventDate = (date: string) => {
	const [year, month, day] = date.split('-');
	return {
		short: `${day}/${month}`,
		full: `${day}/${month}/${year}`,
	};
};

export function InvestmentActivity({
	events,
	formatMoney,
	labelClassName,
	detailClassName,
	latestSequence,
	onReverse,
}: {
	events: InvestmentEvent[];
	formatMoney: (cents: number) => string;
	labelClassName: string;
	detailClassName: string;
	latestSequence?: number;
	onReverse?: (event: InvestmentEvent) => void;
}) {
	const [visibleEventCount, setVisibleEventCount] = React.useState(5);
	const [expandedSequence, setExpandedSequence] = React.useState<number | null>(null);

	if (!events.length) return null;

	const visibleEvents = events.slice(-visibleEventCount).reverse();
	const latest = events.find(event => event.sequence === latestSequence && event.id && !event.reversalOf && reversibleInvestmentKinds.some(kind => kind === event.kind));

	return (
		<VStack className="gap-2">
			<HStack className="items-center justify-between">
				<Text className={labelClassName}>Histórico do período</Text>
				<Text className={labelClassName}>
					{events.length} {events.length === 1 ? 'registro' : 'registros'}
				</Text>
			</HStack>

            {onReverse && latest && <Button size="sm" variant="outline" className="self-start border-white/40" onPress={() => onReverse(latest)}>
              <ButtonText className={detailClassName}>Estornar última operação</ButtonText>
            </Button>}
			<VStack className="gap-0">
				{visibleEvents.map((event, index) => {
					const isExpanded = expandedSequence === event.sequence;
					const eventDate = formatEventDate(event.date);
					const reversed = events.some(item => item.reversalOf === event.id && !!event.id);
					const canReverse = !!onReverse && !!event.id && !event.reversalOf && !reversed && event.sequence === latestSequence && reversibleInvestmentKinds.some(kind => kind === event.kind);
					const eventLabel = event.reversalOf ? 'Estorno' : (eventLabels[event.kind] ?? 'Atualização da posição') + (reversed ? ' · Estornado' : '');
					const amountLabel = event.reversalOf ? undefined : eventAmountLabels[event.kind];
					const details = [
						{ label: 'Data', value: eventDate.full },
						...(amountLabel
							? [{ label: amountLabel, value: formatMoney(event.amount) }]
							: []),
						{
							label: 'Saldo anterior',
							value: event.previousDate ? formatMoney(event.previousValue) : '—',
						},
						{ label: 'Saldo após', value: formatMoney(event.value) },
						...(event.fees > 0
							? [{ label: 'Descontos', value: formatMoney(event.fees) }]
							: []),
					];

					return (
						<HStack key={`${event.investmentId}:${event.sequence}`} className="items-stretch gap-2.5">
							<View className={WEB_DASHBOARD_CLASS_NAMES.timelineRail}>
								<View className={cn(WEB_DASHBOARD_CLASS_NAMES.timelineDot, 'bg-white')} />
								{index < visibleEvents.length - 1 ? (
									<View className={cn(WEB_DASHBOARD_CLASS_NAMES.timelineLine, 'bg-white/30')} />
								) : null}
							</View>

							<VStack className={WEB_DASHBOARD_CLASS_NAMES.timelineBody}>
								<Pressable
									accessibilityRole="button"
									accessibilityLabel={`${isExpanded ? 'Recolher' : 'Expandir'} ${eventLabel} de ${eventDate.full}`}
									accessibilityState={{ expanded: isExpanded }}
									accessibilityHint="Mostra o valor da operação, o saldo anterior, o saldo após e descontos, quando houver."
									onPress={() => setExpandedSequence(isExpanded ? null : event.sequence)}
									className={cn(WEB_DASHBOARD_CLASS_NAMES.mandatoryItemToggle, 'web:cursor-pointer')}
								>
									<View className={cn(WEB_DASHBOARD_CLASS_NAMES.mandatoryDateChip, 'border-white/40')}>
										<Text className={cn(WEB_DASHBOARD_CLASS_NAMES.mandatoryDateText, 'text-white')}>
											{eventDate.short}
										</Text>
									</View>

									<VStack className={WEB_DASHBOARD_CLASS_NAMES.mandatoryItemCopy}>
										<Text numberOfLines={1} className={cn(WEB_DASHBOARD_CLASS_NAMES.mandatoryItemName, detailClassName, 'mt-0')}>
											{eventLabel}
										</Text>
										<Text numberOfLines={1} className={detailClassName}>
											Saldo após · {formatMoney(event.value)}
										</Text>
									</VStack>

									<VStack className="shrink-0 items-end">
										<HStack className="items-center gap-1">
											{amountLabel ? (
												<Text className={cn(WEB_DASHBOARD_CLASS_NAMES.mandatoryItemAmount, detailClassName)}>
													{formatMoney(event.amount)}
												</Text>
											) : null}
											<Icon
												as={isExpanded ? ChevronUpIcon : ChevronDownIcon}
												size="sm"
												className="text-white"
											/>
										</HStack>
									</VStack>
								</Pressable>

								{isExpanded ? (
									<View className="mt-2 flex-row flex-wrap gap-x-4 gap-y-3 rounded-xl border border-white/25 px-3 py-3">
										{details.map(detail => (
											<View key={detail.label} className="min-w-0 flex-1 basis-2/5">
												<Text className={labelClassName}>{detail.label}</Text>
												<Text className={detailClassName}>{detail.value}</Text>
											</View>
										))}
                                          {canReverse && <Button size="sm" variant="outline" className="w-full border-white/40" onPress={() => onReverse?.(event)}>
                                            <ButtonText className={detailClassName}>Estornar operação</ButtonText>
                                          </Button>}
                                          {!canReverse && onReverse && !event.reversalOf && !reversed && reversibleInvestmentKinds.some(kind => kind === event.kind) &&
                                            <Text className={labelClassName}>Somente a última operação pode ser estornada.</Text>}
									</View>
								) : null}
							</VStack>
						</HStack>
					);
				})}
			</VStack>

			{visibleEventCount < events.length ? (
				<HStack className="justify-center">
					<Button variant="link" size="sm" onPress={() => setVisibleEventCount(value => value + 10)}>
						<ButtonText className={detailClassName}>Ver mais registros</ButtonText>
					</Button>
				</HStack>
			) : null}
		</VStack>
	);
}
