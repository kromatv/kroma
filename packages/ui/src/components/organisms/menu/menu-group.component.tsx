import { createContext, type ReactNode, useContext, useId } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';
import { Text } from '#ui/components/atoms/text';
import { CONTROL } from '#ui/lib/field-shell';
import type { MenuGroupProps } from './menu-choice';
import { useMenuRow } from './menu-context';

const GroupLabelContext = createContext<string | undefined>(undefined);

/** A section of the menu: a <Menu.GroupLabel> over its items. One whose items
 *  carry a `value` holds a choice, and the Root walks it like its own children. */
const Group: (props: Readonly<MenuGroupProps>) => ReactNode = () => {
  useMenuRow('Group');
  return null;
};

function GroupFrame({ labelled, children }: Readonly<{ labelled: boolean; children: ReactNode }>) {
  const labelId = useId();
  const named = labelled ? labelId : undefined;
  return (
    <GroupLabelContext value={named}>
      <Box role="group" aria-labelledby={named}>
        {children}
      </Box>
    </GroupLabelContext>
  );
}

/** A section's heading, which names the group it heads. Nothing in it is
 *  pressable, and the keys pass over it. */
function GroupLabel({ children }: Readonly<{ children: ReactNode }>) {
  const labelId = useContext(GroupLabelContext);
  return (
    <Header>
      <Text variant="meta" color="textDim" nativeID={labelId}>
        {children}
      </Text>
    </Header>
  );
}

/** What the menu acts for, above its items: the account a profile menu
 *  belongs to. Nothing in it is pressable, and the keys pass over it. */
function Header({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Box px={CONTROL.sm.px} pt={8} pb={4}>
      {children}
    </Box>
  );
}

/** A rule between two groups of actions. */
function Separator() {
  return (
    <Box role="separator">
      <Divider spacing={6} />
    </Box>
  );
}

export { Group, GroupFrame, GroupLabel, Header, Separator };
