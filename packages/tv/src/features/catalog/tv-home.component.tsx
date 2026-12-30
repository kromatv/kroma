import type { HomeEntry } from '@kromatv/core';
import { useFlag } from '@kromatv/core/react';
import {
  Box,
  FocusScroll,
  FocusSlot,
  type NodeHandle,
  ScrollMask,
  styles,
  TopFade,
  useFocusNav,
  useGrowingCount,
} from '@kromatv/ui/kit';
import { type ReactNode, useCallback, useDeferredValue, useEffect, useMemo } from 'react';
import { useConnection } from '#tv/shared/providers/connection';
import { useContinue } from '#tv/shared/providers/continue';
import { useMyList } from '#tv/shared/providers/mylist.component';
import { useRecommend } from '#tv/shared/providers/recommend';
import { useWatched } from '#tv/shared/providers/watched.component';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useTopFirst } from '#tv/shared/navigation/top-first.hook';
import { useRootBack } from '#tv/shared/navigation/use-root-back.hook';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import { ContinueTitles } from '#tv/features/catalog/home/continue-titles.component';
import { Hero } from '#tv/features/catalog/home/hero.component';
import { heroSlides } from '#tv/features/catalog/home/hero-slides';
import { HomeOpening } from '#tv/features/catalog/home/opening/home-opening.component';
import { HomeSection } from '#tv/features/catalog/home/home-section.component';
import { RoomsRail } from '#tv/features/catalog/home/rooms-rail.component';
import { FOCUS_REST } from '#tv/features/catalog/screen-style';
import { useTitleMenu } from '#tv/features/catalog/title-menu.hook';

const FIRST_ROWS = 3;

const NAV_BOTTOM = 116;

const CALM_MS = 1500;

const s = styles({
  pageScroll: { flex: true, minH: 0 },
  pageContent: { pb: 40 },
});

/** The 10-foot home: a cinematic hero over a vertical stack of rows, each drawn
 * the way the server's section asks. Films, Séries and Search live on their own
 * screens via the shared top nav. */
export function TvHome() {
  const { movies } = useConnection();
  const { items: continueItems, revisit: revisitContinue } = useContinue();
  const { sections, featured, isAnswered, revisit: revisitRows } = useRecommend();
  const { revisit: revisitWatched } = useWatched();
  const { revisit: revisitMyList } = useMyList();
  const { go, expect } = useNav();
  const client = useClient();
  useEffect(() => revisitContinue(), [revisitContinue]);
  useEffect(() => revisitRows(), [revisitRows]);
  // A title finished in the player or added on another device shows on the way back to Home.
  useEffect(() => revisitWatched(), [revisitWatched]);
  useEffect(() => revisitMyList(), [revisitMyList]);
  useEffect(() => {
    const calm = setTimeout(() => expect('grid', { kind: 'films' }), CALM_MS);
    return () => clearTimeout(calm);
  }, [expect]);
  const { start, onScrolledChange, onBack } = useTopFirst<NodeHandle>(useRootBack());
  const titleMenu = useTitleMenu(onBack);
  useFocusNav({ onBack: titleMenu.onBack });
  const hold = titleMenu.open;

  const playTitle = usePlayTitle();
  const Opening = useFlag('newLayouts') ? HomeOpening : Hero;
  const onSelectEntry = useCallback(
    (e: HomeEntry) =>
      e.type === 'show' ? go('show', { show: e.show }) : go('movie', { item: e.item }),
    [go],
  );

  const slides = useMemo(
    () => heroSlides({ sections, featured, movies }, client),
    [sections, featured, movies, client],
  );

  const rows = useMemo<ReactNode[]>(() => {
    const drawn: ReactNode[] = [];
    if (continueItems.length) {
      drawn.push(<ContinueTitles items={continueItems} onHold={hold} />);
    }
    for (const section of sections) {
      if (section.layout === 'hero' || section.items.length === 0) {
        continue;
      }
      drawn.push(<HomeSection section={section} onHold={hold} />);
    }
    return drawn;
  }, [continueItems, sections, hold]);

  const {
    count: rowCount,
    isNearEnd: nearLastRow,
    grow: growRows,
  } = useGrowingCount(rows.length, 1, FIRST_ROWS);
  const isHeroDrawn = useDeferredValue(isAnswered, false);

  return (
    <Box fill overflow="hidden">
      <TopFade inset={NAV_BOTTOM} masked style={s.pageScroll}>
        <FocusScroll
          style={s.pageScroll}
          contentStyle={s.pageContent}
          offsetFromStart={FOCUS_REST}
          onScrolledChange={onScrolledChange}
        >
          {/* The hero comes after the first rails, and the navigator orders rows by when they
              mount. */}
          <FocusSlot ref={start} at={0}>
            <Opening
              slides={slides}
              onPlay={playTitle}
              onSelectEntry={onSelectEntry}
              maskInset={NAV_BOTTOM}
            />
          </FocusSlot>

          <ScrollMask inset={NAV_BOTTOM} ground>
            <FocusSlot at={1}>
              <RoomsRail onHold={hold} />
            </FocusSlot>
            {/* Rails mount as the focus comes near: 480 controls run at 46 fps on a throttled CPU,
                128 run clean (clients/tv-build/perf-bench.ts). */}
            {rows.slice(0, isHeroDrawn ? rowCount : 0).map((row, index) => (
              <FocusSlot
                // oxlint-disable-next-line react/no-array-index-key -- the index IS the slot - see <FocusSlot>.
                key={index}
                at={index + 2}
                onActive={nearLastRow(index) ? growRows : undefined}
              >
                {row}
              </FocusSlot>
            ))}
          </ScrollMask>
        </FocusScroll>
      </TopFade>

      {titleMenu.menu}
    </Box>
  );
}
