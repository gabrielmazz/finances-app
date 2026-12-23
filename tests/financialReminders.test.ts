import { eligibleLinkedReminder, financialReminderOccurrences } from '../domain/financialReminders';
import { parseMandatoryReminder } from '../utils/mandatoryReminderConfig';
import type { MandatoryTemplate } from '../domain/mandatory';

const model: MandatoryTemplate = {
  id: 'template', type: 'expense', name: 'Conta', description: '', valueInCents: 100,
  categoryId: 'category', categorySource: 'new', dueDay: 31, usesBusinessDays: false,
  installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
  revision: 0, isActive: true, installmentsCompleted: 0, lastCycle: null, lastMovementDate: null,
  lastAmountCents: null, lastInstallments: 0,
  reminderEnabled: true, reminderConfigVersion: 1, reminderDaysBefore: 2, reminderOnDueDate: true,
  reminderHour: 9, reminderMinute: 30,
};

describe('financial reminder scheduling', () => {
  const now = new Date('2027-02-02T12:00:00Z');
  test('uses the São Paulo calendar, clamped month and two distinct alerts', () => {
    const events = financialReminderOccurrences(model, now);
    expect(events.map(event => new Date(event.at).toISOString())).toEqual(['2027-02-26T12:30:00.000Z','2027-02-28T12:30:00.000Z']);
    expect(events[0].expiresAt).toBe(Date.parse('2027-02-27T03:00:00Z'));
  });
  test('on due date alone emits once, inactive, disabled or completed templates emit nothing', () => {
    expect(financialReminderOccurrences({...model, reminderDaysBefore: 0}, now)).toHaveLength(1);
    expect(financialReminderOccurrences({...model, isActive: false}, now)).toEqual([]);
    expect(financialReminderOccurrences({...model, reminderEnabled: false}, now)).toEqual([]);
    expect(financialReminderOccurrences({...model, installmentTotal: 2, installmentsCompleted: 2}, now)).toEqual([]);
    expect(parseMandatoryReminder({...model, reminderHour: 24})).toBeUndefined();
    expect(parseMandatoryReminder({...model, reminderConfigVersion: undefined})).toBeUndefined();
  });
  test('settled cycles advance, business days follow the existing calendar', () => {
    const [event] = financialReminderOccurrences({...model, lastCycle: '2027-02', lastMovementDate: '2027-02-05', reminderDaysBefore: 0}, now);
    expect(new Date(event.at).toISOString()).toBe('2027-03-31T12:30:00.000Z');
    const [business] = financialReminderOccurrences({...model, dueDay: 1, usesBusinessDays: true, reminderDaysBefore: 0}, now);
    expect(new Date(business.at).toISOString()).toBe('2027-02-01T12:30:00.000Z');
  });
  test('linked alert requires current matching grant and a current due window', () => {
    const [event] = financialReminderOccurrences(model, now);
    expect(eligibleLinkedReminder(event, event.at - 1, ['expense-reminder'])).toBe(false);
    expect(eligibleLinkedReminder(event, event.at, [])).toBe(false);
    expect(eligibleLinkedReminder(event, event.at, ['gain-reminder'])).toBe(false);
    expect(eligibleLinkedReminder(event, event.at, ['expense-reminder'])).toBe(true);
    expect(eligibleLinkedReminder(event, event.expiresAt, ['expense-reminder'])).toBe(false);
  });
});
