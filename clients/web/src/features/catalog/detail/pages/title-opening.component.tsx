import { openingFrame, usePageWidth } from '@kromatv/app';
import { posterColors, sizedImageUrl, titleLengthMs } from '@kromatv/core';
import { useEndsAt, useT } from '@kromatv/ui';
import { Box, classes, Img, PreviewClip, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import { DirectPlayNotice } from '#web/features/catalog/detail/hero/direct-play-notice.component';
import {
  HeroActions,
  type HeroActionsProps,
} from '#web/features/catalog/detail/hero/hero-actions.component';
import { useHeroClip } from '#web/features/catalog/detail/hero/hero-clip.hook';
import { HeroBack, HeroSound } from '#web/features/catalog/detail/hero/hero-corners.component';
import { HeroFacts } from '#web/features/catalog/detail/hero/hero-facts.component';
import { overline } from '#web/features/catalog/detail/hero/hero-lines';
import { HeroTitle } from '#web/features/catalog/detail/hero/hero-title.component';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useBack } from '#web/shared/lib/navigation/use-back.hook';
import { Image, page } from '#web/shared/ui';

const SECTION = { movie: '/movies', show: '/shows' } as const;

const ground = (alpha: number) => `color-mix(in srgb, var(--kroma-bg) ${alpha}%, transparent)`;

const s = styles({
  frame: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
  },
  shade: {
    fill: true,
    backgroundImage: [
      `linear-gradient(0deg, var(--kroma-bg) 0%, ${ground(84)} 26%, ${ground(44)} 48%, transparent 72%)`,
      `linear-gradient(180deg, ${ground(48)} 0, transparent 140px)`,
      `linear-gradient(90deg, ${ground(66)} 0%, transparent 58%)`,
    ].join(', '),
  },
  foot: { position: 'relative', pb: 16 },
  words: { maxW: 760, align: 'flex-start' },
  logo: { w: 280, h: 112, mb: 18, '@md': { w: 440, h: 168 } },
});

function OpeningName({ view: { logo, title, originalTitle } }: Readonly<{ view: TitleView }>) {
  if (!logo) {
    return <HeroTitle title={title} originalTitle={originalTitle} />;
  }
  return (
    <h1 aria-label={title}>
      <Img src={logo} fit="contain" position="left bottom" style={s.logo} />
    </h1>
  );
}

function EndsAt({ view }: Readonly<{ view: TitleView }>) {
  const t = useT();
  const time = useEndsAt(view.playable ? titleLengthMs(view.playable) : 0);
  return view.kind === 'movie' && view.playable && time ? (
    <Text variant="label" color="white/86" mt={14} onArt>
      {t('content.endsAt', { time })}
    </Text>
  ) : null;
}

interface OpeningArtProps {
  view: TitleView;
  /** Lies on the picture, under its shade. */
  children: ReactNode;
}

function OpeningArt({ view: { backdrop, localId, title }, children }: Readonly<OpeningArtProps>) {
  const { width } = useWindowDimensions();
  const colors = posterColors(localId ?? title).join(', ');
  return (
    <>
      <Image
        src={sizedImageUrl(backdrop, width)}
        fit="cover"
        background={`linear-gradient(135deg, ${colors})`}
        fill
        priority
      />
      {children}
      <Box style={s.shade} />
    </>
  );
}

function OpeningWords(props: HeroActionsProps) {
  const t = useT();
  const { view } = props;
  const held = heldTitle(view);
  return (
    <Box style={s.words}>
      <OpeningName view={view} />
      <Text variant="label" color="white/86" mb={10} onArt>
        {overline(t, view)}
      </Text>
      <HeroFacts view={view} />
      <HeroActions {...props} />
      <EndsAt view={view} />
      {held ? <DirectPlayNotice item={held.playable} /> : null}
    </Box>
  );
}

/** The top of a title's page: its picture from edge to edge, and at its foot the title, its facts
 *  and what can be done with it. */
export function TitleOpening(props: HeroActionsProps) {
  const { view } = props;
  const back = useBack(SECTION[view.kind]);
  const { clip, clipShown } = useHeroClip(view);
  const { height } = openingFrame({
    pageWidth: usePageWidth(),
    windowHeight: useWindowDimensions().height,
  });
  return (
    <div className={classes(s.frame)} style={{ minHeight: height }}>
      <OpeningArt view={view}>
        <PreviewClip {...clip} />
      </OpeningArt>
      <HeroBack onBack={back} />
      <HeroSound themeUrl={view.themeUrl} clipShown={clipShown} />
      <div className={classes(page.gutter, s.foot)}>
        <OpeningWords {...props} />
      </div>
    </div>
  );
}
