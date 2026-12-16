import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { delegateOf } from '#ui/components/atoms/focusable';
import type { IconName } from '#ui/components/atoms/icon';
import { sortParts } from '#ui/lib/parts/parts';
import { useMenuRow } from './menu-context';
import { MenuRow } from './menu-row.component';

type MenuTone = 'default' | 'danger';

interface MenuItemProps {
  /** The row. Plain text IS the label, and a <Menu.Trailing> goes to the row's
   *  end; anything else is the row itself, and then `label` is what assistive
   *  tech and the type-ahead read. Under `asChild` it is instead the one element
   *  the row renders as, whose own children take this place. */
  children?: ReactNode;
  label?: string;
  icon?: IconName;
  /** What picking the row does. Optional only for a row that delegates or holds
   *  a choice, and a delegating row that must also work under a D-pad states
   *  both: the dialog presentation renders no link. */
  onSelect?: () => void;
  /** Makes the row a radio of its <Menu.Group>, or a checkbox under `multiple`. */
  value?: string;
  disabled?: boolean;
  /** Render onto the one element the children name, so the row is a real link.
   *  Ignored in the dialog presentation, as on any control. */
  asChild?: boolean;
  /** `danger` is the destructive tail of the list: red ink, red wash. */
  tone?: MenuTone;
}

function textOf(nodes: readonly ReactNode[]): string | undefined {
  const words = nodes.filter((node) => typeof node === 'string' || typeof node === 'number');
  if (words.length === 0 || words.length !== nodes.length) {
    return undefined;
  }
  return words.join('').trim();
}

function splitRow({ asChild, children }: Readonly<Pick<MenuItemProps, 'asChild' | 'children'>>) {
  const delegate = delegateOf(asChild, children);
  const [trailing, rest] = sortParts(delegate.content, Trailing);
  return { delegate, trailing, rest, text: textOf(rest) };
}

function labelOf(props: Readonly<MenuItemProps>): string {
  return props.label ?? splitRow(props).text ?? '';
}

function Item(props: Readonly<MenuItemProps>) {
  const { icon, disabled = false, tone = 'default' } = props;
  const row = useMenuRow('Item');
  const { delegate, trailing, rest, text } = splitRow(props);
  const face = {
    label: labelOf(props),
    icon,
    disabled,
    danger: tone === 'danger',
    composed: text === undefined && rest.length > 0 ? rest : undefined,
    trailing,
    submenu: false,
  };
  return <MenuRow row={row} face={face} delegate={delegate} />;
}

/** The end of a row: the shortcut that does the same thing, written as <Kbd>
 *  caps. A face, never a second stop for the keys, and left out of the dialog
 *  a D-pad drives, where there are no keys to press. */
function Trailing({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box row align="center" gap={3} shrink={0}>
      {children}
    </Box>
  );
}

export type { MenuItemProps, MenuTone };
export { Item, labelOf, Trailing };
