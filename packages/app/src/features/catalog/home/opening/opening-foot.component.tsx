import { entryProgress } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import { ClipSoundButton } from '#app/shared/clips/clip-sound-button.component';
import type { HeroCarouselProps } from '../hero-carousel.component';
import { CONTROL_D, PauseToggle } from '../hero-controls.component';
import { OpeningActions } from './opening-actions.component';
import { OpeningStops } from './opening-stops.component';
import type { useOpeningTurns } from './opening-turns.hook';
import { useStopsLook } from './stops-look.hook';
import type { SlidesSize } from './title-slides.component';

const s = styles({
  actions: { w: '100%', maxW: 440 },
  turns: { row: true, align: 'center', justify: 'flex-end', gap: 10 },
  under: { mt: 8 },
  beside: { flex: true, alignSelf: 'center' },
  pictures: { flex: true, align: 'flex-end' },
});

interface OpeningFootProps extends Pick<HeroCarouselProps, 'entries' | 'resumable'> {
  size: SlidesSize;
  turns: ReturnType<typeof useOpeningTurns>;
}

function OpeningTurns({ entries, size, turns }: Readonly<OpeningFootProps>) {
  const { page, turning, turnTo, paused, toggle, foot, hasClips } = turns;
  const look = useStopsLook(size);
  const beside = look === 'pictures' ? s.pictures : s.beside;
  const several = entries.length > 1;
  if (!several && !hasClips) {
    return null;
  }
  return (
    <Box {...foot} style={[s.turns, size === 'wide' ? beside : s.under]}>
      {several ? (
        <OpeningStops
          entries={entries}
          page={page}
          turning={turning}
          onSelect={turnTo}
          size={size}
        />
      ) : null}
      {hasClips ? <ClipSoundButton variant="glass" diameter={CONTROL_D} /> : null}
      {several ? <PauseToggle paused={paused} onToggle={toggle} /> : null}
    </Box>
  );
}

/** What stays in place while the opening turns: the ways into the title, and what turns it. */
export function OpeningFoot(props: Readonly<OpeningFootProps>) {
  const { entries, resumable, size, turns } = props;
  const row = entries[turns.page];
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
      <OpeningTurns {...props} />
    </>
  );
}
