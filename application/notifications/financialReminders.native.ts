import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { getFirebaseClient } from '@/firebase/client';
import { readMandatoryList, readMandatoryTemplate } from '@/firebase/mandatory';
import { readReminderRelationshipPermissions, readReminderRelationships } from '@/firebase/relationships';
import { financialReminderOccurrences, eligibleLinkedReminder, reminderPermission } from '@/domain/financialReminders';
import type { MovementType } from '@/domain/movements';
import type { BankScope } from '@/domain/banks';

const task = 'lumus-financial-reminders-v1';
const channel = 'lumus-financial-reminders';
const prefix = 'lumus-reminder:';
const preference = '@lumus/financial-reminders-user';
const dedupKey = '@lumus/financial-reminders-delivered';
const types = ['expense','gain'] as const;
export const androidFinancialRemindersSupported = Platform.OS === 'android';

const nativeGranted = async () => (await Notifications.getPermissionsAsync()).granted;
const active = async (uid: string) =>
  getFirebaseClient().auth.currentUser?.uid === uid && await AsyncStorage.getItem(preference) === uid && await nativeGranted();
let queue: Promise<unknown> = Promise.resolve();
function serialize<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.catch(() => {}).then(run);
  queue = next.catch(() => {});
  return next;
}

async function cancelScheduled(keep: ReadonlySet<string> = new Set()) {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of pending) if (item.identifier.startsWith(prefix) && !keep.has(item.identifier)) {
    await Notifications.cancelScheduledNotificationAsync(item.identifier);
  }
  return new Set(pending.map(item => item.identifier));
}
async function dismissReminderNotifications() {
  for (const item of await Notifications.getPresentedNotificationsAsync()) {
    if (item.request.identifier.startsWith(prefix)) await Notifications.dismissNotificationAsync(item.request.identifier);
  }
}

async function setupChannel() {
  await Notifications.setNotificationChannelAsync(channel, {
    name: 'Lembretes financeiros', importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET, showBadge: false,
  });
}
const content = (type: MovementType, linked = false): Notifications.NotificationContentInput => ({
  title: 'Lumus Finanças',
  body: linked ? 'Há uma previsão financeira vinculada para conferir no Lumus.' :
    type === 'expense' ? 'Você tem um gasto previsto. Confira no Lumus.' : 'Você tem um ganho previsto. Confira no Lumus.',
  // Never write names, amounts, bank references, or information about another user to the Android notification.
  data: { kind: 'financial-reminder' },
});

