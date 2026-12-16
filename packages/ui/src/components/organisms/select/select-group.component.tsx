import { createContext, type ReactNode, useContext, useId } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { CONTROL } from '#ui/lib/field/field-shell';
import { GroupRule } from '#ui/lib/popup/group-rule.component';
import { useSelect } from './select-context';

interface SelectGroupProps {
  /** A <Select.GroupLabel> and the <Select.Item>s it heads, as DIRECT children. */
  children?: ReactNode;
}

const GroupLabelContext = createContext<string | undefined>(undefined);

/** A section of the options: a <Select.GroupLabel> over its items. The Root
 *  collects its items as its own, in the order written, and draws the section
 *  in whichever presentation opens. */
function Group(_props: Readonly<SelectGroupProps>): ReactNode {
  useSelect('Group');
  return null;
}

interface GroupFrameProps {
  group: string;
  labelled: boolean;
  onLayout?: (group: string, y: number) => void;
  children: ReactNode;
}

function GroupFrame({ group, labelled, onLayout, children }: Readonly<GroupFrameProps>) {
  const labelId = useId();
  const named = labelled ? labelId : undefined;
  return (
    <GroupLabelContext value={named}>
      <Box
        role="group"
        aria-labelledby={named}
        onLayout={(event) => onLayout?.(group, event.nativeEvent.layout.y)}
      >
        {children}
      </Box>
    </GroupLabelContext>
  );
}

/** A section's heading, which names the group it heads. Nothing in it presses,
 *  and the keys pass over it. */
function GroupLabel({ children }: Readonly<{ children: ReactNode }>) {
  const labelId = useContext(GroupLabelContext);
  return (
    <Box px={CONTROL.sm.px} pt={8} pb={4}>
      <Text variant="meta" color="textDim" nativeID={labelId}>
        {children}
      </Text>
    </Box>
  );
}

/** A rule between two groups of options. */
function Separator() {
  return <GroupRule />;
}

export type { SelectGroupProps };
export { Group, GroupFrame, GroupLabel, Separator };
