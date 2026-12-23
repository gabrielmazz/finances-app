import React from 'react';
import { AppState } from 'react-native';
import { useSession } from '@/hooks/useSession';
import { useBankAccounts } from '@/contexts/BankAccountsContext';
import { androidFinancialRemindersSupported, refreshFinancialReminders, stopFinancialReminders } from '@/application/notifications/financialReminders';

export default function FinancialReminderSync() {
  const { user, initializing, relationships } = useSession();
  const { ledgerRevision, mandatoryRevision } = useBankAccounts();
  const uid = user?.uid;
  // The worker always verifies permissions on the server. Relationship changes are only a wakeup.
  const grants = JSON.stringify(relationships?.linked.map(link => [link.id, link.permissions]) ?? []);
  React.useEffect(() => {
    if (!androidFinancialRemindersSupported || initializing) return;
    if (!uid) { void stopFinancialReminders().catch(() => {}); return; }
    const refresh = () => { void refreshFinancialReminders(uid).catch(() => {}); };
    const timer = setTimeout(refresh, 300);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const interval = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 15 * 60_000);
    return () => { clearTimeout(timer); clearInterval(interval); subscription.remove(); };
  }, [uid, initializing, grants, ledgerRevision, mandatoryRevision]);
  return null;
}
