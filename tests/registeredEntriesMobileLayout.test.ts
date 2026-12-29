import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { RegisteredEntriesDrawer } from '../components/uiverse/quick-entries/content';
import { newQuickFields, type QuickRow, type QuickOptions } from '../domain/quickEntries';
import { NATIVE_MOVEMENT_ACTION_STYLE, NATIVE_MOVEMENT_GRADIENT_STYLES } from '../design-system/native-styles';
import { LUMUS_SELECTOR_SNAP_POINTS } from '../design-system/tokens';
import { RegisteredNativeTimelineItem } from '../components/uiverse/quick-entries/registered-movement-native';

jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'));
let mockViewport = { width: 390, height: 844, fontScale: 1 };
let mockHidden = false;
let mockDark = false;
jest.mock('react-native', () => ({ View: 'View', Text: 'Text', Pressable: 'Pressable', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView', ActivityIndicator: 'ActivityIndicator', useWindowDimensions: () => mockViewport }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../components/ui/button', () => ({ Button: 'Button', ButtonText: 'ButtonText', ButtonIcon: 'ButtonIcon' }));
jest.mock('../components/ui/icon', () => ({ Icon: 'Icon' }));
jest.mock('../components/ui/drawer', () => ({ Drawer: 'Drawer', DrawerBackdrop: 'DrawerBackdrop', DrawerBody: 'DrawerBody', DrawerCloseButton: 'DrawerCloseButton', DrawerContent: 'DrawerContent', DrawerHeader: 'DrawerHeader' }));
jest.mock('../components/ui/actionsheet', () => ({ Actionsheet: 'Actionsheet', ActionsheetBackdrop: 'ActionsheetBackdrop', ActionsheetContent: 'ActionsheetContent', ActionsheetDragIndicator: 'ActionsheetDragIndicator', ActionsheetDragIndicatorWrapper: 'ActionsheetDragIndicatorWrapper', ActionsheetScrollView: 'ActionsheetScrollView' }));
jest.mock('../components/ui/text', () => ({ Text: 'Text' }));
jest.mock('../components/ui/heading', () => ({ Heading: 'Heading' }));
jest.mock('../components/uiverse/quick-entries/entry-row', () => ({ EntryRow: 'EntryRow', displayQuickDate: (date: string) => date.split('-').reverse().join('/') }));
jest.mock('../components/uiverse/quick-entries/fields', () => ({ QuickFieldProvider: 'QuickFieldProvider', QuickSelect: 'QuickSelect' }));
jest.mock('../components/uiverse/quick-entries/hero', () => 'Hero');
jest.mock('../contexts/BankAccountsContext', () => ({ useBankAccounts: jest.fn() }));
jest.mock('../contexts/ThemeContext', () => ({ useAppTheme: () => ({ isDarkMode: mockDark }) }));
jest.mock('../contexts/ValueVisibilityContext', () => ({ HIDDEN_VALUE_PLACEHOLDER: '••••', useValueVisibility: () => ({ shouldHideValues: mockHidden }) }));
jest.mock('../hooks/useTagIcons', () => ({ TagIcon: 'TagIcon' }));
jest.mock('../hooks/useQuickEntries', () => ({ useQuickEntries: jest.fn() }));
jest.mock('../firebase/config', () => ({ selectedFinancialProject: () => 'test' }));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const expense: QuickRow = { ...newQuickFields('expense'), id: 'expense-1', name: 'Mercado com nome bastante longo', date: '2026-12-29', amount: 'R$ 123,45', fees: 'R$ 1,00', saved: true };
const gain: QuickRow = { ...newQuickFields('gain'), id: 'gain-2', name: 'Pagamento de trabalho', date: '2026-12-29', amount: 'R$ 500,00', saved: true };
const options = { banks: [], categories: { expense: [], gain: [] }, templates: [], creditPurchases: [], investments: [], types: ['expense', 'gain'] } as unknown as QuickOptions;

const fixture = () => ({ rows: [expense, gain], busy: false, accounts: { canWrite: true }, add: jest.fn(), remove: jest.fn(), clearSaved: jest.fn() });

test.each([[320, 1, true], [360, 1, true], [390, 1, false], [430, 1, false], [430, 1.4, true]])('native registered timeline %ipx fontScale %s', async (width, fontScale, compact) => {
  mockViewport = { width, height: 844, fontScale };
  const root = createRoot(); const form = fixture(); const onClose = jest.fn();
  try {
    await act(async () => root.render(React.createElement(RegisteredEntriesDrawer, { platform: 'mobile', open: true, onClose, options, rows: form.rows, form: form as any })));
    const sheet = root.container.queryAll(n => n.type === 'Actionsheet')[0];
    expect(sheet.props.snapPoints).toBe(LUMUS_SELECTOR_SNAP_POINTS);
    expect(sheet.props.snapPoints).toEqual([72]);
    expect(root.container.queryAll(n => n.type === 'DrawerContent')).toHaveLength(0);
    expect(root.container.queryAll(n => n.type === 'ActionsheetDragIndicator')).toHaveLength(1);
    expect(root.container.queryAll(n => n.type === 'ActionsheetScrollView')[0].props.className).toContain('flex-1');
    const headers = root.container.queryAll(n => n.props.testID === 'registered-native-movement-header');
    expect(headers).toHaveLength(2);
    expect(headers[0].props.className.includes('flex-row items-center')).toBe(!compact);
    const icons = root.container.queryAll(n => n.props.testID === 'registered-native-icon');
    expect(icons).toHaveLength(2);
    expect(icons[0].props.style).toMatchObject({ width: 44, height: 44, borderRadius: 16, overflow: 'hidden' });
    expect(icons[0].props.colors).not.toEqual(icons[1].props.colors);
    await act(async () => headers[0].props.onPress());
    const detail = root.container.queryAll(n => n.props.testID === 'registered-native-detail')[0];
    expect(detail.props.style).toMatchObject({ borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, alignSelf: 'stretch', overflow: 'hidden' });
    expect(detail.props.style).not.toHaveProperty('marginRight');
    expect(root.container.queryAll(n => n.props.accessibilityLabel === 'Recolher detalhes de Mercado com nome bastante longo')).toHaveLength(1);
    const toggleSecond = root.container.queryAll(n => n.props.testID === 'registered-native-movement-header')[1];
    await act(async () => toggleSecond.props.onPress());
    expect(root.container.queryAll(n => n.props.testID === 'registered-native-detail')).toHaveLength(1);
    const duplicate = root.container.queryAll(n => n.props.accessibilityLabel === 'Duplicar lançamento registrado 2')[0];
    expect(duplicate.type).toBe('TouchableOpacity');
    expect(duplicate.props.style).toEqual(NATIVE_MOVEMENT_ACTION_STYLE);
    expect(duplicate.props.activeOpacity).toBe(0.85);
    await act(async () => duplicate.props.onPress());
    expect(form.add).toHaveBeenCalledWith('gain', gain);
    expect(onClose).toHaveBeenCalledTimes(1);
    const remove = root.container.queryAll(n => n.props.accessibilityLabel === 'Remover lançamento da lista 2')[0];
    expect(remove.type).toBe('TouchableOpacity');
    expect(remove.props.style).toEqual(duplicate.props.style);
    await act(async () => remove.props.onPress()); expect(form.remove).toHaveBeenCalledWith(gain.id);
  } finally { await act(async () => root.unmount()); }
});

test('long values use the compact native row without compressing the title', async () => {
  mockViewport = { width: 430, height: 844, fontScale: 1 };
  const root = createRoot();
  try {
    await act(async () => root.render(React.createElement(RegisteredNativeTimelineItem, {
      title: 'Transferência', subtitle: 'Entre bancos', amount: 'R$ 90.000.000.000,00', date: '29/12', icon: { iconFamily: 'ionicons', iconName: 'swap-horizontal-outline' },
      colors: ['#78350f', '#f59e0b'], dotClassName: 'bg-amber-500', lineClassName: 'bg-amber-500/30', amountClassName: 'text-amber-500', expanded: false, last: true, onToggle: jest.fn(),
    })));
    expect(root.container.queryAll(n => n.props.testID === 'registered-native-movement-header')[0].props.className).not.toContain('flex-row items-center');
  } finally { await act(async () => root.unmount()); }
});

test('dark theme and value visibility also apply to expanded financial metadata', async () => {
  mockHidden = true; mockDark = true;
  const root = createRoot(); const form = fixture();
  try {
    await act(async () => root.render(React.createElement(RegisteredEntriesDrawer, { platform: 'mobile', open: true, onClose: jest.fn(), options, rows: form.rows, form: form as any })));
    await act(async () => root.container.queryAll(n => n.props.testID === 'registered-native-movement-header')[0].props.onPress());
    const texts = root.container.queryAll(n => n.type === 'Text' || n.type === 'Heading').map(n => n.props.children);
    expect(texts).toContain('••••');
    expect(texts).not.toContain('R$ 1,00');
    expect(texts).not.toContain('-R$ 123,45');
    expect(NATIVE_MOVEMENT_GRADIENT_STYLES.detail.borderRadius).toBe(20);
  } finally { await act(async () => root.unmount()); mockHidden = false; mockDark = false; }
});

test('disabling registered movement actions preserves permissions and busy state', async () => {
  const root = createRoot(); const form = fixture(); form.accounts.canWrite = false; form.busy = true;
  try {
    await act(async () => root.render(React.createElement(RegisteredEntriesDrawer, { platform: 'mobile', open: true, onClose: jest.fn(), options, rows: form.rows, form: form as any })));
    await act(async () => root.container.queryAll(n => n.props.testID === 'registered-native-movement-header')[0].props.onPress());
    for (const action of root.container.queryAll(n => n.type === 'TouchableOpacity')) {
      expect(action.props.disabled).toBe(true); expect(action.props.accessibilityState.disabled).toBe(true);
    }
  } finally { await act(async () => root.unmount()); }
});
