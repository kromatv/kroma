import { posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, classes, styles, useStyles } from '@kromatv/ui/kit';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import {
  HERO_TEXT_END,
  HeroBackdrop,
  PHONE_COPY_TOP,
} from '#web/features/catalog/detail/hero-backdrop.component';
import type { HeroActionsProps } from '#web/features/catalog/detail/hero/hero-actions.component';
import { HeroCopy } from '#web/features/catalog/detail/hero/hero-copy.component';
import { HeroBack, HeroTheme } from '#web/features/catalog/detail/hero/hero-corners.component';
import { HeroFields } from '#web/features/catalog/detail/hero/hero-fields.component';
import { HeroPoster } from '#web/features/catalog/detail/hero/hero-poster.component';
import { audioString, subString } from '#web/features/catalog/detail/media-labels';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useBack } from '#web/shared/lib/navigation/use-back.hook';
import { page } from '#web/shared/ui';

const sDefinition = styles({ frame: { position: 'relative', minHeight: '62vh' } });

const SECTION = { movie: '/movies', show: '/shows' } as const;
const COLUMN_GAP = { base: 24, md: 40 } as const;
const COPY_TOP = { base: PHONE_COPY_TOP, md: 90 } as const;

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
  const s = useStyles(sDefinition);
  const pageScoped = useStyles(page);
  const artId = artIdOf(view);
  const back = useBack(heldTitle(view) ? SECTION[view.kind] : '/search');
  return (
    <div className={classes(s.frame)}>
      <HeroBackdrop
        backdrop={view.backdrop}
        gradient={`linear-gradient(135deg, ${posterColors(artId).join(', ')})`}
      />
      <HeroBack onBack={back} />
      <HeroTheme url={view.themeUrl} />
      <div className={classes(pageScoped.gutter)}>
        <Box row wrap align="flex-start" gap={COLUMN_GAP} pb={26} pt={COPY_TOP}>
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