async function sync(uid: string) {
  if (!androidFinancialRemindersSupported) return;
  if (!await active(uid)) { await cancelScheduled(); await dismissReminderNotifications(); return; }
  const client = getFirebaseClient();
  const now = new Date();
  const ownScope: BankScope = { kind: 'personal', id: uid, uid };
  const current = () => client.auth.currentUser?.uid === uid;
  // Only schedule the next unresolved cycle. Resync on foreground and after mutations.
  const own = (await Promise.all(types.map(type => readMandatoryList(client, ownScope, type, current)))).flatMap(items => items ?? []);
  if (!await active(uid)) { await cancelScheduled(); return; }
  const plan = own.flatMap(item => financialReminderOccurrences(item, now))
    .filter(occurrence => occurrence.at > Date.now() && occurrence.at <= now.getTime() + 35 * 86400000)
    .sort((a,b) => a.at - b.at).slice(0, 60);
  const identifier = (event: typeof plan[number]) => `${prefix}${uid}:own:${event.key}:${event.at}`;
  const scheduled = await cancelScheduled(new Set(plan.map(identifier)));
  for (const event of plan) {
    if (!await active(uid)) { await cancelScheduled(); return; }
    const id = identifier(event);
    if (!scheduled.has(id) && event.at > Date.now()) await Notifications.scheduleNotificationAsync({
      identifier: id, content: content(event.type), trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(event.at), channelId: channel },
    });
  }
  // Linked reminders are NEVER pre-scheduled. Revalidate the grant and template online at delivery.
  // Android background execution is best effort (not a remote push server).
  const links = await readReminderRelationships(client, uid);
  const raw = await AsyncStorage.getItem(dedupKey);
  const delivered: Record<string, number> = {};
  try {
    for (const [key, expiration] of Object.entries(JSON.parse(raw ?? '{}'))) {
      if (typeof expiration === 'number' && expiration > Date.now()) delivered[key] = expiration;
    }
  } catch { /* Only an invalid local cache is discarded. */ }
  for (const link of links) for (const type of types) {
    if (!link.permissions.includes(reminderPermission(type))) continue;
    const scope: BankScope = { kind: 'personal', id: link.id, uid, canManageLinkedOwner: true, linkedPermissions: link.permissions };
    const items = await readMandatoryList(client, scope, type, current);
    for (const item of items ?? []) for (const event of financialReminderOccurrences(item, now)) {
      const id = `${prefix}${uid}:linked:${link.id}:${event.key}`;
      if (delivered[id] || !eligibleLinkedReminder(event, Date.now(), link.permissions)) continue;
      if (!await active(uid)) return;
      const fresh = await readMandatoryTemplate(client, scope, event.templateId);
      const permissions = await readReminderRelationshipPermissions(client, uid, link.id);
      if (!await active(uid) || !financialReminderOccurrences(fresh, new Date()).some(candidate =>
        candidate.key === event.key && eligibleLinkedReminder(candidate, Date.now(), permissions))) continue;
      // Record before display to make foreground and background retries idempotent.
      delivered[id] = event.expiresAt;
      await AsyncStorage.setItem(dedupKey, JSON.stringify(delivered));
      try {
        if (!await active(uid)) return;
        await Notifications.scheduleNotificationAsync({ identifier: id, content: content(type, true), trigger: { channelId: channel } });
      } catch (error) {
        delete delivered[id]; await AsyncStorage.setItem(dedupKey, JSON.stringify(delivered)); throw error;
      }
    }
  }
  await AsyncStorage.setItem(dedupKey, JSON.stringify(delivered));
}

if (androidFinancialRemindersSupported) {
  Notifications.setNotificationHandler({ handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }) });
  TaskManager.defineTask(task, async () => {
    try {
      const client = getFirebaseClient();
      await client.auth.authStateReady();
      const uid = client.auth.currentUser?.uid;
      if (!uid) await stopFinancialReminders();
      else await refreshFinancialReminders(uid);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
  });
}

export async function financialReminderStatus(uid: string) {
  if (!androidFinancialRemindersSupported) return { enabled: false, authorized: false, background: false };
  return {
    enabled: await AsyncStorage.getItem(preference) === uid,
    authorized: await nativeGranted(),
    background: await TaskManager.isTaskRegisteredAsync(task),
  };
}

export async function setFinancialRemindersEnabled(uid: string, enabled: boolean) {
  if (!androidFinancialRemindersSupported) return;
  if (!enabled) { await stopFinancialReminders(uid); return; }
  await setupChannel();
  const granted = await nativeGranted() || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) throw Error('Permita as notificações nas configurações do Android.');
  if (getFirebaseClient().auth.currentUser?.uid !== uid) throw Error('A sessão foi alterada.');
  if (await BackgroundTask.getStatusAsync() !== BackgroundTask.BackgroundTaskStatus.Available)
    throw Error('O Android não disponibilizou a sincronização em segundo plano.');
  await AsyncStorage.setItem(preference, uid);
  try {
    if (!await TaskManager.isTaskRegisteredAsync(task)) await BackgroundTask.registerTaskAsync(task, { minimumInterval: 30 });
    await refreshFinancialReminders(uid);
  } catch (error) {
    await stopFinancialReminders(uid);
    throw error;
  }
}

export async function refreshFinancialReminders(uid: string) {
  return serialize(() => sync(uid));
}
export async function stopFinancialReminders(uid?: string) {
  if (!androidFinancialRemindersSupported) return;
  const enabled = await AsyncStorage.getItem(preference);
  if (uid && enabled && uid !== enabled) return;
  // Disable before entering the queue so any in-flight sync fails closed.
  await AsyncStorage.removeItem(preference);
  await serialize(async () => {
    await cancelScheduled();
    await dismissReminderNotifications();
    await AsyncStorage.removeItem(dedupKey);
    if (await TaskManager.isTaskRegisteredAsync(task)) await BackgroundTask.unregisterTaskAsync(task);
  });
}
