import { SORT_MODES, type SortMode } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import {
  Box,
  classes,
  Row,
  SORT_ICON,
  type StyleScope,
  sharedStyle,
  styles,
  useBreakpoint,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { type PropsWithChildren, type ReactNode, type RefObject, useRef } from 'react';

import { useStuck } from '#web/features/catalog/browse/use-stuck.hook';
import { PAGE_GUTTER } from '#web/shared/ui/page/page';
import { SortSelect } from '#web/shared/ui/select/sort-select.component';

const SORT_LABEL_KEY: Record<SortMode, MessageKey> = {
  added: 'browse.sort.added',
  release: 'browse.sort.release',
  title: 'browse.sort.title',
  rating: 'browse.sort.rating',
};

// The phone top bar's height.
const DOCK_TOP = 'calc(max(0.625rem, env(safe-area-inset-top)) + 2.75rem)';

// `position: sticky` and `env()` have no React Native spelling.
const barStyle = styles({
  root: {
    position: 'sticky',
    zIndex: 30,
    mt: 24,
    mb: 24,
    pt: 10,
    pb: 10,
    borderBottomWidth: 1,
    borderBottomStyle: 'solid',
    borderBottomColor: 'transparent',
    transition: 'background-color .3s, border-color .3s, box-shadow .3s',
  },
  stuck: {
    borderBottomColor: 'white/6',
    bg: 'bg/85',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
  },
});

interface BarBox {
  gutter: number;
  reserve: number;
  top: number | string;
}

const barGeometry = ({ gutter, reserve, top }: BarBox, scope: StyleScope) =>
  sharedStyle(
    `bar:${gutter}:${reserve}:${top}`,
    {
      marginStart: -gutter,
      marginEnd: -gutter,
      paddingStart: gutter,
      paddingEnd: gutter + reserve,
      top,
    },
    scope,
  );

export interface BrowseBarProps {
  sort: SortMode;
  onSort: (mode: SortMode) => void;
  chips?: ReactNode;
  filters?: ReactNode;
  /** The bar's root element, for callers that need its docked height (the
   *  letter-jump scroll offset). A wrapper div would break `position: sticky`. */
  innerRef?: RefObject<HTMLDivElement | null>;
  /** What the bar keeps clear at its end for the A to Z rail, in px. */
  reserve?: number;
}

/** The controls above a catalogue grid: quick chips, the filter selects and a
 * sort select, pinned as a glass toolbar once the page scrolls. Purely presentational: the parent owns the state (URL
 * search params), so it stays shareable and survives a refresh. */
export function BrowseBar(props: Readonly<BrowseBarProps>) {
  const { sort, onSort, chips, filters, innerRef, reserve = 0 } = props;
  const fallbackRef = useRef<HTMLDivElement>(null);
  const bar = innerRef ?? fallbackRef;

  return (
    <div ref={bar} className={useBarLook(bar, reserve)}>
      <BarRow chips={chips}>
        {filters}
        <SortSelect
          modes={SORT_MODES}
          sort={sort}
          onSort={onSort}
          labels={SORT_LABEL_KEY}
          icons={SORT_ICON}
        />
      </BarRow>
    </div>
  );
}

function BarRow({ chips, children }: Readonly<Pick<BrowseBarProps, 'chips'> & PropsWithChildren>) {
  const phone = useBreakpoint() === 'base';
  if (phone) {
    return (
      <Row gap={8} justify="flex-end">
        {children}
      </Row>
    );
  }
  return (
    <Row gap={12} wrap>
      {chips ?? <Box flex />}
      <Row gap={12} wrap>
        {children}
      </Row>
    </Row>
  );
}

function useBarLook(bar: RefObject<HTMLDivElement | null>, reserve: number): string | undefined {
  const scope = useStyleScope();
  useThemeVersion();
  const stuck = useStuck(bar);
  const step = useBreakpoint();
  const wide = step === 'lg' || step === 'tv';
  return classes(
    barStyle.root,
    stuck ? barStyle.stuck : null,
    barGeometry({ gutter: PAGE_GUTTER[step], reserve, top: wide ? 0 : DOCK_TOP }, scope),
  );
}
