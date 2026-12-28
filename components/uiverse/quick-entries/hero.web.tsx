import React from 'react';
import { View } from 'react-native';
import Wallpaper from '@/assets/Background/wallpaper01.png';
import QuickEntriesIllustration from '@/assets/UnDraw/quickEntries.svg';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero';
import { Image } from '@/components/ui/image';
import { WEB_DASHBOARD_CLASS_NAMES } from '@/design-system/web-dashboard';
import { useAppTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

export default function QuickEntriesHero() {
  const { isDarkMode } = useAppTheme();
  return (
    <View className={cn('relative w-full overflow-hidden rounded-b-3xl bg-lumus-accent', WEB_DASHBOARD_CLASS_NAMES.quickEntriesHero)}>
      <Image source={Wallpaper} alt="" resizeMode="cover" className={WEB_DASHBOARD_CLASS_NAMES.heroImage} />
      <WebScreenHero
        title="Central de Lançamentos Rápidos"
        Illustration={QuickEntriesIllustration}
        isDarkMode={isDarkMode}
        topPadding={24}
      />
    </View>
  );
}
