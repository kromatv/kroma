import { type JSXElementConstructor, type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';

/** What a section tells its trigger and its panel. */
interface DisclosureState {
  open: boolean;
  disabled: boolean;
  toggle: () => void;
}

const [DisclosureContext, useDisclosure] = partContext<DisclosureState>('Disclosure.Root');

/** The two parts a section places: the one that opens it and the region it
 *  opens, which also holds whatever was written loose. */
interface DisclosureParts {
  trigger: unknown;
  panel: JSXElementConstructor<{ children: ReactNode }>;
}

interface DisclosureSectionProps {
  state: DisclosureState;
  parts: DisclosureParts;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/** A trigger above the region it opens. Yoga has no `order`, so the section
 *  sorts its direct children once and publishes `state` to the two parts. */
function DisclosureSection({ state, parts, style, children }: Readonly<DisclosureSectionProps>) {
  const [trigger, panel, loose] = useMemo(
    () => sortParts(children, parts.trigger, parts.panel),
    [children, parts],
  );
  const Region = parts.panel;
  return (
    <DisclosureContext value={state}>
      <Box style={style}>
        {trigger}
        {panel.length > 0 ? panel : <Region>{loose}</Region>}
      </Box>
    </DisclosureContext>
  );
}

interface DisclosureRowProps {
  label: string | undefined;
  /** Draws the rule above the row. Defaults to true. */
  ruled?: boolean;
  /** The heading, set in the type of the component that draws the row. */
  children: ReactNode;
}

/** The row that opens the section: one D-pad stop that says whether it is
 *  expanded, with the chevron as a face rather than a second target. */
function DisclosureRow({ label, ruled = true, children }: Readonly<DisclosureRowProps>) {
  const s = useStyles(sDefinition);
  const { open, disabled, toggle } = useDisclosure('Trigger');
  return (
    <>
      {ruled ? <Divider spacing={0} /> : null}
      <Focusable
        label={label}
        expanded={open}
        disabled={disabled}
        onPress={toggle}
        ring="inside"
        style={s.trigger}
        states={TRIGGER_STATES}
      >
        {children}
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color="textMuted" />
      </Focusable>
    </>
  );
}

/** The region the row swaps in. It is unmounted while closed, so nothing inside
 *  it is reachable by a pointer, a screen reader or a D-pad. */
function DisclosureRegion({
  style,
  children,
}: Readonly<{ style?: StyleProp<ViewStyle>; children: ReactNode }>) {
  const { open } = useDisclosure('Panel');
  if (!open) {
    return null;
  }
  return <Box style={style}>{children}</Box>;
}

const TRIGGER_STATES = { hover: { opacity: 0.85 }, disabled: { opacity: 0.4 } } as const;

const sDefinition = styles({
  trigger: {
    row: true,
    align: 'center',
    justify: 'space-between',
    gap: 12,
    py: 16,
    self: 'stretch',
  },
});

export type { DisclosureParts, DisclosureState };
export { DisclosureRegion, DisclosureRow, DisclosureSection };
