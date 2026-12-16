import { entryBackdrop, entryId, entryProgress, type HomeEntry, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  type BoxProps,
  color,
  Img,
  Skeleton,
  styles,
  type Theme,
  tintGradient,
  useBreakpoint,
  useLineKeys,
  useStyles,
  useTheme,
  Veil,
} from '@kromatv/ui/kit';
import { cinematicFrame } from '#app/shared/layout/cinematic-frame';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { arrowStep } from '#app/shared/layout/pager';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { CinematicCopy } from './cinematic-copy.component';
import { PauseToggle, TurnButtons } from './hero-controls.component';
import type { HeroCarouselProps } from './hero-carousel.component';
import { HeroStrip } from './hero-strip.component';
import type { RowEntry } from './row-entry';
import { useAutoTurn, useHold, usePause, useTurns } from './use-hero-pager.hook';

const BACKDROP_W = 1600;

const sDefinition = styles({
  stage: { justify: 'flex-end', overflow: 'hidden', mb: 8, pb: 28 },
  foot: { row: true, align: 'center', gap: 10, mt: 28 },
  spacer: { grow: 1 },
});

function scrimRamp(theme: Theme): string {
  const bg = (token: string) => color(token, theme);
  return [
    `linear-gradient(90deg, ${bg('bg')} 2%, ${bg('bg/62')} 30%, ${bg('bg/18')} 54%, ${bg('bg/0')} 72%)`,
    `linear-gradient(0deg, ${bg('bg')} 0%, ${bg('bg/55')} 20%, ${bg('bg/0')} 52%)`,
  ].join(', ');
}

function useStageFrame() {
  const { pagePadding } = useAppPlatform();
  const side = pagePadding.side[useBreakpoint()];
  return cinematicFrame({ pageWidth: usePageWidth(), side, top: pagePadding.top });
}

function Stage({ children, ...box }: Readonly<BoxProps>) {
  const s = useStyles(sDefinition);
  const frame = useStageFrame();
  const { PageGutters } = useAppPlatform();

  return (
    <PageGutters>
      {(gutters) => (
        <Box {...box} style={[s.stage, frame, gutters]}>
          {children}
        </Box>
      )}
    </PageGutters>
  );
}

function StageArt({ entry }: Readonly<{ entry: HomeEntry }>) {
  const { client, imageUrl } = useAppPlatform();

  return (
    <>
      <Img
        src={client && imageUrl(entryBackdrop(client, entry, BACKDROP_W))}
        background={tintGradient(posterColors(entryId(entry)))}
        position="50% 20%"
        priority
        layered
        opaque
        fill
      />
      <Veil ramp={scrimRamp(useTheme())} />
    </>
  );
}

interface StageFootProps {
  entries: readonly RowEntry[];
  turns: ReturnType<typeof useCinematicTurns>;
}

function StageFoot({ entries, turns }: Readonly<StageFootProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.foot}>
      <HeroStrip
        entries={entries}
        page={turns.page}
        turning={turns.turning}
        onSelect={turns.turnTo}
      />
      <Box style={s.spacer} />
      <PauseToggle paused={turns.paused} onToggle={turns.togglePause} />
      <TurnButtons onTurn={turns.turnBy} />
    </Box>
  );
}

interface TurnsInput {
  count: number;
  inFront: boolean;
}

function useCinematicTurns({ count, inFront }: Readonly<TurnsInput>) {
  const { page, turnTo, turnBy } = useTurns(count);
  const hold = useHold();
  const { paused, toggle } = usePause();
  const keys = useLineKeys();
  const turning = useAutoTurn({ count, page, running: inFront && !hold.held && !paused, turnTo });
  const onKeyDown = (event: Readonly<{ nativeEvent: { key: string } }>) =>
    turnBy(arrowStep(event.nativeEvent.key, keys));
  const stage = { ...hold.box, onKeyDown };
  return { page, turnTo, turnBy, turning, paused, togglePause: toggle, stage };
}

/** What the cinematic hero is handed: the hero's titles, and whether its page is in front. */
export interface CinematicHeroProps extends HeroCarouselProps {
  inFront: boolean;
}

/** The hero across a wide page: one title over its backdrop, a strip of titles, a pause, and the arrow keys. */
export function CinematicHero({
  entries,
  title,
  resumable,
  inFront,
}: Readonly<CinematicHeroProps>) {
  const t = useT();
  const turns = useCinematicTurns({ count: entries.length, inFront });
  const row = entries[turns.page];
  if (!row) {
    return null;
  }

  return (
    <Stage {...turns.stage} accessibilityLabel={title} aria-roledescription="carousel">
      <StageArt entry={row.entry} />
      <CinematicCopy
        key={entryId(row.entry)}
        entry={row.entry}
        note={row.note ?? title}
        progress={entryProgress(row.entry, resumable)}
        position={t('content.heroPosition', { current: turns.page + 1, total: entries.length })}
      />
      {entries.length > 1 ? <StageFoot entries={entries} turns={turns} /> : null}
    </Stage>
  );
}

/** The cinematic hero's frame, held while the home is on its way. */
export function CinematicSkeleton() {
  return (
    <Stage aria-hidden>
      <Box fill>
        <Skeleton w="100%" h="100%" radius={0} />
      </Box>
    </Stage>
  );
}
