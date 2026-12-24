import { Children, type ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { styles, useBreakpoint } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';

const GAP = 12;
const HALF = '45%';

const sDefinition = styles({
  across: { row: true, gap: GAP, flexWrap: 'wrap-reverse' },
  end: { row: true, align: 'center', justify: 'flex-end', gap: GAP },
});

interface ActionRowProps {
  /** One or two <Button>s of the same size, the way out first. */
  children: ReactNode;
}

function Across({ children }: Readonly<ActionRowProps>) {
  const s = useStyles(sDefinition);
  return (
    <FocusRegion style={s.across}>
      {Children.map(children, (action) => (
        <Box grow={1} shrink={1} minW={HALF}>
          {action}
        </Box>
      ))}
    </FocusRegion>
  );
}

function AtTheEnd({ children }: Readonly<ActionRowProps>) {
  const s = useStyles(sDefinition);
  return <FocusRegion style={s.end}>{children}</FocusRegion>;
}

/**
 * The buttons that end a form, a sheet or a dialog. On a phone they share the
 * whole width, and stand one over the other, the action on top, when their
 * labels do not fit side by side. From 600 px up they take their own width at
 * the end of the line.
 *
 * ```tsx
 * <ActionRow>
 *   <Button variant="ghost" label="Cancel" onPress={close} />
 *   <Button label="Save" onPress={save} />
 * </ActionRow>
 * ```
 */
function ActionRow({ children }: Readonly<ActionRowProps>) {
  const Row = useBreakpoint() === 'base' ? Across : AtTheEnd;
  const actions = Children.toArray(children);
  return actions.length === 0 ? null : <Row>{actions}</Row>;
}

export type { ActionRowProps };
export { ActionRow };
