import { entryBackdrop, entryId, entryTitle, type HomeEntry, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  Img,
  styles,
  tintGradient,
  useBreakpoint,
  useStyles,
} from '@kromatv/ui/kit';
import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import type { RowEntry } from './row-entry';
import { TURN_EVERY_MS } from './use-hero-pager.hook';

const THUMB_W = 132;
const ROOMY = new Set(['lg', 'tv']);

const sDefinition = styles({
  stops: { row: true, align: 'center', gap: 10 },
  thumb: { w: THUMB_W, aspect: 16 / 9, radius: 'md', overflow: 'hidden', opacity: 0.55 },
  thumbUp: { opacity: 1 },
  bar: { w: 28, h: 4, radius: 'pill', overflow: 'hidden', bg: 'white/25' },
  track: { absolute: true, start: 0, end: 0, bottom: 0, h: 3, bg: 'black/40' },
  fill: { fill: true, bg: 'accent', transformOrigin: 'left' },
});

function TurnFill({ turning }: Readonly<{ turning: boolean }>) {
  const s = useStyles(sDefinition);
  const [run] = useState(() => new Animated.Value(turning ? 0 : 1));

  useEffect(() => {
    if (!turning) {
      return undefined;
    }
    const fill = Animated.timing(run, {
      toValue: 1,
      duration: TURN_EVERY_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    fill.start();
    return () => fill.stop();
  }, [turning, run]);

  return <Animated.View style={[s.fill, { transform: [{ scaleX: run }] }]} />;
}

function StopThumb({ entry, children }: Readonly<{ entry: HomeEntry; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const { client, imageUrl } = useAppPlatform();

  return (
    <>
      <Img
        src={client && imageUrl(entryBackdrop(client, entry, THUMB_W * 2))}
        background={tintGradient(posterColors(entryId(entry)))}
        fill
      />
      <Box style={s.track}>{children}</Box>
    </>
  );
}

interface StopProps {
  entry: HomeEntry;
  up: boolean;
  turning: boolean;
  onSelect: () => void;
}

function Stop({ entry, up, turning, onSelect }: Readonly<StopProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const roomy = ROOMY.has(useBreakpoint());
  const fill = up ? <TurnFill key={String(turning)} turning={turning} /> : null;

  return (
    <Focusable
      role="tab"
      selected={up}
      label={t('content.heroShow', { title: entryTitle(entry) })}
      onPress={onSelect}
      style={roomy ? [s.thumb, up ? s.thumbUp : null] : s.bar}
    >
      {roomy ? <StopThumb entry={entry}>{fill}</StopThumb> : fill}
    </Focusable>
  );
}

interface HeroStripProps {
  entries: readonly RowEntry[];
  page: number;
  turning: boolean;
  onSelect: (page: number) => void;
}

/** The hero's titles to turn to, thumbnails where there is room, the one in view filling as its turn runs out. */
export function HeroStrip({ entries, page, turning, onSelect }: Readonly<HeroStripProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.stops} accessibilityRole="tablist">
      {entries.map(({ entry }, index) => (
        <Stop
          key={entryId(entry)}
          entry={entry}
          up={index === page}
          turning={turning}
          onSelect={() => onSelect(index)}
        />
      ))}
    </Box>
  );
}
