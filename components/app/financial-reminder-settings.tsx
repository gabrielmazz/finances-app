import React from 'react';
import { AppState, Linking } from 'react-native';
import type { SvgProps } from 'react-native-svg';
import { Bell, BellOff, RefreshCw, Settings } from 'lucide-react-native';
import ConfigurationAccordionCard from './configuration-accordion-card';
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button';
import { VStack } from '@/components/ui/vstack';
import { Text } from '@/components/ui/text';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { useSession } from '@/hooks/useSession';
import { androidFinancialRemindersSupported, financialReminderStatus, refreshFinancialReminders, setFinancialRemindersEnabled } from '@/application/notifications/financialReminders';

export default function FinancialReminderSettings({ Illustration }: { Illustration: React.ComponentType<SvgProps> }) {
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
  return (
    <ConfigurationAccordionCard
      title="Lembretes de gastos e ganhos"
      description={androidFinancialRemindersSupported
        ? 'Receba avisos neste Android para compromissos com lembrete ativado. Contas vinculadas exigem autorização do titular e conexão para conferir a permissão; o horário pode variar.'
        : 'Configure o lembrete no cadastro de gastos e ganhos obrigatórios. Os avisos são ativados no Android, em Configurações → Notificações financeiras.'}
      Illustration={Illustration}
      testID="financial-reminder-settings"
    >
      {androidFinancialRemindersSupported && status ? (
        <VStack className="gap-2">
          <Text className={`text-sm ${ui.body}`} accessibilityLiveRegion="polite">
            {status.enabled && status.authorized && status.background
              ? 'Notificações ativadas neste dispositivo.'
              : status.enabled && !status.authorized
                ? 'Notificações bloqueadas pelo Android.'
                : status.enabled && !status.background
                  ? 'Notificações ativadas; sincronização em segundo plano indisponível.'
                  : 'Notificações desativadas neste dispositivo.'}
          </Text>
          <Button size="md" className={`w-full justify-center ${ui.primaryButton}`} isDisabled={busy} onPress={() => void act(!status.enabled)}>
            <ButtonIcon as={status.enabled ? BellOff : Bell} size="md" />
            <ButtonText className={ui.primaryButtonText}>{status.enabled ? 'Desativar notificações' : 'Ativar notificações'}</ButtonText>
          </Button>
          {status.enabled && status.authorized ? (
            <Button size="md" variant="outline" className="w-full justify-center" isDisabled={busy} onPress={() => void act()}>
              <ButtonIcon as={RefreshCw} size="md" /><ButtonText>Sincronizar lembretes</ButtonText>
            </Button>
          ) : null}
          {!status.authorized ? (
            <Button size="md" variant="outline" className="w-full justify-center" isDisabled={busy} onPress={() => void Linking.openSettings()}>
              <ButtonIcon as={Settings} size="md" /><ButtonText>Permissões do Android</ButtonText>
            </Button>
          ) : null}
        </VStack>
      ) : null}
      {error ? <Text className={`text-xs ${ui.errorText}`} accessibilityRole="alert">{error}</Text> : null}
    </ConfigurationAccordionCard>
  );
}
