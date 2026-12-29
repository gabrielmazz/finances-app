import React from 'react';
import { View } from 'react-native';
import Wallpaper from '@/assets/Background/wallpaper01.png';
import QuickEntriesIllustration from '@/assets/UnDraw/quickEntries.svg';
import { Image } from '@/components/ui/image';
import WebScreenHero from '@/components/uiverse/navigation/web-screen-hero.native';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LUMUS_LAYOUT_TOKENS } from '@/design-system/tokens';

type Props = { heroHeight?: number; topPadding?: number };

export default function QuickEntriesHero({ heroHeight = LUMUS_LAYOUT_TOKENS.heroMinimumHeight, topPadding = 24 }: Props) {
  const { isDarkMode } = useAppTheme();
  // The title can occupy two lines on phones. Keep the illustration entirely
  // above the same 64 dp sheet overlap used by the other mobile forms.
  const illustrationHeight = Math.min(heroHeight * 0.4, Math.max(0, heroHeight - topPadding - 64 - 56 - 16));
  return (
    <View testID="quick-entries-mobile-hero" className="h-full w-full overflow-hidden rounded-b-3xl bg-lumus-accent">
      <Image source={Wallpaper} alt="" resizeMode="cover" className="absolute h-full w-full rounded-b-3xl" />
      <WebScreenHero title="Central de Lançamentos Rápidos" Illustration={QuickEntriesIllustration}
        isDarkMode={isDarkMode} topPadding={topPadding} illustrationHeight={illustrationHeight} />
    </View>
  );
}
