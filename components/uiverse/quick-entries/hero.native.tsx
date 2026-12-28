import React from 'react';
import { View } from 'react-native';
import Wallpaper from '@/assets/Background/wallpaper01.png';
import QuickEntriesIllustration from '@/assets/UnDraw/quickEntries.svg';
import { Heading } from '@/components/ui/heading';
import { Image } from '@/components/ui/image';
import { WEB_DASHBOARD_CLASS_NAMES } from '@/design-system/web-dashboard';
import { cn } from '@/lib/utils';

export default function QuickEntriesHero() {
  return (
    <View className={cn('relative w-full overflow-hidden rounded-b-3xl bg-lumus-accent', WEB_DASHBOARD_CLASS_NAMES.quickEntriesHero)}>
      <Image source={Wallpaper} alt="" resizeMode="cover" className={WEB_DASHBOARD_CLASS_NAMES.heroImage} />
      <View className="relative z-content w-full flex-1 items-center gap-4 px-6 pt-6">
        <Heading accessibilityRole="header" size="xl" className="text-center text-white">
          Central de Lançamentos Rápidos
        </Heading>
        <View className="h-24 w-48" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <QuickEntriesIllustration width="100%" height="100%" />
        </View>
      </View>
    </View>
  );
}
