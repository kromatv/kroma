import { sizedImageUrl } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import { type NativeStackNavigationOptions, Stack } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { type ReactNode, type Ref, use } from 'react';
import { type ScrollView, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { BarGround } from '#mobile/components/bar-ground.component';
import { DetailHero, type DetailHeroProps } from '#mobile/components/detail-hero.component';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { barOptions } from '#mobile/lib/bar-options';
import { useBarRoom } from '#mobile/lib/bar-room.hook';
import { heroArtWidth, heroHeight } from '#mobile/lib/hero-height';
import { spacing } from '#mobile/lib/theme';

const HERO_COPY = 120;

export type TitlePageProps = Readonly<
  Omit<DetailHeroProps, 'scrollY'> & {
    /** Runs each time the page comes within a screen of its end. */
    onNearEnd?: () => void;
    scroller?: Ref<ScrollView>;
    children: ReactNode;
  }
>;

function useBarOverArt() {
  const { bar } = useBarRoom();
  const height = use(HeaderHeightContext) ?? 0;
  return { height, glass: bar > 0 };
}

/** A title's page: its hero, asking for `art` at the width the window needs
 *  and stretching it as the page is pulled down, then `children` under it. The
 *  bar stays over it, clear on the artwork, and takes the title over once the
 *  hero has scrolled away. */
export function TitlePage({ art, onNearEnd, scroller, children, ...hero }: TitlePageProps) {
  const frame = useWindowDimensions();
  const bar = useBarOverArt();
  const { fade, onScroll } = useBarFade(heroHeight(frame) - bar.height, onNearEnd);

  return (
    <Box style={s.screen}>
      <Stack.Screen
        options={{ ...barOptions({ title: hero.title, fade }), ...(bar.glass ? null : CLEAR_BAR) }}
      />
      <Animated.ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: spacing.xl }}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <DetailHero
          {...hero}
          scrollY={fade.scrollY}
          art={sizedImageUrl(art, heroArtWidth(frame))}
        />
        {children}
      </Animated.ScrollView>
      <BarGround height={bar.height} fade={{ ...fade, after: fade.after - HERO_COPY }} />
    </Box>
  );
}

const CLEAR_BAR: NativeStackNavigationOptions = {
  headerTransparent: true,
  headerStyle: { backgroundColor: 'transparent' },
};

const s = styles({
  screen: { flex: true, bg: 'bg' },
});
