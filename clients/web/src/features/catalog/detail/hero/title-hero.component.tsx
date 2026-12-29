import { posterColors } from '@kromatv/core';
import { previewedTitle, usePreviewClip, useT } from '@kromatv/ui';
import { Box, classes, PreviewClip, styles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import {
  HERO_TEXT_END,
  HeroBackdrop,
  PHONE_COPY_TOP,
} from '#web/features/catalog/detail/hero-backdrop.component';
import type { HeroActionsProps } from '#web/features/catalog/detail/hero/hero-actions.component';
import { HeroCopy } from '#web/features/catalog/detail/hero/hero-copy.component';
import { HeroBack, HeroSound } from '#web/features/catalog/detail/hero/hero-corners.component';
import { HeroFields } from '#web/features/catalog/detail/hero/hero-fields.component';
import { HeroPoster } from '#web/features/catalog/detail/hero/hero-poster.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { audioString, subString } from '#web/features/catalog/detail/media-labels';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useBack } from '#web/shared/lib/navigation/use-back.hook';
import { page } from '#web/shared/ui';

const s = styles({
  frame: { position: 'relative', minHeight: '62vh' },
  columns: {
    row: true,
    wrap: true,
    align: 'flex-start',
    gap: 24,
    pb: 26,
    pt: PHONE_COPY_TOP,
    '@md': { gap: 40, pt: 90 },
  },
});

const SECTION = { movie: '/movies', show: '/shows' } as const;

const artIdOf = ({ localId, tmdbId, title }: TitleView) => localId ?? String(tmdbId ?? title);

function TitleFields({ view }: Readonly<{ view: TitleView }>) {
  const t = useT();
  const held = heldTitle(view);
  return (
    <HeroFields
      audio={held ? audioString(t, held.playable) : undefined}
      subtitles={held ? subString(t, held.playable) : undefined}
      studios={view.studios}
      countries={view.countries}
      originalLanguage={view.originalLanguage}
      tags={view.tags}
    />
  );
}

/** The top of a title's page: its artwork from edge to edge, and over it the
 * poster, what the title is and what can be done with it. */
export function TitleHero(props: HeroActionsProps) {
  const { view } = props;
  const artId = artIdOf(view);
  const held = heldTitle(view);
  const back = useBack(held ? SECTION[view.kind] : '/search');
  const clip = usePreviewClip(useWebRuntime().client, held && previewedTitle(held.playable));
  const [clipShown, setClipShown] = useState(false);
  return (
    <div className={classes(s.frame)}>
      <HeroBackdrop
        backdrop={view.backdrop}
        gradient={`linear-gradient(135deg, ${posterColors(artId).join(', ')})`}
      >
        <PreviewClip {...clip} onShow={setClipShown} />
      </HeroBackdrop>
      <HeroBack onBack={back} />
      <HeroSound themeUrl={view.themeUrl} clipShown={clipShown} />
      <div className={classes(page.gutter)}>
        <Box style={s.columns}>
          <HeroPoster artId={artId} poster={view.poster} />
          <HeroCopy {...props} />
        </Box>
        <Box maxW={HERO_TEXT_END} pb={36}>
          <TitleFields view={view} />
        </Box>
      </div>
    </div>
  );
}
