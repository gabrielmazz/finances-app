import { KeyboardAvoidingView, Platform, StatusBar, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import QuickEntriesContent from '@/components/uiverse/quick-entries/content';
import QuickEntriesHero from '@/components/uiverse/quick-entries/hero.native';
import Navigator from '@/components/uiverse/navigation/navigator';
import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';
import { getMobileFormGeometry } from '@/design-system/native-styles';
import { useAppTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

export default function QuickEntriesScreen() {
  const { isDarkMode } = useAppTheme();
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const { heroHeight, sheetTop, topPadding } = getMobileFormGeometry(height, top);

  return (
    <SafeAreaView className={LUMUS_CLASS_NAMES.screen} edges={['left', 'right', 'bottom']}>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <KeyboardAvoidingView className={LUMUS_CLASS_NAMES.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View pointerEvents="none" className="absolute inset-x-0 top-0" style={{ height: heroHeight }}>
          <QuickEntriesHero heroHeight={heroHeight} topPadding={topPadding} />
        </View>
        <View testID="quick-entries-mobile-sheet" className={cn('min-h-0 flex-1 overflow-hidden rounded-t-sheet', LUMUS_CLASS_NAMES.surfaceFill)}
          style={{ marginTop: sheetTop }}>
          <QuickEntriesContent platform="mobile" />
        </View>
      </KeyboardAvoidingView>
      <Navigator defaultValue={1} />
    </SafeAreaView>
  );
}
