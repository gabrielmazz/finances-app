import { KeyboardAvoidingView, Platform, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QuickEntriesContent from '@/components/uiverse/quick-entries/content';
import Navigator from '@/components/uiverse/navigation/navigator';
import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';

export default function QuickEntriesScreen() {
  return (
    <SafeAreaView className={LUMUS_CLASS_NAMES.screen} edges={['left', 'right', 'bottom']}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top']} className="bg-lumus-accent" />
      <KeyboardAvoidingView className={LUMUS_CLASS_NAMES.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <QuickEntriesContent platform="mobile" />
      </KeyboardAvoidingView>
      <Navigator defaultValue={1} />
    </SafeAreaView>
  );
}
