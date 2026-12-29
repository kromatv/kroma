import { entryId, entryProgress } from '@kromatv/core';
import {
  Box,
  Slideshow,
  styles,
  type Theme,
  useBreakpoint,
  useLineKeys,
  useTheme,
  Veil,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { type StyleProp, useWindowDimensions, type ViewStyle } from 'react-native';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { arrowStep } from '#app/shared/layout/pager';
import { themeRamp } from '#app/shared/look/theme-ramp';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import type { HeroCarouselProps } from '../hero-carousel.component';
import { PauseToggle } from '../hero-controls.component';
import { type RowEntry, titleTarget } from '../row-entry';
import { useAutoTurn, useHold, usePause, useTurns } from '../use-hero-pager.hook';
import { OpeningActions } from './opening-actions.component';
import { openingFrame } from './opening-frame';
import { OpeningPicture } from './opening-picture.component';
import { OpeningStops } from './opening-stops.component';
import { OpeningWords } from './opening-words.component';

const s = styles({
  narrow: { pb: 148, justify: 'flex-end' },
  wide: { pb: 178, justify: 'flex-end' },
  foot: { absolute: true, start: 0, end: 0 },
  footNarrow: { bottom: 8 },
  footWide: { bottom: 64, row: true, align: 'flex-end', justify: 'space-between', gap: 32 },
  actions: { w: '100%', maxW: 440 },
  turns: { row: true, align: 'center', gap: 10 },
  turnsWide: { flex: true, align: 'flex-end' },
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

function useOpeningTurns({ entries: { length: count }, inFront }: Readonly<OpeningProps>) {
  const { page, turnTo, turnBy } = useTurns(count);
  const { held, box, scroll } = useHold();
  const { paused, toggle } = usePause();
  const keys = useLineKeys();
  const turning = useAutoTurn({ count, page, running: inFront && !held && !paused, turnTo });
  const onKeyDown = (event: Readonly<{ nativeEvent: { key: string } }>) =>
    turnBy(arrowStep(event.nativeEvent.key, keys));
  const { onTouchStart, onTouchEnd, onTouchCancel } = scroll;
  return {
    page,
    turnTo,
    turning,
    paused,
    toggle,
    foot: box,
    stage: { onKeyDown, onTouchStart, onTouchEnd, onTouchCancel },
  };
}

interface OpeningFootProps extends OpeningProps {
  size: Size;
  turns: ReturnType<typeof useOpeningTurns>;
}

function OpeningFoot({ entries, resumable, size, turns }: Readonly<OpeningFootProps>) {
  const { page, turning, turnTo, paused, toggle, foot } = turns;
  const row = entries[page];
  if (!row) {
    return null;
  }
  return (
    <>
      <OpeningActions
        entry={row.entry}
        progress={entryProgress(row.entry, resumable)}
        style={size === 'narrow' ? s.actions : null}
      />
      {entries.length > 1 ? (
        <Box {...foot} style={[s.turns, size === 'wide' ? s.turnsWide : null]}>
          <OpeningStops
            entries={entries}
            page={page}
            turning={turning}
            onSelect={turnTo}
            size={size}
          />
          <PauseToggle paused={paused} onToggle={toggle} />
        </Box>
      ) : null}
    </>
  );
}

interface OpeningSlidesProps extends Pick<HeroCarouselProps, 'entries' | 'title'> {
  page: number;
  size: Size;
  /** Where the words stand on the picture. */
  words: StyleProp<ViewStyle>;
}

function OpeningSlides({ entries, title, page, size, words }: Readonly<OpeningSlidesProps>) {
  const { openTitle } = useAppPlatform();
  const theme = useTheme();
  const shown = entries[page];
  const of = (index: number, draw: (row: RowEntry) => ReactNode) => {
    const row = entries[index];
    return row ? draw(row) : null;
  };

  return (
    <>
      <Slideshow.Pictures onPress={() => shown && openTitle(titleTarget(shown.entry))}>
        {(index) => of(index, ({ entry }) => <OpeningPicture entry={entry} />)}
      </Slideshow.Pictures>
      <Veil ramp={SHADES[size](theme)} />
      <Slideshow.Words style={[s[size], words]}>
        {(index) =>
          of(index, ({ entry, note }) => (
            <OpeningWords entry={entry} note={note ?? title} size={size} />
          ))
        }
      </Slideshow.Words>
    </>
  );
}

function Opening(props: Readonly<OpeningProps>) {
  const { entries, title } = props;
  const { PageGutters } = useAppPlatform();
  const { size, frame, inset } = useOpeningBox();
  const turns = useOpeningTurns(props);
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
          role="group"
          aria-roledescription="carousel"
          style={frame}
        >
          <OpeningSlides {...props} page={page} size={size} words={[inset, gutters]} />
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
