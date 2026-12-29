import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { getMobileFormGeometry } from '../design-system/native-styles';
import QuickEntriesScreen from '../screens/mobile/QuickEntriesScreen';
import fs from 'node:fs';

jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'));
let mockViewport = { width: 360, height: 800 };
let mockInsets = { top: 24, left: 0, right: 0, bottom: 20 };
let mockDark = false;
jest.mock('react-native', () => ({
  View: 'View', KeyboardAvoidingView: 'KeyboardAvoidingView', StatusBar: 'StatusBar',
  Platform: { OS: 'android' }, useWindowDimensions: () => mockViewport,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => mockInsets,
}));
jest.mock('../contexts/ThemeContext', () => ({ useAppTheme: () => ({ isDarkMode: mockDark }) }));
jest.mock('../components/uiverse/quick-entries/content', () => 'QuickEntriesContent');
jest.mock('../components/uiverse/quick-entries/hero.native', () => 'QuickEntriesHero');
jest.mock('../components/uiverse/navigation/navigator', () => 'Navigator');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

test.each([[320, 640, 0], [360, 800, 24], [390, 844, 32], [430, 1000, 48], [600, 1100, 24]])(
  'central mobile uses form geometry (%ipx wide, %ipx high, %ipx inset)',
  async (width, height, top) => {
    mockViewport = { width, height };
    mockInsets = { top, left: 0, right: 0, bottom: 20 };
    const expected = Math.max(250, height * 0.28) + top;
    expect(getMobileFormGeometry(height, top)).toEqual({
      heroHeight: expected, sheetTop: expected - 64, topPadding: top + 24,
    });
    const root = createRoot();
    try {
      await act(async () => root.render(React.createElement(QuickEntriesScreen)));
      const banner = root.container.queryAll(n => n.type === 'QuickEntriesHero')[0];
      const sheet = root.container.queryAll(n => n.props.testID === 'quick-entries-mobile-sheet')[0];
      const area = root.container.queryAll(n => n.type === 'SafeAreaView')[0];
      expect(area.props.edges).toEqual(['left', 'right', 'bottom']);
      expect(banner.props.heroHeight).toBe(expected);
      expect(banner.props.topPadding).toBe(top + 24);
      expect(sheet.props.style.marginTop).toBe(expected - 64);
      expect(sheet.props.className).toContain('rounded-t-sheet');
      expect(sheet.queryAll(n => n.type === 'QuickEntriesContent')[0].props.platform).toBe('mobile');
      expect(root.container.queryAll(n => n.type === 'Navigator')).toHaveLength(1);
    } finally { await act(async () => root.unmount()); }
  }
);

test('dark theme preserves the same native banner and navigation layout', async () => {
  mockDark = true;
  const root = createRoot();
  try {
    await act(async () => root.render(React.createElement(QuickEntriesScreen)));
    expect(root.container.queryAll(n => n.type === 'StatusBar')[0].props.barStyle).toBe('light-content');
    expect(root.container.queryAll(n => n.props.testID === 'quick-entries-mobile-sheet')[0].props.className).toContain('dark:bg-slate-950');
  } finally { await act(async () => root.unmount()); mockDark = false; }
});

test('mobile content has standard 24dp insets and one scroll surface; web retains its own hero', () => {
  const content = fs.readFileSync('components/uiverse/quick-entries/content.tsx', 'utf8');
  expect(content).toContain("mobile ? 'px-6 pt-6' : 'px-4 pb-5 pt-3 lg:px-8 lg:pt-5'");
  expect(content).toContain('{!mobile && <QuickEntriesHero />}');
  expect(content).toContain("keyboardShouldPersistTaps=\"handled\" keyboardDismissMode=\"on-drag\"");
  expect(content).toContain('mobile ? { paddingBottom: 32 } : undefined');
  const row = fs.readFileSync('components/uiverse/quick-entries/entry-row.tsx', 'utf8');
  expect(row).toContain('narrow ? "w-full flex-col gap-4" : "flex-1 flex-row items-start gap-2"');
  expect(row).toContain('<QuickDateField stacked={narrow}');
  expect(row).toContain('<QuickText stacked={narrow}');
  expect(row).toContain('stackHeader ? "flex-col" : "flex-row flex-wrap items-center justify-between gap-x-3"');
});
