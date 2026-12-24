import { sizedImageUrl } from '@kromatv/core';
import { styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { DetailHero, type DetailHeroProps } from '#mobile/components/detail-hero.component';
import { heroArtWidth } from '#mobile/lib/hero-height';
import { spacing } from '#mobile/lib/theme';

export type TitlePageProps = Readonly<Omit<DetailHeroProps, 'scrollY'> & { children: ReactNode }>;

/** A title's page: its hero, asking for `art` at the width the window needs
 *  and stretching it as the page is pulled down, then `children` under it. */
export function TitlePage({ art, children, ...hero }: TitlePageProps) {
  const frame = useWindowDimensions();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

  return (
    <Animated.ScrollView
      style={s.screen}
      contentContainerStyle={{ paddingBottom: spacing.xl }}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <DetailHero {...hero} scrollY={scrollY} art={sizedImageUrl(art, heroArtWidth(frame))} />
      {children}
    </Animated.ScrollView>
  );
}

const s = styles({
  screen: { flex: true, bg: 'bg' },
});
