import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { nameOf } from '#ui/lib/a11y/name-of';
import { DisclosureRegion, DisclosureRow, DisclosureSection } from './disclosure-section.component';

const disclosureControl = defineControl('disclosure', {
  state: { open: false },
  actions: { toggle: ({ open }) => ({ open: !open }) },
});

interface DisclosureRootProps {
  /** Present: you own the state (controlled). Absent: the disclosure runs
   *  itself from `defaultOpen` and reports through `onOpenChange`. */
  open?: boolean;
  defaultOpen?: boolean;
  /** `details.cancel()` keeps the section as it was. */
  onOpenChange?: (next: boolean, details: ChangeDetails) => void;
  style?: StyleProp<ViewStyle>;
  /** A `<Disclosure.Trigger>` and a `<Disclosure.Panel>` must be DIRECT
   *  children to take their slot; given a panel, it IS the body and stray
   *  children beside it are dropped. */
  children?: ReactNode;
}

function Root({ style, children, ...props }: Readonly<DisclosureRootProps>) {
  const [{ open, toggle }] = useControl(disclosureControl, props);
  const state = useMemo(() => ({ open, toggle, disabled: false }), [open, toggle]);
  return (
    <DisclosureSection state={state} parts={PARTS} style={style}>
      {children}
    </DisclosureSection>
  );
}

interface DisclosureTriggerProps {
  /** The section's heading. Its plain text names the row to assistive tech as
   *  well. */
  children: ReactNode;
  /** Names the row to assistive tech. It draws NOTHING: reach for it only where
   *  the heading has no plain text to be read. */
  label?: string;
}

/** What opens the section, and the rule above it. The whole row is the control:
 *  one D-pad stop, and the chevron is a face rather than a second target. */
function Trigger({ children, label }: Readonly<DisclosureTriggerProps>) {
  return (
    <DisclosureRow label={label ?? nameOf(children)}>
      <Text variant="overline" color="accentText">
        {children}
      </Text>
    </DisclosureRow>
  );
}

/** The region the trigger swaps in. It is unmounted while closed, so nothing
 *  inside it is reachable by a pointer, a screen reader or a D-pad. */
function Panel({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return <DisclosureRegion style={s.panel}>{children}</DisclosureRegion>;
}

const PARTS = { trigger: Trigger, panel: Panel };

const sDefinition = styles({ panel: { pt: 4 } });

/**
 * A collapsible section behind a divider header.
 *
 * ```tsx
 * <Disclosure.Root>
 *   <Disclosure.Trigger>Avance</Disclosure.Trigger>
 *   <Field.Root label="Endpoint" />
 * </Disclosure.Root>
 *
 * <Disclosure.Root defaultOpen>
 *   <Disclosure.Trigger>Avance</Disclosure.Trigger>
 *   <Disclosure.Panel>
 *     <Field.Root label="Endpoint" />
 *   </Disclosure.Panel>
 * </Disclosure.Root>
 * ```
 */
const Disclosure = { Root, Trigger, Panel };

export type { DisclosureRootProps, DisclosureTriggerProps };
export { Disclosure };
