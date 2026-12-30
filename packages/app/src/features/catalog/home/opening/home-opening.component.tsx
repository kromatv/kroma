import { entryId, type HomeEntry } from '@kromatv/core';
import { useBreakpoint, useTheme } from '@kromatv/ui/kit';
import { useWindowDimensions } from 'react-native';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { headShade } from '#app/shared/look/head-shade';
import { themeRamp } from '#app/shared/look/theme-ramp';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import type { HeroCarouselProps } from '../hero-carousel.component';
import type { RowEntry } from '../row-entry';
import { TitleClip } from '../title-clip.component';
import { openingFrame } from './opening-frame';
import { OpeningFoot } from './opening-foot.component';
import { useOpeningTurns } from './opening-turns.hook';
import { type SlidesSize, TitleSlides } from './title-slides.component';

const footRamp = themeRamp((bg) => [
  `linear-gradient(0deg, ${bg('bg')} 0%, ${bg('bg/84')} 24%, ${bg('bg/48')} 46%, ${bg('bg/0')} 68%)`,
]);

const startRamp = themeRamp((bg) => [
  `linear-gradient(90deg, ${bg('bg/62')} 0%, ${bg('bg/0')} 52%)`,
]);

const bareTop = themeRamp((bg) => [
  `linear-gradient(180deg, ${bg('bg/56')} 0, ${bg('bg/0')} 150px)`,
]);

const SHADES = { narrow: [footRamp], wide: [footRamp, startRamp] };

export interface HomeOpeningProps extends HeroCarouselProps {
  /** How far down a bar of the page stands over the pictures, which are shaded under it. */
  head?: number;
}

type OpeningProps = HomeOpeningProps & { inFront: boolean };

function useShade(size: SlidesSize, head?: number): string {
  const theme = useTheme();
  const top = head === undefined ? bareTop : headShade(head);
  return [...SHADES[size], top].map((ramp) => ramp(theme)).join(', ');
}

function useOpeningBox() {
  const { pagePadding } = useAppPlatform();
  const side = pagePadding.side[useBreakpoint()];
  const { wide, height } = openingFrame({
    pageWidth: usePageWidth(),
    windowHeight: useWindowDimensions().height,
  });
  const size: SlidesSize = wide ? 'wide' : 'narrow';
  return {
    size,
    frame: { height, marginHorizontal: -side, marginTop: -pagePadding.top },
    inset: { paddingHorizontal: side },
  };
}

function Opening(props: Readonly<OpeningProps>) {
  const { entries, title, inFront, head } = props;
  const { PageGutters } = useAppPlatform();
  const { size, frame, inset } = useOpeningBox();
  const shade = useShade(size, head);
  const turns = useOpeningTurns({ count: entries.length, inFront });
  const renderClip = (entry: HomeEntry, index: number) => (
    <TitleClip entry={entry} up={inFront && index === turns.page} {...turns.clip} />
  );

  return (
    <PageGutters>
      {(gutters) => (
        <TitleSlides
          {...turns.stage}
          entries={entries}
          title={title}
          reason={title}
          page={turns.page}
          onPageChange={turns.turnTo}
          size={size}
          inset={[inset, gutters]}
          shade={shade}
          style={frame}
          renderClip={renderClip}
          foot={<OpeningFoot {...props} size={size} turns={turns} />}
        />
      )}
    </PageGutters>
  );
}

const pagedTitles = (entries: readonly RowEntry[]) =>
  entries.map(({ entry }) => entryId(entry)).join(' ');

/** The titles the home opens on, a full page of pictures that turn into one another. */
export function HomeOpening(props: Readonly<HomeOpeningProps>) {
  const { PageInFront } = useAppPlatform();

  return (
    <PageInFront>
      {(inFront) => <Opening key={pagedTitles(props.entries)} {...props} inFront={inFront} />}
    </PageInFront>
  );
}
