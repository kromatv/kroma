import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useSidebarAside, useSidebarItem, useSidebarRoot } from './sidebar-context';
import { RAIL_LINES } from './sidebar-variants';

/** The row's name; its plain text is the row's accessible name. Not drawn while
 *  the sidebar is folded to its icons, where the name moves into a tooltip; on
 *  a rail it is drawn under the glyph, on up to two lines. */
function Label({ children }: Readonly<{ children: ReactNode }>) {
  const slots = useSidebarItem('Label');
  const { icons, rail } = useSidebarAside('Label');
  if (icons && !rail) {
    return null;
  }
  return (
    <Text style={slots.label} lines={rail ? RAIL_LINES : 1}>
      {children}
    </Text>
  );
}

/** A quieter line under the name: a team's plan, an account's address. */
function Hint({ children }: Readonly<{ children: ReactNode }>) {
  useSidebarItem('Hint');
  const { size } = useSidebarRoot('Hint');
  const { icons } = useSidebarAside('Hint');
  if (icons) {
    return null;
  }
  return (
    <Text variant={size === 'tv' ? 'body' : 'meta'} color="textDim" lines={1}>
      {children}
    </Text>
  );
}

/** The head of the row in place of its `icon`: an avatar, a team's mark. Still
 *  drawn while the sidebar is folded to its icons, where it is what the row shows. */
function Leading({ children }: Readonly<{ children: ReactNode }>) {
  useSidebarItem('Leading');
  return <Box shrink={0}>{children}</Box>;
}

/** The tail of the row: a count, a chevron, a shortcut. A face and never a
 *  second stop; a number or a string is drawn as the row's quiet count. */
function Trailing({ children }: Readonly<{ children: ReactNode }>) {
  useSidebarItem('Trailing');
  const { icons } = useSidebarAside('Trailing');
  if (icons) {
    return null;
  }
  return (
    <Box row align="center" gap={6} shrink={0}>
      {typeof children === 'string' || typeof children === 'number' ? (
        <Text variant="meta" color="textDim">
          {children}
        </Text>
      ) : (
        children
      )}
    </Box>
  );
}

/** The controls beside a group's label, or beside a row: an add button, the
 *  menu behind a "More". Each is a stop of its own, after the row on its line. */
function Actions({ children }: Readonly<{ children: ReactNode }>) {
  const { icons } = useSidebarAside('Actions');
  if (icons) {
    return null;
  }
  return (
    <Box row align="center" gap={2} shrink={0}>
      {children}
    </Box>
  );
}

export { Actions, Hint, Label, Leading, Trailing };
