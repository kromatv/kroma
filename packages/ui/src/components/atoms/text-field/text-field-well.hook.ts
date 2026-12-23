import { useFrostCoat } from '#ui/components/atoms/frost';
import { useStyleScope } from '#ui/core';
import { fieldShell, useControlMetrics } from '#ui/lib/field/field-shell';
import { useFocusWithin } from '#ui/lib/focus/focus-within.hook';
import { useGroupMember } from '#ui/lib/parts/group-shape';
import { useAskedStyle } from '#ui/lib/style/asked-style.hook';
import type { TextFieldProps } from './text-field-props';

/** The well a field sits in, the ring it wears, and the shape it takes among
 *  the members of a <ButtonGroup>. */
export function useFieldWell(props: Readonly<TextFieldProps>) {
  const { flat = false, invalid = false } = props;
  const scope = useStyleScope();
  const group = useGroupMember(props.onFocus, props.onBlur);
  const within = useFocusWithin(group.onFocus, group.onBlur);
  const metrics = useControlMetrics(props.size ?? group.size ?? undefined);
  const shell = fieldShell(metrics, { flat, focused: within.focused, invalid }, scope);
  const { asked } = useAskedStyle(shell.box);
  const frost = useFrostCoat([asked, shell.edge, props.style], { on: !flat });
  return {
    metrics,
    within,
    box: shell.box,
    coat: frost.layer,
    style: [shell.edge, group.style, props.style, frost.style],
  };
}
