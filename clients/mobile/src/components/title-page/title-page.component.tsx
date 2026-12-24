import { sizedImageUrl } from '@kromatv/core';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { type NativeStackNavigationOptions, Stack } from 'expo-router';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { type ReactNode, use } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { DetailHero, type DetailHeroProps } from '#mobile/components/detail-hero.component';
import { BarGround, titleOnScroll } from '#mobile/components/fading-bar.component';
import { useBarFade } from '#mobile/lib/bar-fade.hook';
import { heroArtWidth, heroHeight } from '#mobile/lib/hero-height';
import { spacing } from '#mobile/lib/theme';
import { useBarRoom } from '#mobile/lib/bar-room.hook';

export type TitlePageProps = Readonly<Omit<DetailHeroProps, 'scrollY'> & { children: ReactNode }>;

/** How far the bar over a title's page reaches, and what the page asks of it:
 *  the glass the system draws, or a clear bar over the page's own ground. */
function useBarOverArt() {
  const { bar } = useBarRoom();
  const height = use(HeaderHeightContext) ?? 0;
  return { height, glass: bar > 0 };
}

/** A title's page: its hero, asking for `art` at the width the window needs
 *  and stretching it as the page is pulled down, then `children` under it. The
 *  bar stays over it, clear on the artwork, and takes the title over once the
 *  hero has scrolled away. */
export function TitlePage({ art, children, ...hero }: TitlePageProps) {
  const s = useStyles(sDefinition);
  const frame = useWindowDimensions();
  const bar = useBarOverArt();
  const { fade, onScroll } = useBarFade(heroHeight(frame) - bar.height);

  return (
    <Box style={s.screen}>
      <Stack.Screen
        options={{ ...titleOnScroll(hero.title, fade), ...(bar.glass ? null : CLEAR_BAR) }}
      />
      <Animated.ScrollView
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
      {bar.glass ? null : <BarGround height={bar.height} fade={fade} />}
    </Box>
  );
}

const CLEAR_BAR: NativeStackNavigationOptions = {
  headerTransparent: true,
  headerStyle: { backgroundColor: 'transparent' },
};

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
});
