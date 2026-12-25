import { useMemo } from 'react';
import { type ChangeDetails, type ControlOf, useControl } from '#ui/lib/control';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { accordionControl } from './accordion-control';
import { listOf, reportOneOrMany } from '#ui/lib/parts/one-or-many';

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

/** The accordion's control, from props that hold one value or, under
 *  `multiple`, a list of them. */
function useAccordionControl(
  props: Readonly<AccordionValueProps>,
): ControlOf<typeof accordionControl> {
  const value = useMemo(
    () => (props.value === undefined ? undefined : listOf(props.value)),
    [props.value],
  );
  const onValueChange = useStableCallback((next: readonly string[], details: ChangeDetails) => {
    reportOneOrMany(props, next, details);
  });
  const [control] = useControl(accordionControl, {
    value,
    defaultValue: listOf(props.defaultValue ?? ''),
    onValueChange,
    multiple: props.multiple ?? false,
  });
  return control;
}

export type { AccordionMultipleValueProps, AccordionSingleValueProps, AccordionValueProps };
export { useAccordionControl };
