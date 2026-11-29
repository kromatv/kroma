import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Drawer } from '#ui/components/organisms/drawer';
import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusColumn } from '#ui/lib/focus-scope.component';
import { FocusScrollView } from '#ui/lib/focus-scroll-view.component';
import { sortParts } from '#ui/lib/parts';
import { RingScope } from '#ui/lib/ring-scope.component';
import { useTDefault } from '#ui/services/i18n';
import {
  AsideContext,
  RootContext,
  type SidebarAsideState,
  type SidebarState,
  useSidebar,
  useSidebarAside,
} from './sidebar-context';
import { ASIDE_WIDTH, GUTTER, iconsWidth } from './sidebar-variants';

const FULL: SidebarAsideState = { icons: false, sheet: false };
const ICONS: SidebarAsideState = { icons: true, sheet: false };
const SHEET: SidebarAsideState = { icons: false, sheet: true };

const sDefinition = styles({
  outer: { shrink: 0, minH: 0 },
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

function lookOf({ open, collapsible }: ReturnType<typeof useSidebar>): SidebarAsideState | null {
  if (open || collapsible === 'none') {
    return FULL;
  }
  return collapsible === 'icon' ? ICONS : null;
}

function Column({
  label,
  look,
  children,
}: Readonly<{ label: string; look: SidebarAsideState; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const { size, side } = useSidebar('Aside');
  const line = <Box w={1} bg="border" />;
  return (
    <AsideContext value={look}>
      <RingScope placement="inside">
        <Box row style={s.column}>
          {side === 'end' ? line : null}
          <Box
            role="navigation"
            accessibilityLabel={label}
            flex
            minH={0}
            w={look.icons ? iconsWidth(size) : ASIDE_WIDTH[size]}
            bg="surface1"
          >
            {children}
          </Box>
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
  flush: StyleProp<ViewStyle>;
  children: ReactNode;
}

function bandsOf({ label, sidebar, flush, children }: BandsInput): ReactNode[] {
  const [headers, rest] = sortParts(children, Header);
  const [footers, panels] = sortParts(rest, Footer);
  const header = (
    <Drawer.Header key="header" style={flush}>
      <Carry sidebar={sidebar}>{headers}</Carry>
    </Drawer.Header>
  );
  const footer = (
    <Drawer.Footer key="footer" style={flush}>
      <Carry sidebar={sidebar}>{footers}</Carry>
    </Drawer.Footer>
  );
  const panel = (
    <Drawer.Panel key="panel">
      <Carry sidebar={sidebar}>
        <FocusColumn>
          <Box role="navigation" accessibilityLabel={label}>
            {panels}
          </Box>
        </FocusColumn>
      </Carry>
    </Drawer.Panel>
  );
  return [headers.length > 0 ? header : null, panel, footers.length > 0 ? footer : null];
}

function Sheet({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  const sidebar = useSidebar('Aside');
  const { sheetOpen, setSheetOpen, side } = sidebar;
  return (
    <Drawer.Root
      open={sheetOpen}
      onClose={() => setSheetOpen(false, 'dismiss')}
      title={label}
      side={side}
      width="xs"
      pad={0}
    >
      {bandsOf({ label, sidebar, flush: s.flush, children })}
    </Drawer.Root>
  );
}

function Body({ label, children }: Readonly<SidebarAsideProps & { label: string }>) {
  const sidebar = useSidebar('Aside');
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
  const t = useTDefault();
  return (
    <FocusColumn style={s.outer}>
      <Body label={label ?? t('sidebar.label')}>{children}</Body>
    </FocusColumn>
  );
}

function Pinned({ part, children }: Readonly<{ part: 'Header' | 'Footer'; children: ReactNode }>) {
  const { size } = useSidebar(part);
  useSidebarAside(part);
  return (
    <Box shrink={0} p={GUTTER[size]} gap={2}>
      {children}
    </Box>
  );
}

/** The pinned top of the sidebar: a workspace, a team switcher. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  return <Pinned part="Header">{children}</Pinned>;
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
  const { size } = useSidebar('Panel');
  const { sheet } = useSidebarAside('Panel');
  const gutter = GUTTER[size];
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
