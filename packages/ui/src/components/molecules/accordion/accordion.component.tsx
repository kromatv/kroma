import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import {
  DisclosureRegion,
  DisclosureRow,
  DisclosureSection,
} from '#ui/components/molecules/disclosure/disclosure-section.component';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { partsOf } from '#ui/lib/parts/parts';
import {
  type AccordionMultipleValueProps,
  type AccordionSingleValueProps,
  useAccordionControl,
} from './accordion-control.hook';

interface AccordionState {
  value: readonly string[];
  toggle: (value: string) => void;
  first: string | undefined;
}

const [AccordionContext, useAccordion] = partContext<AccordionState>('Accordion.Root');

const [ItemContext, useItem] = partContext<{ first: boolean }>('Accordion.Item');

interface AccordionRootBase {
  style?: StyleProp<ViewStyle>;
  /** The `<Accordion.Item>`s. Only DIRECT children are counted, which is how the
   *  first one knows to draw no rule above itself. */
  children?: ReactNode;
}

type AccordionSingleRootProps = AccordionRootBase & AccordionSingleValueProps;
type AccordionMultipleRootProps = AccordionRootBase & AccordionMultipleValueProps;
type AccordionRootProps = AccordionSingleRootProps | AccordionMultipleRootProps;

function Root(props: Readonly<AccordionRootProps>) {
  const { value, toggle } = useAccordionControl(props);
  const first = partsOf(props.children, Item)[0]?.props.value;
  const accordion = useMemo(() => ({ value, toggle, first }), [value, toggle, first]);
  return (
    <AccordionContext value={accordion}>
      <Box style={props.style}>{props.children}</Box>
    </AccordionContext>
  );
}

interface AccordionItemProps {
  value: string;
  /** Its trigger takes no press, so the item stays as it is. */
  disabled?: boolean;
  /** An `<Accordion.Trigger>` and an `<Accordion.Panel>` must be DIRECT
   *  children to take their slot; written without a panel, everything else is
   *  the panel. */
  children?: ReactNode;
}

/** One section: a trigger, and the panel it opens. */
function Item({ value, disabled = false, children }: Readonly<AccordionItemProps>) {
  const { value: open, toggle, first } = useAccordion('Item');
  const expanded = open.includes(value);
  const state = useMemo(
    () => ({ open: expanded, disabled, toggle: () => toggle(value) }),
    [expanded, disabled, toggle, value],
  );
  const item = useMemo(() => ({ first: first === value }), [first, value]);
  return (
    <ItemContext value={item}>
      <DisclosureSection state={state} parts={PARTS}>
        {children}
      </DisclosureSection>
    </ItemContext>
  );
}

interface AccordionTriggerProps {
  /** The item's heading. Its plain text names the row to assistive tech as
   *  well. */
  children: ReactNode;
  /** Names the row to assistive tech. It draws NOTHING: reach for it only where
   *  the heading has no plain text to be read. */
  label?: string;
}

/** The whole header row of an item, and the rule above it from the second item
 *  on: one D-pad stop, with the chevron as a face. */
function Trigger({ children, label }: Readonly<AccordionTriggerProps>) {
  const { first } = useItem('Trigger');
  return (
    <DisclosureRow label={label ?? nameOf(children)} ruled={!first}>
      <Text variant="label" shrink={1}>
        {children}
      </Text>
    </DisclosureRow>
  );
}

/** What the trigger opens. A string is set in the body role; anything else is
 *  drawn as it was written. Unmounted while closed. */
function Panel({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  useItem('Panel');
  return (
    <DisclosureRegion style={s.panel}>
      {typeof children === 'string' ? <Text color="textMuted">{children}</Text> : children}
    </DisclosureRegion>
  );
}

const PARTS = { trigger: Trigger, panel: Panel };

const sDefinition = styles({ panel: { pb: 16 } });

/**
 * A stack of sections, one open at a time or, under `multiple`, several. Each
 * item is a disclosure whose open state the Root holds.
 *
 * ```tsx
 * <Accordion.Root defaultValue="shipping">
 *   <Accordion.Item value="shipping">
 *     <Accordion.Trigger>What are your shipping options?</Accordion.Trigger>
 *     <Accordion.Panel>We offer standard, express and overnight shipping.</Accordion.Panel>
 *   </Accordion.Item>
 * </Accordion.Root>
 * ```
 */
const Accordion = { Root, Item, Trigger, Panel };

export type {
  AccordionItemProps,
  AccordionMultipleRootProps,
  AccordionRootProps,
  AccordionSingleRootProps,
  AccordionTriggerProps,
};
export { Accordion };
