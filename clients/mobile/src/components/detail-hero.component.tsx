import type { PreviewedTitle } from '@kromatv/ui';
import { Box, Img, styles, Text, useDirection, useTypeScale } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { heroHeight } from '#mobile/lib/hero-height';
import { HERO_TITLE_SMALLEST, heroTitle } from '#mobile/lib/hero-title';
import { useGutters } from '#mobile/lib/layout';
import { useScrolledPast } from '#mobile/lib/scrolled-past.hook';
import { spacing, type } from '#mobile/lib/theme';
import { ArtBackdrop } from './art-backdrop.component';
import { ArtFade } from './art-fade.component';
import { HeroClip, HeroSound, SOUND_ROOM } from './hero-clip.component';

const COPY_MAX = 640;
const FADE_LEAD = 120;
const TITLE_LEADING = 1.23;

export interface DetailHeroProps {
  art: string | null;
  seed: string;
  title: string;
  logo?: string | null;
  context?: string;
  meta?: ReactNode;
  clip?: PreviewedTitle | null;
  scrollY?: SharedValue<number>;
}

function useCopyColumn(): number {
  const { width } = useWindowDimensions();
  const gutters = useGutters();
  return Math.min(width - gutters.left - gutters.right, COPY_MAX);
}

function HeroTitleText({ title }: Readonly<{ title: string }>) {
  const set = heroTitle(title, useCopyColumn() / useTypeScale('body', HERO_TITLE_SMALLEST));
  const size = { fontSize: set.size, lineHeight: Math.round(set.size * TITLE_LEADING) };

  return (
    <Text lines={2} accessibilityRole="header" style={[s.title, size]} onArt>
      {set.text}
    </Text>
  );
}

function HeroLogo({
  title,
  logo,
  onError,
}: Readonly<{ title: string; logo: string; onError: () => void }>) {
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
 *  over it and `meta` under it standing on the fade. `clip` plays over the
 *  artwork, with the button of its sound, and holds while it is out of sight.
 *  Given `scrollY`, the artwork stretches elastically on pull-down. */
export function DetailHero({
  art,
  seed,
  scrollY,
  clip = null,
  ...copy
}: Readonly<DetailHeroProps>) {
  const height = heroHeight(useWindowDimensions());
  const away = useScrolledPast(scrollY, height / 2);
  const [playing, setPlaying] = useState(false);

  return (
    <Box style={{ height }}>
      <ArtBackdrop art={art} seed={seed} stretch={scrollY ? { scrollY, height } : undefined}>
        <HeroClip title={clip} away={away} onShow={setPlaying} />
      </ArtBackdrop>
      <ArtFade lead={playing ? FADE_LEAD - SOUND_ROOM : FADE_LEAD} style={s.fade}>
        {playing ? <HeroSound /> : null}
        <HeroCopy {...copy} />
      </ArtFade>
    </Box>
  );
}

const s = styles({
  fade: { absolute: true, start: 0, end: 0, bottom: 0 },
  copy: { gap: 8, pb: spacing.sm },
  context: { ...type.caption, color: 'accentText', fontWeight: '700' },
  title: { ...type.display },
  logo: { w: '78%', maxW: 360, h: 84, '@md': { h: 112 } },
});
