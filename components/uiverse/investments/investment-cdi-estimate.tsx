import React from 'react';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import type { InvestmentPosition } from '@/domain/investments';
import type { InvestmentEvent } from '@/firebase/investments';
import { investmentCdiBasis, projectInvestmentCdi, readDailyCdi } from '@/utils/investmentCdi';

export function InvestmentCdiEstimate({ position, loadHistory, formatMoney, detailClassName }: {
  position: InvestmentPosition;
  loadHistory: (signal: AbortSignal) => Promise<InvestmentEvent[]>;
  formatMoney: (cents: number) => string;
  detailClassName: string;
}) {
  const [quote, setQuote] = React.useState<{ cents: number; asOf: string } | null>(null);
  const [status, setStatus] = React.useState<'idle' | 'loading' | 'empty' | 'error'>('idle');
  const request = React.useRef<AbortController | null>(null);
  React.useEffect(() => () => request.current?.abort(), []);
  async function calculate() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus('loading');
    setQuote(null);
    try {
      const events = await loadHistory(controller.signal);
      const basis = investmentCdiBasis(position, events);
      const rates = await readDailyCdi(basis.date, controller.signal);
      const asOf = rates.at(-1)?.date;
      if (controller.signal.aborted) return;
      if (asOf) {
        setQuote({ cents: projectInvestmentCdi(basis, rates, position.cdiPercentageInBasisPoints), asOf });
        setStatus('idle');
      } else setStatus('empty');
    } catch {
      if (!controller.signal.aborted) setStatus('error');
    } finally {
      request.current = null;
    }
  }

  return <VStack space="xs">
    <Button variant="link" onPress={() => void calculate()} isDisabled={status === 'loading'} className="self-start">
      {status === 'loading' && <ButtonSpinner />}
      <ButtonText className={detailClassName}>{status === 'loading' ? 'Consultando CDI…' : 'Estimar pelo CDI'}</ButtonText>
    </Button>
    {quote && <Text className={detailClassName} accessibilityLiveRegion="polite">
      Estimativa bruta {formatMoney(quote.cents)} com taxas publicadas até {quote.asOf.split('-').reverse().join('/')}.
    </Text>}
    {status === 'empty' && <Text className={detailClassName}>Ainda não há taxa diária publicada para esta avaliação.</Text>}
    {status === 'error' && <Text className={detailClassName} accessibilityRole="alert">Não foi possível calcular com as taxas do Banco Central. Tente novamente.</Text>}
  </VStack>;
}
