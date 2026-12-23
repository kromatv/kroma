// The one focusable primitive: a node of the spatial navigator, never a
// natively focusable view.
//
// Ring and scale are applied to the SAME element, because a box-shadow scales
// with its element's transform: ring one view but scale a child and the outline
// visibly detaches from the artwork it outlines.

import type { AnySv } from '#ui/core';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusRingPartProvider } from '#ui/lib/focus-ring/focus-ring-part';
import { controlForm } from '#ui/lib/press/control-form';
import { DisabledForm } from './focusable-disabled.component';
import { LinkForm } from './focusable-link.component';
import { NavigatorForm } from './focusable-navigator.component';
import { HostedForm, TouchForm } from './focusable-touch.component';
import type { FocusableProps } from './focusable-types';
import { useControl } from './use-control.hook';

const FORMS = { hosted: HostedForm, link: LinkForm, navigator: NavigatorForm, touch: TouchForm };

function Focusable<R extends AnySv = AnySv>(props: Readonly<FocusableProps<R>>) {
  const at = useControl(props);
  const scoped = useInsideFocusScope();
  const { asChild = false, disabled = false } = props;

  // A disabled control is not a node at all, so the remote walks straight past
  // it rather than stopping on something that does nothing.
  if (disabled) {
    return <DisabledForm at={at} />;
  }
  const Form = FORMS[controlForm({ controlled: at.controlled, scoped, asChild })];
  return (
    <FocusRingPartProvider value={at.look.ring.part}>
      <Form at={at} />
    </FocusRingPartProvider>
  );
}

export type { Delegate } from './focusable-delegate';
export { delegateOf } from './focusable-delegate';
export type {
  FocusableProps,
  FocusCurrent,
  FocusHandle,
  FocusState,
  HostElement,
} from './focusable-types';
export { Focusable };
