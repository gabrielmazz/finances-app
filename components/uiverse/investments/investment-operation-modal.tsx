import React from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, ButtonSpinner, ButtonText } from '@/components/ui/button';
import { Input, InputField } from '@/components/ui/input';
import { Modal, ModalBackdrop, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import DatePickerField from '@/components/uiverse/shared/date-picker';
import { LUMUS_FORM_CLASS_NAMES, LUMUS_CLASS_NAMES } from '@/design-system/tokens';
import type { useInvestmentActions } from '@/hooks/useInvestmentActions';
import { reaisToCents, formatCents } from '@/domain/money';
import { investmentMoneyInput } from '@/utils/investmentPortfolio';

const labels = {
  deposit: { title: 'Adicionar ao investimento', amount: 'Valor do aporte', date: 'Data do aporte' },
  redemption: { title: 'Resgatar investimento', amount: 'Valor líquido recebido', date: 'Data do resgate' },
  distribution: { title: 'Registrar proventos', amount: 'Valor líquido recebido', date: 'Data do recebimento' },
  valuation: { title: 'Atualizar saldo do investimento', amount: 'Saldo bruto informado no extrato', date: 'Data da avaliação' },
};

export function InvestmentOperationModal({ model, classes, formatMoney }: {
  model: ReturnType<typeof useInvestmentActions>;
  classes: { modal: string; input: string; inputText: string; submit: string; cancel: string };
  formatMoney: (cents: number) => string;
}) {
  const { action, amount, fees, setAmount, setFees, date, setDate, submission, target, reverseEvent, confirm, close } = model;
  if (!action || !target || action === 'edit') return null;
  const archive = action === 'archive', restore = action === 'restore';
  const fields = action in labels ? labels[action as keyof typeof labels] : null;
  const reverse = action === 'reverse';
  const title = reverse ? 'Estornar operação' : fields?.title ?? (archive ? 'Arquivar investimento' : 'Restaurar investimento');
  let redeemAll = 0;
  try { redeemAll = target.position.currentValueInCents - (fees ? reaisToCents(fees) : 0); } catch { /* invalid value */ }
  const moneyField = (label: string, value: string, setValue: (value: string) => void) => (
    <VStack space="xs">
      <Text className={LUMUS_FORM_CLASS_NAMES.label}>{label}</Text>
      <Input className={classes.input} isDisabled={submission.pending}>
        <InputField accessibilityLabel={label} className={classes.inputText} keyboardType={Platform.OS === 'web' ? 'decimal-pad' : 'numeric'}
          value={value} onChangeText={text => setValue(investmentMoneyInput(text))} placeholder="R$ 0,00" />
      </Input>
    </VStack>
  );

  return (
    <Modal size="md" isOpen onClose={close}>
      <ModalBackdrop />
      <KeyboardAvoidingView className="min-h-0 max-h-full w-full shrink items-center"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ModalContent className={classes.modal}>
        <ModalHeader><ModalTitle>{title}</ModalTitle><ModalCloseButton onPress={close} /></ModalHeader>
        <ModalBody>
          <VStack space="md">
            {submission.error && <Text className={LUMUS_CLASS_NAMES.errorText} accessibilityRole="alert">{submission.error}</Text>}
            <Text className={LUMUS_CLASS_NAMES.body}>{target.name}</Text>
            {fields && <>
              <Text className={LUMUS_CLASS_NAMES.helper}>Saldo registrado {formatMoney(target.position.currentValueInCents)} em {target.position.date.split('-').reverse().join('/')}</Text>
              {moneyField(fields.amount, amount, setAmount)}
              {action === 'redemption' && <>
                {moneyField('Impostos e taxas descontados · opcional', fees, setFees)}
                <Button variant="outline" size="sm" isDisabled={submission.pending || redeemAll <= 0} onPress={() => setAmount(formatCents(redeemAll))}>
                  <ButtonText>Preencher resgate integral</ButtonText>
                </Button>
                <Text className={LUMUS_CLASS_NAMES.helper}>A conta recebe o valor líquido. O saldo investido diminui pelo valor líquido somado aos descontos.</Text>
              </>}
              {action === 'distribution' && <Text className={LUMUS_CLASS_NAMES.helper}>O valor recebido entra na conta e no resultado acumulado da posição.</Text>}
              <VStack space="xs">
                <Text className={LUMUS_FORM_CLASS_NAMES.label}>{fields.date}</Text>
                <DatePickerField accessibilityLabel={fields.date} value={date} onChange={setDate}
                  triggerClassName={classes.input} inputClassName={classes.inputText} isDisabled={submission.pending} />
              </VStack>
            </>}
            {reverse && reverseEvent && <>
              <Text className={LUMUS_CLASS_NAMES.body}>Saldo após estorno: {formatMoney(reverseEvent.previousValue)}</Text>
              <Text className={LUMUS_CLASS_NAMES.helper}>O Lumus restaurará os valores anteriores e cancelará o lançamento bancário relacionado, se houver. O histórico será preservado. Isso não executa nenhuma operação no banco real.</Text>
              {['deposit','initial-deposit','redemption','distribution'].includes(reverseEvent.kind) && <Text className={LUMUS_CLASS_NAMES.helper}>Valor original: {formatMoney(reverseEvent.amount)}. O efeito no saldo depende do lançamento original.</Text>}
            </>}
            {archive && <Text className={LUMUS_CLASS_NAMES.helper}>Posições com saldo zero podem ser arquivadas. O histórico continua disponível na carteira.</Text>}
            {restore && <Text className={LUMUS_CLASS_NAMES.helper}>A posição volta para a carteira ativa com todo o histórico.</Text>}
          </VStack>
        </ModalBody>
        <ModalFooter className="gap-3">
          <Button variant="outline" onPress={close} className={classes.cancel} isDisabled={submission.pending}><ButtonText>Cancelar</ButtonText></Button>
          <Button onPress={() => void confirm()} className={classes.submit}
            isDisabled={submission.pending || (fields !== null && !amount) || (archive && target.position.currentValueInCents !== 0)}>
            {submission.pending && <ButtonSpinner />}
            <ButtonText>{submission.pending ? 'Salvando…' : reverse ? 'Confirmar estorno' : archive ? 'Arquivar' : restore ? 'Restaurar' : 'Salvar'}</ButtonText>
          </Button>
        </ModalFooter>
      </ModalContent>
      </KeyboardAvoidingView>
    </Modal>
  );
}
