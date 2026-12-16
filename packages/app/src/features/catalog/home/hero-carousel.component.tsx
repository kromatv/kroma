import type { ContinueItem } from '@kromatv/client/media';
import { entryId, entryProgress } from '@kromatv/core';
import { Box, styles, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { CinematicHero, CinematicSkeleton } from './cinematic-hero.component';
import { BillboardSkeleton, HeroBillboard } from './hero-billboard.component';
import { PauseToggle } from './hero-controls.component';
import { HeroDots } from './hero-dots.component';
import type { RowEntry } from './row-entry';
import { useAutoTurn, useHeroPager, useHold, usePause } from './use-hero-pager.hook';

const PAUSE_D = 28;

const sDefinition = styles({
  pages: { align: 'center' },
  turns: { row: true, center: true, gap: 12, mt: 12 },
});

const PAGER = {
  horizontal: true,
  pagingEnabled: true,
  showsHorizontalScrollIndicator: false,
  scrollEventThrottle: 16,
} as const;

/** `title` names the section and stands in for a note the server did not write. */
export interface HeroCarouselProps {
  entries: readonly RowEntry[];
  title?: string | undefined;
  resumable: readonly ContinueItem[];
}

interface HeroPagesProps extends HeroCarouselProps {
  pager: ReturnType<typeof useHeroPager>;
  hold: ReturnType<typeof useHold>['scroll'];
}

function HeroPages({ entries, title, resumable, pager, hold }: Readonly<HeroPagesProps>) {
  const s = useStyles(sDefinition);
  const { PageGutters } = useAppPlatform();

  return (
    <PageGutters>
      {(gutters) => (
        <ScrollView
          {...PAGER}
          ref={pager.scroller}
          scrollEnabled={entries.length > 1}
          onScroll={pager.follow}
          onMomentumScrollEnd={pager.follow}
          onLayout={pager.measure}
          {...hold}
          contentContainerStyle={s.pages}
        >
          {entries.map(({ entry, note }) => (
            <Box key={entryId(entry)} style={[{ width: pager.width }, gutters]}>
              <HeroBillboard
                entry={entry}
                note={note ?? title}
                progress={entryProgress(entry, resumable)}
              />
            </Box>
          ))}
        </ScrollView>
      )}
    </PageGutters>
  );
}

type LayoutProps = HeroCarouselProps & { inFront: boolean };

function CompactCarousel({ inFront, ...pages }: Readonly<LayoutProps>) {
  const s = useStyles(sDefinition);
  const count = pages.entries.length;
  const pager = useHeroPager(count);
  const hold = useHold();
  const { paused, toggle } = usePause();
  const running = inFront && !hold.held && !paused;
  useAutoTurn({ count, page: pager.page, running, turnTo: pager.turnTo });

  return (
    <Box {...hold.box} accessibilityLabel={pages.title} aria-roledescription="carousel">
      <HeroPages {...pages} pager={pager} hold={hold.scroll} />
      {count > 1 ? (
        <Box style={s.turns}>
          <HeroDots entries={pages.entries} page={pager.page} onSelect={pager.turnTo} />
          <PauseToggle paused={paused} onToggle={toggle} diameter={PAUSE_D} />
        </Box>
      ) : null}
    </Box>
  );
}

const pagedTitles = (entries: readonly RowEntry[]) =>
  entries.map(({ entry }) => entryId(entry)).join(' ');

function HeroLayout(props: Readonly<LayoutProps>) {
  const Layout = useBreakpoint() === 'base' ? CompactCarousel : CinematicHero;
  return <Layout key={pagedTitles(props.entries)} {...props} />;
}

/** The titles the home opens on, turning by themselves: a billboard on a compact page, cinematic on a wider one. */
export function HeroCarousel(props: Readonly<HeroCarouselProps>) {
  const { PageInFront } = useAppPlatform();

  return <PageInFront>{(inFront) => <HeroLayout {...props} inFront={inFront} />}</PageInFront>;
}

/** The hero's frame at the page's width, held while the home is on its way. */
export function HeroSkeleton() {
  return useBreakpoint() === 'base' ? <BillboardSkeleton /> : <CinematicSkeleton />;
}
