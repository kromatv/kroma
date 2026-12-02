import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Tooltip } from '#ui/components/molecules/tooltip';
import { sv } from '#ui/core';
import { useDirection } from '#ui/lib/direction';
import { CONTROL } from '#ui/lib/field-shell';
import { useInsideFocusScope } from '#ui/lib/focus-presence';
import { useTDefault } from '#ui/services/i18n';
import { useSidebarAside, useSidebarRoot } from './sidebar-context';
import { GUTTER } from './sidebar-variants';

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
    root: { absolute: true, top: 0, bottom: 0, w: 16, align: 'center', zIndex: 1 },
    line: { w: 2, flex: 1, _hover: { bg: 'borderStrong' } },
  },
  variants: {
    side: { start: { root: { end: -8 } }, end: { root: { start: -8 } } },
  },
  defaults: { side: 'start' },
});

const TAB = 20;

const tabVariants = sv({
  slots: {
    root: {
      absolute: true,
      w: TAB + 1,
      center: true,
      zIndex: 2,
      bg: 'surface1',
      radius: 'sm',
      borderColor: 'border',
      borderWidth: 1,
      _hover: { bg: 'surface2' },
    },
  },
  variants: {
    side: {
      start: {
        root: {
          end: -(TAB + 1),
          borderStartWidth: 0,
          borderTopStartRadius: 0,
          borderBottomStartRadius: 0,
        },
      },
      end: {
        root: {
          start: -(TAB + 1),
          borderEndWidth: 0,
          borderTopEndRadius: 0,
          borderBottomEndRadius: 0,
        },
      },
    },
    size: {
      sm: { root: { top: GUTTER.sm, h: CONTROL.sm.height } },
      md: { root: { top: GUTTER.md, h: CONTROL.md.height } },
      tv: { root: { top: GUTTER.tv, h: CONTROL.tv.height } },
    },
  },
  defaults: { side: 'start', size: 'sm' },
});

function Tab({ label }: Readonly<{ label: string }>) {
  const { open, setOpen, side, size } = useSidebarRoot('Handle');
  const glyph = open === (side === 'start') ? 'chevron-left' : 'chevron-right';
  return (
    <Tooltip label={label} side={side === 'start' ? 'end' : 'start'}>
      <Focusable
        label={label}
        expanded={open}
        ring="outside"
        onPress={() => setOpen(!open, 'handle')}
        sv={tabVariants}
        vars={{ side, size }}
      >
        {({ hovered }) => <Icon name={glyph} size={14} color={hovered ? 'text' : 'textMuted'} />}
      </Focusable>
    </Tooltip>
  );
}

/** The sidebar's edge toward the page: a strip a pointer presses anywhere
 *  along it, and a tab on the page side, level with the header's first row,
 *  that a keyboard reaches too. Each folds or opens the sidebar. A D-pad has
 *  the trigger, so neither is drawn under one, nor in the sheet. */
function Handle() {
  const t = useTDefault();
  const sidebar = useSidebarRoot('Handle');
  const { sheet } = useSidebarAside('Handle');
  const scoped = useInsideFocusScope();
  if (scoped || sheet || sidebar.collapsible === 'none') {
    return null;
  }
  const label = t('sidebar.toggle');
  return (
    <>
      <Focusable
        label={label}
        tabbable={false}
        ring={false}
        expanded={sidebar.open}
        onPress={() => sidebar.setOpen(!sidebar.open, 'handle')}
        sv={handleVariants}
        vars={{ side: sidebar.side }}
      >
        {(state) => <Box style={state.slots.line} />}
      </Focusable>
      <Tab label={label} />
    </>
  );
}

export type { SidebarTriggerProps };
export { Handle, Trigger };
