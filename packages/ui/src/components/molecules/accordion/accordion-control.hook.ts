import { useMemo } from 'react';
import { type ChangeDetails, type ControlOf, useControl } from '#ui/lib/control';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { accordionControl, NONE } from './accordion-control';
import { reportOneOrMany } from '#ui/lib/parts/one-or-many';

interface AccordionSingleValueProps {
  multiple?: false;
  /** The open item's value. '' is "none open". */
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string, details: ChangeDetails) => void;
}

interface AccordionMultipleValueProps {
  /** Opening an item leaves the others as they are. */
  multiple: true;
  value?: readonly string[];
  defaultValue?: readonly string[];
  onValueChange?: (next: string[], details: ChangeDetails) => void;
}

type AccordionValueProps = AccordionSingleValueProps | AccordionMultipleValueProps;

function listOf(value: string | readonly string[] | undefined): readonly string[] | undefined {
  if (typeof value !== 'string') {
    return value;
  }
  return value === '' ? NONE : [value];
}

/** The accordion's control, from props that hold one value or, under
 *  `multiple`, a list of them. */
function useAccordionControl(
  props: Readonly<AccordionValueProps>,
): ControlOf<typeof accordionControl> {
  const value = useMemo(() => listOf(props.value), [props.value]);
  const onValueChange = useStableCallback((next: readonly string[], details: ChangeDetails) => {
    reportOneOrMany(props, next, details);
  });
  const [control] = useControl(accordionControl, {
    value,
    defaultValue: listOf(props.defaultValue) ?? NONE,
    onValueChange,
    multiple: props.multiple ?? false,
  });
  return control;
}

export type { AccordionMultipleValueProps, AccordionSingleValueProps, AccordionValueProps };
export { useAccordionControl };
