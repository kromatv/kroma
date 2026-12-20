import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Drawer } from '#ui/components/organisms/drawer';
import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { directChildren, sortParts } from '#ui/lib/parts/parts';
import { safeArea } from '#ui/lib/layout/safe-area';
import { viewportPin } from '#ui/lib/layout/viewport-pin';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { useSafeInsets } from '#ui/lib/layout/safe-insets';
import { useTDefault } from '#ui/services/i18n';
import {
  AsideContext,
  columnWidth,
  lookOf,
  RootContext,
  SHEET,
  type SidebarAsideState,
  type SidebarState,
  useOuterInset,
  useSidebarRoot,
  useSidebarAside,
} from './sidebar-context';
import { GUTTER } from './sidebar-variants';

const sDefinition = styles({
  outer: { shrink: 0, minH: 0, zIndex: 1 },
  column: { flex: 1, minH: 0 },
  scroll: { flex: 1, minH: 0 },
  flush: { py: 0 },
});

interface SidebarAsideProps {
  /** Names the navigation landmark; defaults to "Sidebar" in the reader's language. */
  label?: string;
  /** A <Sidebar.Header>, a <Sidebar.Panel> and a <Sidebar.Footer>, each
   *  optional, and a <Sidebar.Handle>. They must be DIRECT children for the
   *  sheet a narrow room opens to pin the header and the footer. */
  children: ReactNode;
}

interface ColumnProps {
  label: string;
  look: SidebarAsideState;
  children: ReactNode;
}

function ColumnBody({ label, look, children }: Readonly<ColumnProps>) {
  const { size, side } = useSidebarRoot('Aside');
  const { top, bottom } = useSafeInsets();
  const outer = useOuterInset(side);
  return (
    <Box
      role="navigation"
      accessibilityLabel={label}
      shrink={0}
      minH={0}
      z={1}
      w={columnWidth(look, size) + outer}
      pt={top}
      pb={bottom}
      ps={side === 'start' ? outer : 0}
      pe={side === 'end' ? outer : 0}
      bg="surface1"
    >
      {children}
    </Box>
  );
}

function Column({ label, look, children }: Readonly<ColumnProps>) {
  const s = useStyles(sDefinition);
  const { side } = useSidebarRoot('Aside');
  const line = <Box w={1} bg="border" />;
  return (
    <AsideContext value={look}>
      <RingScope placement="inside">
        <Box row style={s.column}>
          {side === 'end' ? line : null}
          <ColumnBody label={label} look={look}>
            {children}
          </ColumnBody>
          {side === 'start' ? line : null}
        </Box>
      </RingScope>
    </AsideContext>
  );
}

interface CarryProps {
  sidebar: SidebarState;
  children: ReactNode;
}

function Carry({ sidebar, children }: Readonly<CarryProps>) {
  return (
    <RootContext value={sidebar}>
      <AsideContext value={SHEET}>{children}</AsideContext>
    </RootContext>
  );
}

interface BandsInput {
  label: string;
  sidebar: SidebarState;
  children: ReactNode;
}

function SheetTop({ sidebar, headers }: Readonly<{ sidebar: SidebarState; headers: ReactNode[] }>) {
  if (headers.length > 0) {
    return <Carry sidebar={sidebar}>{headers}</Carry>;
  }
  return (
    <Box row justify="flex-end" p={GUTTER[sidebar.size]}>
      <Drawer.Close control={sidebar.size} />
    </Box>
  );
}

function useBands({ label, sidebar, children }: BandsInput): ReactNode[] {
  const s = useStyles(sDefinition);
  const safe = useStyles(safeArea);
  const [headers, rest] = sortParts(children, Header);
  const [footers, panels] = sortParts(rest, Footer);
  const footer = (
    <Drawer.Footer key="footer" style={[s.flush, safe.bottom]}>
      <Carry sidebar={sidebar}>{footers}</Carry>
    </Drawer.Footer>
  );
  return [
    <Drawer.Header key="header" style={[s.flush, safe.top]}>
      <SheetTop sidebar={sidebar} headers={headers} />
    </Drawer.Header>,
    <Drawer.Panel key="panel">
      <Carry sidebar={sidebar}>
        <FocusColumn>
          <Box role="navigation" accessibilityLabel={label}>
            {panels}
          </Box>
        </FocusColumn>
      </Carry>
    </Drawer.Panel>,
    footers.length > 0 ? footer : null,
  ];
}

