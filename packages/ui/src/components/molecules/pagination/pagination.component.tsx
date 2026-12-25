import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box, Row } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type StyleDecl, svFor } from '#ui/core';
import { HAND } from '#ui/lib/pointer/cursor';
import { bySize, CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { partContext } from '#ui/lib/parts/part-context';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useTDefault } from '#ui/services/i18n';
import { clamp, pageWindow } from './paging';

const paginationVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: {
      center: true,
      bg: 'transparent',
      ':hover': { bg: 'tint/10' },
      ':press': { bg: 'tint/18' },
    },
    label: { font: 'ui', fontWeight: '600', color: 'text/75', ':disabled': { color: 'text/25' } },
    icon: { color: 'text/75', ':disabled': { color: 'text/25' } },
  },
  variants: {
    size: bySize((m) => ({
      root: { minW: m.height, minH: m.height, px: m.gap, radius: m.radius },
      label: { fontSize: m.fontSize, lineHeight: m.line },
      icon: { size: Math.round(m.fontSize * 1.3) },
    })),
    current: {
      true: {
        root: { bg: 'accent', ':hover': { bg: 'accentHover' }, ':press': { bg: 'accentPress' } },
        label: { color: 'accentInk', fontWeight: '700' },
      },
    },
  },
  defaults: { size: 'md', current: false },
});

interface PaginationContext {
  page: number;
  pageCount: number;
  siblings: number;
  size: ControlSize;
  gap: number;
  go: (next: number) => void;
  pageLabel: (page: number) => string;
}

const [Context, usePagination] = partContext<PaginationContext>('Pagination.Root');

interface PaginationRootProps {
  /** The page being shown, one-based. Clamped into `pageCount`. */
  page: number;
  pageCount: number;
  onPageChange: (next: number) => void;
  /** Names the navigation landmark: what is being paged through. */
  label: string;
  /** The control shell's size; see <TextField>. */
  size?: ControlSize;
  /** Pages either side of the current one; one gives a seven-slot row. */
  siblings?: number;
  /** The accessible name of one page control. */
  pageLabel?: (page: number) => string;
  /** Write the row yourself. Omit it for `Previous`, `Pages`, `Next`. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Paging controls for a list that arrives one page at a time.
 *
 * ```tsx
 * <Pagination.Root page={page} pageCount={20} onPageChange={setPage} label="Releases" />
 * ```
 */
function Root({
  page,
  pageCount,
  onPageChange,
  label,
  size,
  siblings = 1,
  pageLabel: pageLabelProp,
  children,
  style,
}: Readonly<PaginationRootProps>) {
  const t = useTDefault();
  const pageLabel = useMemo(
    () => pageLabelProp ?? ((number: number) => t('pagination.page', { page: number })),
    [pageLabelProp, t],
  );
  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  const gap = Math.round(CONTROL[shell].gap / 2);
  const total = Math.max(1, Math.trunc(pageCount) || 1);
  const at = clamp(page, total);

  // Stable, because it is every control's `onPress`: rebuilt with the rest of
  // the context, paging re-rendered even the two ends that never move.
  const go = useStableCallback((next: number) => {
    const to = clamp(next, total);
    if (to !== at) {
      onPageChange(to);
    }
  });

  const ctx = useMemo<PaginationContext>(
    () => ({
      page: at,
      pageCount: total,
      siblings,
      size: shell,
      gap,
      go,
      pageLabel,
    }),
    [at, total, siblings, shell, gap, go, pageLabel],
  );

  return (
    <Context value={ctx}>
      <FocusRegion>
        <Row role="navigation" accessibilityLabel={label} gap={gap} style={[HAND, style]}>
          {children ?? (
            <>
              <Previous />
              <Pages />
              <Next />
            </>
          )}
        </Row>
      </FocusRegion>
    </Context>
  );
}

function Step({
  icon,
  label,
  to,
  disabled,
}: Readonly<{ icon: IconName; label: string; to: number; disabled: boolean }>) {
  const { size, go } = usePagination('Step');
  return (
    <Focusable
      label={label}
      disabled={disabled}
      onPress={() => go(to)}
      sv={paginationVariants}
      vars={{ size, current: false }}
    >
      {(state) => <Icon name={icon} {...state.slots.icon} />}
    </Focusable>
  );
}

interface PaginationStepProps {
  /** The accessible name. Defaults to the interface's "Previous" or "Next". */
  label?: string;
}

/** The step back, disabled rather than hidden on the first page. */
function Previous({ label }: Readonly<PaginationStepProps>) {
  const { page } = usePagination('Previous');
  const t = useTDefault();
  return (
    <Step
      icon="chevron-left"
      label={label ?? t('pagination.previous')}
      to={page - 1}
      disabled={page <= 1}
    />
  );
}

/** The step forward, disabled rather than hidden on the last page. */
function Next({ label }: Readonly<PaginationStepProps>) {
  const { page, pageCount } = usePagination('Next');
  const t = useTDefault();
  return (
    <Step
      icon="chevron-right"
      label={label ?? t('pagination.next')}
      to={page + 1}
      disabled={page >= pageCount}
    />
  );
}

/** The windowed run of page controls. Rendered for you by <Root>; name it
 *  yourself only when the row puts something else between the arrows. */
function Pages() {
  const { page, pageCount, siblings, gap } = usePagination('Pages');
  const slots = useMemo(() => pageWindow(page, pageCount, siblings), [page, pageCount, siblings]);
  return (
    <Row gap={gap}>
      {/* Keyed by POSITION, not by page number: the window is always the same
          length, so paging relabels the slots rather than changing which slots
          exist, and a page key destroys and rebuilds a control that only had to
          say a different number. */}
      {slots.map((slot, at) => {
        const seat = `seat-${at}`;
        return slot === 'gap' ? <Ellipsis key={seat} /> : <Item key={seat} page={slot} />;
      })}
    </Row>
  );
}

interface PaginationItemProps {
  page: number;
}

/** One page control. The current one carries `aria-current="page"`. */
function Item({ page }: Readonly<PaginationItemProps>) {
  const { page: current, size, go, pageLabel } = usePagination('Item');
  const on = page === current;
  return (
    <Focusable
      label={pageLabel(page)}
      current={on ? 'page' : undefined}
      onPress={() => go(page)}
      sv={paginationVariants}
      vars={{ size, current: on }}
    >
      {(state) => <Text style={state.slots.label}>{page}</Text>}
    </Focusable>
  );
}

/** The marker for a hidden run of pages. Not a control: it takes no D-pad stop
 *  and is skipped by assistive tech. */
function Ellipsis() {
  const { size } = usePagination('Ellipsis');
  const metrics = CONTROL[size];
  return (
    <Box center minW={metrics.height} minH={metrics.height} aria-hidden>
      <Icon name="dots" size={Math.round(metrics.fontSize * 1.3)} color="textDim" />
    </Box>
  );
}

interface PaginationStatusProps {
  format?: (page: number, pageCount: number) => string;
}

/** Where you are in words, for a row that has room to say it. */
function Status({ format }: Readonly<PaginationStatusProps>) {
  const { page, pageCount, size } = usePagination('Status');
  const t = useTDefault();
  return (
    <Text variant={size === 'tv' ? 'body' : 'meta'} color="textDim">
      {format ? format(page, pageCount) : t('pagination.pageOf', { page, count: pageCount })}
    </Text>
  );
}

const Pagination = { Root, Previous, Pages, Item, Ellipsis, Next, Status };

export type {
  PaginationItemProps,
  PaginationRootProps,
  PaginationStatusProps,
  PaginationStepProps,
};
export { Pagination, paginationVariants };
