import { entryId } from '@kromatv/core';
import { Box, Slideshow, styles, type Theme, useBreakpoint, useTheme, Veil } from '@kromatv/ui/kit';
import { type StyleProp, useWindowDimensions, type ViewStyle } from 'react-native';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { themeRamp } from '#app/shared/look/theme-ramp';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import type { HeroCarouselProps } from '../hero-carousel.component';
import { type RowEntry, titleTarget } from '../row-entry';
import { TitleClip } from '../title-clip.component';
import { openingFrame } from './opening-frame';
import { OpeningFoot } from './opening-foot.component';
import { OpeningPicture } from './opening-picture.component';
import { useOpeningTurns } from './opening-turns.hook';
import { OpeningWords } from './opening-words.component';

const s = styles({
  narrow: { pb: 148, justify: 'flex-end' },
  wide: { pb: 178, justify: 'flex-end' },
  foot: { absolute: true, start: 0, end: 0 },
  footNarrow: { bottom: 8 },
  footWide: { bottom: 64, row: true, align: 'flex-end', justify: 'space-between', gap: 32 },
});

type Size = 'narrow' | 'wide';

const footRamp = themeRamp((bg) => [
  `linear-gradient(0deg, ${bg('bg')} 0%, ${bg('bg/84')} 24%, ${bg('bg/38')} 46%, ${bg('bg/0')} 68%)`,
  `linear-gradient(180deg, ${bg('bg/56')} 0, ${bg('bg/0')} 150px)`,
]);

const startRamp = themeRamp((bg) => [
  `linear-gradient(90deg, ${bg('bg/62')} 0%, ${bg('bg/0')} 52%)`,
]);

const SHADES = {
  narrow: footRamp,
  wide: (theme: Theme) => `${footRamp(theme)}, ${startRamp(theme)}`,
};

type OpeningProps = HeroCarouselProps & { inFront: boolean };

function useOpeningBox() {
  const { pagePadding } = useAppPlatform();
  const side = pagePadding.side[useBreakpoint()];
  const { wide, height } = openingFrame({
    pageWidth: usePageWidth(),
    windowHeight: useWindowDimensions().height,
  });
  const size: Size = wide ? 'wide' : 'narrow';
  return {
    size,
    frame: { height, marginHorizontal: -side, marginTop: -pagePadding.top },
    inset: { paddingHorizontal: side },
  };
}

interface OpeningSlidesProps extends OpeningProps {
  size: Size;
  turns: Pick<ReturnType<typeof useOpeningTurns>, 'page' | 'clip'>;
  /** Where the words stand on the picture. */
  words: StyleProp<ViewStyle>;
}

function OpeningPictures({ entries, inFront, turns }: Readonly<Omit<OpeningSlidesProps, 'words'>>) {
  const { openTitle } = useAppPlatform();
  const { page, clip } = turns;
  const shown = entries[page];

  return (
    <Slideshow.Pictures onPress={() => shown && openTitle(titleTarget(shown.entry))}>
      {(index) => {
        const entry = entries[index]?.entry;
        return entry ? (
          <>
            <OpeningPicture entry={entry} />
            <TitleClip entry={entry} up={inFront && index === page} {...clip} />
          </>
        ) : null;
      }}
    </Slideshow.Pictures>
  );
}

function OpeningSlides({ words, ...props }: Readonly<OpeningSlidesProps>) {
  const { entries, title, size } = props;
  const theme = useTheme();

  return (
    <>
      <OpeningPictures {...props} />
      <Veil ramp={SHADES[size](theme)} />
      <Slideshow.Words style={[s[size], words]}>
        {(index) => {
          const row = entries[index];
          return row ? (
            <OpeningWords entry={row.entry} note={row.note ?? title} size={size} />
          ) : null;
        }}
      </Slideshow.Words>
    </>
  );
}

function Opening(props: Readonly<OpeningProps>) {
  const { entries, title, inFront } = props;
  const { PageGutters } = useAppPlatform();
  const { size, frame, inset } = useOpeningBox();
  const turns = useOpeningTurns({ count: entries.length, inFront });
  const { page, turnTo } = turns;
  const foot = [s.foot, size === 'wide' ? s.footWide : s.footNarrow, inset];

  return (
    <PageGutters>
      {(gutters) => (
        <Slideshow.Root
          {...turns.stage}
          count={entries.length}
          page={page}
          onPageChange={turnTo}
          accessibilityLabel={title}
          aria-roledescription="carousel"
          style={frame}
        >
          <OpeningSlides {...props} turns={turns} size={size} words={[inset, gutters]} />
          <Box style={[foot, gutters]} pointerEvents="box-none">
            <OpeningFoot {...props} size={size} turns={turns} />
          </Box>
        </Slideshow.Root>
      )}
    </PageGutters>
  );
}

const pagedTitles = (entries: readonly RowEntry[]) =>
  entries.map(({ entry }) => entryId(entry)).join(' ');

/** The titles the home opens on, a full page of pictures that turn into one another. */
export function HomeOpening(props: Readonly<HeroCarouselProps>) {
  const { PageInFront } = useAppPlatform();

  return (
    <PageInFront>
      {(inFront) => <Opening key={pagedTitles(props.entries)} {...props} inFront={inFront} />}
    </PageInFront>
  );
}
