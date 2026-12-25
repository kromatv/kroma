import type { AnySv } from '#ui/core';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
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

  if (disabled) {
    return <DisabledForm at={at} />;
  }
  const Form = FORMS[controlForm({ controlled: at.controlled, scoped, asChild })];
  return <Form at={at} />;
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
