import { mandatoryDueMonth, civilDay, type MandatoryTemplate } from './mandatory';
import { parseMandatoryReminder } from '../utils/mandatoryReminderConfig';
import { resolveMonthlyOccurrence } from '../utils/businessCalendar';
import { financialDayStart, toFinancialCivilDate } from '../utils/financialCivilDate';
import type { LinkedPermission } from './linkedPermissions';
import type { MovementType } from './movements';

export const reminderPermission = (type: MovementType): LinkedPermission => type === 'expense' ? 'expense-reminder' : 'gain-reminder';

export type ReminderOccurrence = { key: string; at: number; expiresAt: number; type: MovementType; templateId: string };

export function financialReminderOccurrences(template: MandatoryTemplate, now: Date): ReminderOccurrence[] {
  const reminder = parseMandatoryReminder(template);
  if (!template.isActive || !reminder?.reminderEnabled || (template.installmentTotal !== null && template.installmentsCompleted >= template.installmentTotal)) return [];
  const today = toFinancialCivilDate(now);
  const due = resolveMonthlyOccurrence({ referenceDate: mandatoryDueMonth(template, today), dueDay: template.dueDay, usesBusinessDays: template.usesBusinessDays }).date;
  const offsets = new Set<number>([...(reminder.reminderDaysBefore ? [reminder.reminderDaysBefore] : []), ...(reminder.reminderOnDueDate ? [0] : [])]);
  return [...offsets].map(offset => {
    const day = new Date(due.getFullYear(), due.getMonth(), due.getDate() - offset);
    const dayStart = financialDayStart(new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()))).getTime();
    const end = financialDayStart(new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate() + 1))).getTime();
    const at = dayStart + (reminder.reminderHour * 60 + reminder.reminderMinute) * 60_000;
    return { key: `${template.id}:${civilDay(due)}:${offset}`, at, expiresAt: end, type: template.type, templateId: template.id };
  }).sort((a,b) => a.at - b.at);
}

export function eligibleLinkedReminder(occurrence: ReminderOccurrence, now: number, permissions: readonly LinkedPermission[]) {
  return permissions.includes(reminderPermission(occurrence.type)) && occurrence.at <= now && now < occurrence.expiresAt;
}
