import React from 'react';
import { AppState, Linking } from 'react-native';
import { Box } from '@/components/ui/box';
import { Button, ButtonText } from '@/components/ui/button';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { Text } from '@/components/ui/text';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { useSession } from '@/hooks/useSession';
import { androidFinancialRemindersSupported, financialReminderStatus, refreshFinancialReminders, setFinancialRemindersEnabled } from '@/application/notifications/financialReminders';

export default function FinancialReminderSettings() {
  const uid = useSession().user?.uid;
  const [status, setStatus] = React.useState<Awaited<ReturnType<typeof financialReminderStatus>>>();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const check = React.useCallback(async () => {
    if (uid) setStatus(await financialReminderStatus(uid));
    else setStatus(undefined);
  }, [uid]);
  React.useEffect(() => {
    void check().catch(() => setError('Não foi possível verificar as notificações.'));
    const subscription = AppState.addEventListener('change', value => { if (value === 'active') void check().catch(() => {}); });
    return () => subscription.remove();
  }, [check]);
  async function act(enabled?: boolean) {
    if (!uid || busy) return;
    setBusy(true); setError('');
    try {
      if (enabled === undefined) await refreshFinancialReminders(uid);
      else await setFinancialRemindersEnabled(uid, enabled);
    } catch { setError('Não foi possível sincronizar. Confira a internet e as permissões de notificação do Android.'); }
    finally { await check().catch(() => {}); setBusy(false); }
  }
  return <Box className={`${ui.cardBordered} px-4 py-4`} testID="financial-reminder-settings">
    <VStack className="gap-3">
      <Text className={`text-base font-semibold ${ui.heading}`}>Lembretes de gastos e ganhos</Text>
      <Text className={`text-sm leading-5 ${ui.body}`}>
        {androidFinancialRemindersSupported ? 'Receba avisos neste Android para compromissos com lembrete ativado. Contas vinculadas exigem autorização do titular e conexão para conferir a permissão; o horário pode variar.' : 'Configure o lembrete no cadastro de gastos e ganhos obrigatórios. Os avisos são ativados no Android, em Configurações → Notificações financeiras.'}
      </Text>
      {androidFinancialRemindersSupported && status ? <>
        <Text className={`text-sm ${ui.body}`} accessibilityLiveRegion="polite">{status.enabled && status.authorized && status.background ? 'Notificações ativadas neste dispositivo.' : status.enabled && !status.authorized ? 'Notificações bloqueadas pelo Android.' : 'Notificações desativadas neste dispositivo.'}</Text>
        <HStack className="flex-wrap items-center gap-2">
          <Button size="sm" className={ui.primaryButton} isDisabled={busy} onPress={() => void act(!status.enabled)}>
            <ButtonText className={ui.primaryButtonText}>{status.enabled ? 'Desativar notificações' : 'Ativar notificações'}</ButtonText>
          </Button>
          {status.enabled && status.authorized ? <Button size="sm" variant="outline" isDisabled={busy} onPress={() => void act()}><ButtonText>Sincronizar lembretes</ButtonText></Button> : null}
          {!status.authorized ? <Button size="sm" variant="outline" onPress={() => void Linking.openSettings()}><ButtonText>Permissões do Android</ButtonText></Button> : null}
        </HStack>
      </> : null}
      {error ? <Text className={`text-xs ${ui.errorText}`} accessibilityRole="alert">{error}</Text> : null}
    </VStack>
  </Box>;
}
