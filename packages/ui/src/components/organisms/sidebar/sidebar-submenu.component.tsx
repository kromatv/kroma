import { NavigatorNode } from '@kromatv/spatial-nav/react';
import { isValidElement, type ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { CONTROL } from '#ui/lib/field-shell';
import { directChildren } from '#ui/lib/parts';
import { FoldContext, useSidebar, useSidebarAside } from './sidebar-context';
import { Item, Row } from './sidebar-item.component';
import { insetOf } from './sidebar-variants';

const submenuControl = defineControl('sidebar-submenu', {
  state: { expanded: false },
  actions: { toggle: ({ expanded }) => ({ expanded: !expanded }) },
  reasons: ['sidebar'],
});

interface SidebarSubmenuProps {
  icon?: IconName;
  /** Names the row and draws nothing; defaults to its plain text. */
  label?: string;
  /** Present: you own it. Whether the row's list is open under it. */
  expanded?: boolean;
  defaultExpanded?: boolean;
  /** `details.reason` is `toggle` for a press or OK on the row, and `sidebar`
   *  for a press while folded to icons, which opens the sidebar as well. */
  onExpandedChange?: (next: boolean, details: ChangeDetails) => void;
  disabled?: boolean;
  /** The row's faces, written as a <Sidebar.Item>'s are, then the
   *  <Sidebar.Item>s and <Sidebar.Submenu>s of its list. Only DIRECT entries
   *  go in the list. */
  children: ReactNode;
}

function isEntry(node: ReactNode): boolean {
  return isValidElement(node) && (node.type === Item || node.type === Submenu);
}

function SubList({ entries }: Readonly<{ entries: readonly ReactNode[] }>) {
  const { size } = useSidebar('Submenu');
  const inset = insetOf(CONTROL[size]);
  return (
    <Box row ps={inset + Math.round(inset / 2)}>
      <Box w={1} bg="border" />
      <Box flex minW={0} ps={Math.round(inset / 2)} gap={2}>
        {entries}
      </Box>
    </Box>
  );
}

/** A row that opens a list of its own under it, on a press or OK. Folded to
 *  icons, the press opens the sidebar too, so the list has room to show. */
type SubmenuPairs = Pick<SidebarSubmenuProps, 'expanded' | 'defaultExpanded' | 'onExpandedChange'>;

function useSubmenu(pairs: SubmenuPairs) {
  const [{ expanded, toggle, setExpanded }] = useControl(submenuControl, pairs);
  const { setOpen } = useSidebar('Submenu');
  const { icons } = useSidebarAside('Submenu');
  const onPress = () => {
    if (icons) {
      setOpen(true, 'submenu');
      setExpanded(true, 'sidebar');
      return;
    }
    toggle();
  };
  return { icons, open: expanded && !icons, onPress };
}

function Submenu({ icon, label, disabled, children, ...pairs }: Readonly<SidebarSubmenuProps>) {
  const { icons, open, onPress } = useSubmenu(pairs);
  const all = directChildren(children);
  const entries = all.filter(isEntry);
  const faces = all.filter((node) => !isEntry(node));
  return (
    <FoldContext value={true}>
      <NavigatorNode key={icons ? 'icons' : 'full'} orientation="vertical">
        <Row
          icon={icon}
          label={label}
          disabled={disabled}
          expanded={open}
          open={false}
          closesSheet={false}
          onPress={onPress}
          chevron={<Chevron open={open} />}
        >
          {faces}
        </Row>
        {open ? <SubList entries={entries} /> : null}
      </NavigatorNode>
    </FoldContext>
  );
}

function Chevron({ open }: Readonly<{ open: boolean }>) {
  const { size } = useSidebar('Submenu');
  return (
    <Icon
      name={open ? 'chevron-down' : 'chevron-right'}
      size={Math.round(CONTROL[size].fontSize)}
      color="textDim"
    />
  );
}

export type { SidebarSubmenuProps };
export { Submenu };
