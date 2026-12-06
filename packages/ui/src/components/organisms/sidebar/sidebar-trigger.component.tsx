import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { IconButton } from '#ui/components/atoms/icon-button';
import { sv } from '#ui/core';
import { useDirection } from '#ui/lib/direction';
import { useInsideFocusScope } from '#ui/lib/focus-presence';
import { useTDefault } from '#ui/services/i18n';
import { useSidebarAside, useSidebarRoot } from './sidebar-context';

interface SidebarTriggerProps {
  /** Names the button; defaults to "Toggle Sidebar" in the reader's language. */
  label?: string;
}

/** What opens and closes the sidebar, from the page: it folds or slides the
 *  column away in a wide room, and opens the sheet in a narrow one. */
function Trigger({ label }: Readonly<SidebarTriggerProps>) {
  const t = useTDefault();
  const direction = useDirection();
  const sidebar = useSidebarRoot('Trigger');
  const { narrow, side } = sidebar;
  const shown = narrow ? sidebar.sheetOpen : sidebar.open;
  const toggle = narrow ? sidebar.toggleSheet : sidebar.toggle;
  const left = (side === 'start') === (direction === 'ltr');
  return (
    <IconButton
      icon={left ? 'layout-sidebar' : 'layout-sidebar-right'}
      variant="ghost"
      control={sidebar.size}
      label={label ?? t('sidebar.toggle')}
      expanded={shown}
      onPress={() => toggle()}
    />
  );
}

const handleVariants = sv({
  slots: {
    root: {
      absolute: true,
      top: 0,
      bottom: 0,
      w: 16,
      align: 'center',
      zIndex: 1,
      cursor: 'ew-resize',
    },
    line: { w: 2, flex: 1, _hover: { bg: 'borderStrong' } },
  },
  variants: {
    side: { start: { root: { end: -8 } }, end: { root: { start: -8 } } },
  },
  defaults: { side: 'start' },
});

/** The strip along the sidebar's edge toward the page: a pointer's press
 *  anywhere along it folds or opens the sidebar. A D-pad has the trigger, so it
 *  is not drawn under one, nor in the sheet. */
function Handle() {
  const t = useTDefault();
  const sidebar = useSidebarRoot('Handle');
  const { sheet } = useSidebarAside('Handle');
  const scoped = useInsideFocusScope();
  if (scoped || sheet || sidebar.collapsible === 'none') {
    return null;
  }
  return (
    <Focusable
      label={t('sidebar.toggle')}
      tabbable={false}
      ring={false}
      expanded={sidebar.open}
      onPress={() => sidebar.setOpen(!sidebar.open, 'handle')}
      sv={handleVariants}
      vars={{ side: sidebar.side }}
    >
      {(state) => <Box style={state.slots.line} />}
    </Focusable>
  );
}

export type { SidebarTriggerProps };
export { Handle, Trigger };
