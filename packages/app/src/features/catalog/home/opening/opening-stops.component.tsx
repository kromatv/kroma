import { entryBackdrop, entryId, entryTitle, type HomeEntry, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, FocusRing, Img, styles, tintGradient } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import type { RowEntry } from '../row-entry';
import { TurnFill } from '../turn-fill.component';

const THUMB_W = 112;
const FINGER = 44;

const s = styles({
  bars: { row: true, grow: 1, gap: 6 },
  thumbs: { row: true, flex: true, justify: 'flex-end', gap: 14 },
  bar: { flex: true, h: FINGER, justify: 'center' },
  thumb: { flex: true, maxW: THUMB_W, gap: 12 },
  art: { w: '100%', aspect: 16 / 9, radius: 'lg', overflow: 'hidden', opacity: 0.6 },
  up: { opacity: 1 },
  track: { w: '100%', h: 3, radius: 'pill', overflow: 'hidden', bg: 'white/30' },
});

interface StopFaceProps {
  entry: HomeEntry;
  up: boolean;
}

function StopArt({ entry, up }: Readonly<StopFaceProps>) {
  const { client, imageUrl } = useAppPlatform();

  return (
    <FocusRing style={[s.art, up ? s.up : null]}>
      <Img
        src={client && imageUrl(entryBackdrop(client, entry, THUMB_W * 2))}
        background={tintGradient(posterColors(entryId(entry)))}
        fill
      />
    </FocusRing>
  );
}

interface StopProps extends StopFaceProps {
  turning: boolean;
  size: 'narrow' | 'wide';
  onPress: () => void;
}

function Stop({ entry, up, turning, size, onPress }: Readonly<StopProps>) {
  const t = useT();
  const wide = size === 'wide';

  return (
    <Focusable
      role="tab"
      selected={up}
      label={t('content.heroShow', { title: entryTitle(entry) })}
      onPress={onPress}
      style={wide ? s.thumb : s.bar}
    >
      {wide ? <StopArt entry={entry} up={up} /> : null}
      <Box style={s.track}>
        {up ? <TurnFill key={String(turning)} turning={turning} tone="white" /> : null}
      </Box>
    </Focusable>
  );
}

interface OpeningStopsProps extends Pick<StopProps, 'turning' | 'size'> {
  entries: readonly RowEntry[];
  page: number;
  onSelect: (page: number) => void;
}

/** The titles to turn to: a bar for each, under a small picture where there is room, the one in view filling up. */
export function OpeningStops({ entries, page, onSelect, ...stop }: Readonly<OpeningStopsProps>) {
  return (
    <Box style={stop.size === 'wide' ? s.thumbs : s.bars} accessibilityRole="tablist">
      {entries.map(({ entry }, index) => (
        <Stop
          key={entryId(entry)}
          {...stop}
          entry={entry}
          up={index === page}
          onPress={() => onSelect(index)}
        />
      ))}
    </Box>
  );
}
