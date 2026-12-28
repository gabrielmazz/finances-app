import { View } from 'react-native';
import QuickEntriesContent from '@/components/uiverse/quick-entries/content';
import Navigator from '@/components/uiverse/navigation/navigator';
import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';
import { cn } from '@/lib/utils';

export default function QuickEntriesScreen() {
  return (
    <View className={cn(LUMUS_CLASS_NAMES.screen, 'min-h-0')}>
      <QuickEntriesContent platform="web" />
      <Navigator defaultValue={1} />
    </View>
  );
}
