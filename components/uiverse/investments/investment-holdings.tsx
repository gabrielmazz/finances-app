import { View } from 'react-native';
import { Button, ButtonText } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { formatCents } from '@/domain/money';
import { useValueVisibility } from '@/contexts/ValueVisibilityContext';
import { cn } from '@/lib/utils';
import type { useInvestmentHoldings } from '@/hooks/useInvestmentHoldings';

const valuationDate = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' });

export function InvestmentHoldings({ items, portfolio, loading, reload, error }: ReturnType<typeof useInvestmentHoldings>) {
  const { shouldHideValues } = useValueVisibility();
  const money = (cents: number) => shouldHideValues ? '••••' : formatCents(cents);
  return <View className="gap-3">
    {loading && <Text accessibilityLiveRegion="polite" className={ui.helper}>Carregando carteira…</Text>}
    {error && <Text accessibilityRole="alert" className={ui.errorText}>{error}</Text>}
    {!loading && !error && (items.length && portfolio ? <>
      <View className={cn(ui.card, 'gap-1 p-4')}>
        <Text className={ui.helper}>Saldo confirmado da carteira ativa</Text>
        <Text className={ui.heading}>{money(portfolio.totalCurrentBaseInCents)}</Text>
      </View>
      {items.map(item => <View key={item.id} className={cn(ui.card, 'gap-1 p-4')}>
        <Text className={ui.heading}>{item.name}</Text>
        <Text className={ui.body}>{money(item.currentBaseValueInCents)}</Text>
        <Text className={ui.helper}>Valor inicial {money(item.initialValueInCents)}</Text>
        {item.lastManualSyncAt && <Text className={ui.helper}>Valor confirmado em {valuationDate.format(item.lastManualSyncAt)}</Text>}
        {item.archived && <Text className={ui.helper}>Fora da carteira ativa</Text>}
      </View>)}
    </> : <Text className={ui.helper}>Nenhum investimento disponível para consulta neste contexto.</Text>)}
    <Button variant="outline" onPress={reload} isDisabled={loading} className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12')}>
      <ButtonText className={ui.body}>Atualizar carteira</ButtonText>
    </Button>
  </View>;
}
