import { BackButton, Box, Img, styles, Text, useDirection, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { heroHeight } from '#mobile/lib/hero-height';
import { heroTitle } from '#mobile/lib/hero-title';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { goBack } from '#mobile/lib/nav';
import { spacing, type } from '#mobile/lib/theme';
import { ArtBackdrop } from './art-backdrop.component';
import { ArtFade } from './art-fade.component';

const COPY_MAX = 640;
const FADE_LEAD = 120;
const TITLE_LEADING = 1.1;

export interface DetailHeroProps {
  art: string | null;
  seed: string;
  title: string;
  logo?: string | null;
  context?: string;
  meta?: ReactNode;
  scrollY?: SharedValue<number>;
}

function HeroBack() {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const gutters = useGutters();

  return (
    <Box style={[s.back, { top: insets.top + 6, left: gutters.left }]}>
      <BackButton
        diameter={40}
        hitSlop={12}
        label={t('common.back')}
        onPress={() => goBack(router)}
      />
    </Box>
  );
}

function useCopyColumn(): number {
  const { width } = useWindowDimensions();
  const gutters = useGutters();
  return Math.min(width - gutters.left - gutters.right, COPY_MAX);
}

function HeroTitleText({ title }: Readonly<{ title: string }>) {
  const s = useStyles(sDefinition);
  const set = heroTitle(title, useCopyColumn());
  const size = { fontSize: set.size, lineHeight: Math.round(set.size * TITLE_LEADING) };

  return (
    <Text lines={2} accessibilityRole="header" style={[s.title, size]}>
      {set.text}
    </Text>
  );
}

function HeroLogo({
  title,
  logo,
  onError,
}: Readonly<{ title: string; logo: string; onError: () => void }>) {
  const s = useStyles(sDefinition);
  const rtl = useDirection() === 'rtl';

  return (
    <Box style={s.logo} accessible accessibilityRole="header" accessibilityLabel={title}>
      <Img
        src={logo}
        fit="contain"
        position={rtl ? 'right bottom' : 'left bottom'}
        fill
        onError={onError}
      />
    </Box>
  );
}

function HeroName({ title, logo }: Readonly<{ title: string; logo?: string | null }>) {
  const [failed, setFailed] = useState<string | null>(null);
  if (logo && logo !== failed) {
    return <HeroLogo title={title} logo={logo} onError={() => setFailed(logo)} />;
  }
  return <HeroTitleText title={title} />;
}

function HeroCopy({
  title,
  logo,
  context,
  meta,
}: Readonly<Pick<DetailHeroProps, 'title' | 'logo' | 'context' | 'meta'>>) {
  const s = useStyles(sDefinition);
  const gutters = useGutters();
  const column = { maxWidth: COPY_MAX + gutters.left + gutters.right };

  return (
    <Box style={[s.copy, gutters.style, column]}>
      {context ? (
        <Text lines={1} style={s.context}>
          {context}
        </Text>
      ) : null}
      <HeroName title={title} logo={logo} />
      {meta}
    </Box>
  );
}

/** A title page's artwork, from under the status bar down to the page ground it
 *  fades into, with the title (its logo where the provider has one), `context`
 *  over it and `meta` under it standing on the fade. Given `scrollY`, the artwork
 *  stretches elastically on pull-down. */
export function DetailHero({ art, seed, scrollY, ...copy }: Readonly<DetailHeroProps>) {
  const s = useStyles(sDefinition);
  const height = heroHeight(useWindowDimensions());

  return (
    <Box style={{ height }}>
      <ArtBackdrop art={art} seed={seed} stretch={scrollY ? { scrollY, height } : undefined} />
      <HeroBack />
      <ArtFade lead={FADE_LEAD} style={s.fade}>
        <HeroCopy {...copy} />
      </ArtFade>
    </Box>
  );
}

const sDefinition = styles({
  back: { absolute: true, z: 2 },
  fade: { absolute: true, start: 0, end: 0, bottom: 0 },
  copy: { gap: 8, pb: spacing.sm },
  context: { ...type.caption, color: 'accentText', fontWeight: '700' },
  title: {
    ...type.display,
    textShadowColor: 'bg/85',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 10,
  },
  logo: { w: '78%', maxW: 360, h: { base: 84, md: 112 } },
});
