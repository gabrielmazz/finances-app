import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import FinancialReminderSettings from '../components/app/financial-reminder-settings';
import AppUpdate, { AppUpdateModal } from '../components/app/app-update';

jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'));
jest.mock('../components/ui/box', () => ({ Box: 'Box' }));
jest.mock('../components/ui/hstack', () => ({ HStack: 'HStack' }));
jest.mock('../components/ui/vstack', () => ({ VStack: 'VStack' }));
jest.mock('../components/ui/text', () => ({ Text: 'Text' }));
jest.mock('../components/ui/heading', () => ({ Heading: 'Heading' }));
jest.mock('../components/ui/button', () => ({ Button: 'Button', ButtonIcon: 'ButtonIcon', ButtonText: 'ButtonText' }));
jest.mock('../components/ui/icon', () => ({ DownloadIcon: 'DownloadIcon', Icon: 'Icon' }));
jest.mock('../components/ui/modal', () => ({
  Modal: 'Modal', ModalBackdrop: 'ModalBackdrop', ModalBody: 'ModalBody',
  ModalContent: 'ModalContent', ModalFooter: 'ModalFooter', ModalHeader: 'ModalHeader',
}));
jest.mock('../components/app/app-update-progress', () => ({ AppUpdateProgress: 'Progress' }));
jest.mock('lucide-react-native', () => ({ Bell: 'Bell', BellOff: 'BellOff', RefreshCw: 'RefreshCw', Settings: 'Settings' }));
jest.mock('../hooks/useSession', () => ({ useSession: () => ({ user: { uid: 'synthetic-owner' } }) }));
let mockStatus = { enabled: false, authorized: false, background: false };
const mockEnable = jest.fn(async (_uid: string, enabled: boolean) => {
  mockStatus = { enabled, authorized: true, background: true };
});
const mockRefresh = jest.fn(async (_uid: string) => undefined);
jest.mock('../application/notifications/financialReminders', () => ({
  androidFinancialRemindersSupported: true,
  financialReminderStatus: jest.fn(async () => mockStatus),
  refreshFinancialReminders: (...args: Parameters<typeof mockRefresh>) => mockRefresh(...args),
  setFinancialRemindersEnabled: (...args: Parameters<typeof mockEnable>) => mockEnable(...args),
}));
const mockCheck = jest.fn();
const mockPresent = jest.fn();
const mockDismiss = jest.fn();
let mockUpdate: any;
jest.mock('../contexts/AppUpdateContext', () => ({ useAppUpdate: () => mockUpdate }));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const Illustration = () => React.createElement('svg');
const buttons = (r: ReturnType<typeof createRoot>) => r.container.queryAll(n => n.type === 'Button');
const label = (n: ReturnType<typeof buttons>[number]) => n.queryAll(i => i.type === 'ButtonText')[0]?.children.join('');
beforeEach(() => {
  mockStatus = { enabled: false, authorized: false, background: false };
  mockEnable.mockClear(); mockRefresh.mockClear(); mockCheck.mockClear(); mockPresent.mockClear(); mockDismiss.mockClear();
  mockUpdate = { currentVersion: '2.0.3-rev1', supported: true, candidate: null, phase: 'current', dismissed: false, presentationRequested: false, check: mockCheck, present: mockPresent, dismiss: mockDismiss };
});

test('Android reminder actions use illustrated card, full width and preserve opt-in and sync', async () => {
  const r = createRoot();
  try {
    await act(async () => r.render(React.createElement(FinancialReminderSettings, { Illustration })));
    expect(r.container.queryAll(n => n.props.testID === 'financial-reminder-settings-illustration')).toHaveLength(1);
    expect(buttons(r).map(label)).toEqual(['Ativar notificações', 'Permissões do Android']);
    expect(buttons(r).every(b => b.props.className.includes('w-full'))).toBe(true);
    await act(async () => buttons(r)[0].props.onPress());
    expect(mockEnable).toHaveBeenCalledWith('synthetic-owner', true);
    expect(buttons(r).map(label)).toEqual(['Desativar notificações', 'Sincronizar lembretes']);
    await act(async () => buttons(r)[1].props.onPress());
    expect(mockRefresh).toHaveBeenCalledWith('synthetic-owner');
    await act(async () => buttons(r)[0].props.onPress());
    expect(mockEnable).toHaveBeenLastCalledWith('synthetic-owner', false);
  } finally { await act(async () => r.unmount()); }
});

test('update settings use full-width actions and the root modal needs no route-specific flag', async () => {
  const r = createRoot();
  try {
    await act(async () => r.render(React.createElement(AppUpdate, { Illustration })));
    expect(r.container.queryAll(n => n.props.testID === 'app-update-settings-illustration')).toHaveLength(1);
    expect(buttons(r).map(label)).toEqual(['Verificar atualizações']);
    expect(buttons(r)[0].props.className).toContain('w-full');
    await act(async () => buttons(r)[0].props.onPress()); expect(mockCheck).toHaveBeenCalledTimes(1);
    mockUpdate = { ...mockUpdate, candidate: { release: { version: '2.0.3', revision: 2 } }, phase: 'available' };
    await act(async () => r.render(React.createElement(AppUpdateModal)));
    expect(r.container.queryAll(n => n.props.testID === 'app-update-modal')).toHaveLength(1);
    await act(async () => buttons(r).find(b => label(b) === 'Mais tarde')?.props.onPress());
    expect(mockDismiss).toHaveBeenCalledTimes(1);
    mockUpdate.dismissed = true;
    await act(async () => r.render(React.createElement(AppUpdateModal)));
    expect(r.container.queryAll(n => n.props.testID === 'app-update-modal')).toHaveLength(0);
  } finally { await act(async () => r.unmount()); }
});
