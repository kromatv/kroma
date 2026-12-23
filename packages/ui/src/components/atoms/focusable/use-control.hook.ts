import { useRef } from 'react';
import type { View } from 'react-native';
import type { AnySv } from '#ui/core';
import { useFocusServices } from '#ui/lib/focus/focus-services-context';
import { contentFor } from './focusable-delegate';
import type { FocusableProps } from './focusable-types';
import { useControlFocus } from './use-control-focus.hook';
import { useControlHost } from './use-control-host.hook';
import { useControlLook } from './use-control-look.hook';
import { useControlPress } from './use-control-press.hook';
import { usePointerHover } from './use-pointer-hover.hook';

/** Everything the forms of a <Focusable> draw from. */
export function useControl<R extends AnySv>(props: Readonly<FocusableProps<R>>) {
  const box = useRef<View>(null);
  const services = useFocusServices();
  const host = useControlHost(props, box);
  const focus = useControlFocus(props, services, box);
  const press = useControlPress(props, host.role, services.mirror);
  const pointer = usePointerHover(props.onHoverIn, props.onHoverOut);
  const { focused } = focus;
  const { hovered } = pointer;
  const look = useControlLook(props, { focused, hovered, source: services.source, box });
  const { children, onLongPress, delayLongPress, onKey, preferred, hitSlop } = props;
  return {
    host,
    focus,
    press,
    pointer,
    look,
    children,
    content: contentFor(Boolean(props.asChild), children),
    controlled: props.focused !== undefined,
    mirror: services.mirror,
    onLongPress,
    delayLongPress,
    onKey,
    preferred,
    hitSlop,
  };
}

/** @see useControl */
export type ControlAt = ReturnType<typeof useControl>;