function Sheet({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  const sidebar = useSidebarRoot('Aside');
  const { sheetOpen, setSheetOpen, side } = sidebar;
  const bands = useBands({ label, sidebar, children });
  return (
    <Drawer.Root
      open={sheetOpen}
      onClose={() => setSheetOpen(false, 'dismiss')}
      title={label}
      side={side}
      width="xs"
      pad={0}
    >
      {bands}
    </Drawer.Root>
  );
}

function Body({ label, children }: Readonly<SidebarAsideProps & { label: string }>) {
  const sidebar = useSidebarRoot('Aside');
  if (sidebar.narrow) {
    return <Sheet label={label}>{children}</Sheet>;
  }
  const look = lookOf(sidebar);
  if (look === null) {
    return null;
  }
  return (
    <Column label={label} look={look}>
      {children}
    </Column>
  );
}

/** The sidebar itself: a column beside the page where the room is wide enough,
 *  folded or slid away by `open`, and a sheet from the same edge where it is not. */
function Aside({ label, children }: Readonly<SidebarAsideProps>) {
  const s = useStyles(sDefinition);
  const { pin } = useStyles(viewportPin);
  const t = useTDefault();
  return (
    <FocusColumn style={[s.outer, pin]}>
      <Body label={label ?? t('sidebar.label')}>{children}</Body>
    </FocusColumn>
  );
}

function Pinned({ part, children }: Readonly<{ part: 'Header' | 'Footer'; children: ReactNode }>) {
  const { size } = useSidebarRoot(part);
  useSidebarAside(part);
  return (
    <Box shrink={0} p={GUTTER[size]} gap={2}>
      {children}
    </Box>
  );
}

function SheetLines({ children }: Readonly<{ children: ReactNode }>) {
  const { size } = useSidebarRoot('Header');
  const [first, ...rest] = directChildren(children);
  return (
    <>
      <Box row align="center" gap={2}>
        <Box flex minW={0}>
          {first}
        </Box>
        <Drawer.Close control={size} />
      </Box>
      {rest}
    </>
  );
}

/** The pinned top of the sidebar: a workspace, a team switcher. In the sheet
 *  a narrow room opens, its first line makes room for the sheet's close
 *  button and the lines under it keep the whole width. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  const { sheet } = useSidebarAside('Header');
  return <Pinned part="Header">{sheet ? <SheetLines>{children}</SheetLines> : children}</Pinned>;
}

/** The pinned bottom of the sidebar: the account, its menu. */
function Footer({ children }: Readonly<{ children: ReactNode }>) {
  return <Pinned part="Footer">{children}</Pinned>;
}

const panelOf = (gutter: number, scope: ReturnType<typeof useStyleScope>) =>
  sharedStyle(`sidebar:panel:${gutter}`, { padding: gutter, gap: gutter * 2 }, scope);

/** The scrolling middle between the header and the footer: the groups. */
function Panel({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const { size } = useSidebarRoot('Panel');
  const { sheet, rail } = useSidebarAside('Panel');
  const gutter = rail ? GUTTER[size] / 2 : GUTTER[size];
  if (sheet) {
    return (
      <Box p={gutter} gap={gutter * 2}>
        {children}
      </Box>
    );
  }
  return (
    <FocusScrollView style={s.scroll} contentContainerStyle={panelOf(gutter, scope)}>
      {children}
    </FocusScrollView>
  );
}

export type { SidebarAsideProps };
export { Aside, Footer, Header, Panel };
