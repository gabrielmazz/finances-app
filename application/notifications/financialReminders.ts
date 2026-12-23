// Web and test builds never import native notification modules.
export const androidFinancialRemindersSupported = false;
export async function financialReminderStatus(_uid: string) { return { enabled: false, authorized: false, background: false }; }
export async function setFinancialRemindersEnabled(_uid: string, _enabled: boolean): Promise<void> {}
export async function refreshFinancialReminders(_uid: string): Promise<void> {}
export async function stopFinancialReminders(_uid?: string): Promise<void> {}
