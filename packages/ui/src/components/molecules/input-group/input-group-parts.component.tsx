import { type ReactNode, useEffect, useRef } from 'react';
import type { TextInput, ViewStyle } from 'react-native';
import { Button, type ButtonProps } from '#ui/components/atoms/button';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { TextArea, type TextAreaProps } from '#ui/components/atoms/text-area';
import { TextField, type TextFieldProps } from '#ui/components/atoms/text-field';
import { sharedStyle, useStyleScope } from '#ui/core';
import { nestedRadius } from '#ui/core/tokens';
import type { Radius } from '#ui/core/tokens/layout';
import { controlRadius } from '#ui/lib/field/field-shell';
import { INSET, type InputGroupContext, useAddonSlot, useInputGroup } from './input-group-context';

// The shell's metrics, as the defaults the entry draws itself with. Written
// BEFORE the caller's props, so a call site can still override one.
function shellProps(group: InputGroupContext) {
  return {
    size: group.size,
    flex: 1,
    minW: 0,
    flat: true,
    ps: group.padStart,
    pe: group.padEnd,
    invalid: group.invalid,
  } as const;
}

interface EntryOwn {
  label?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

// The name and the focus reporting the shell owns. Written AFTER the caller's
// props: the shell has to hear every focus, so an entry with its own handler
// gets both rather than replacing this one.
function shellWiring(group: InputGroupContext, own: Readonly<EntryOwn>) {
  return {
    label: own.label ?? group.label,
    onFocus: () => {
      group.onFocusChange(true);
      own.onFocus?.();
    },
    onBlur: () => {
      group.onFocusChange(false);
      own.onBlur?.();
    },
  };
}

/** The entry, stripped of the shell it usually draws: that belongs to Root. A
 *  caller's `entryRef` is the one the shell focuses through too. */
function GroupInput(props: Readonly<Omit<TextFieldProps, 'size'>>) {
  const group = useInputGroup('Input');
  const { registerFocus } = group;
  const own = useRef<TextInput>(null);
  const entry = props.entryRef ?? own;
  useEffect(() => registerFocus(() => entry.current?.focus()), [registerFocus, entry]);
  return (
    <TextField {...shellProps(group)} {...props} {...shellWiring(group, props)} entryRef={entry} />
  );
}

/** The multi-line entry, and the one the block addons are for. */
function GroupTextarea(props: Readonly<Omit<TextAreaProps, 'size'>>) {
  const group = useInputGroup('Textarea');
  return <TextArea {...shellProps(group)} {...props} {...shellWiring(group, props)} />;
}

/** What a control inside the shell measures: the shell's height minus its
 *  inset, the concentric corner, and the pull-in an inline addon needs. */
function useInShell(part: string): { box: number; radius: Radius; pull: ViewStyle } {
  const scope = useStyleScope();

  const { metrics } = useInputGroup(part);
  const slot = useAddonSlot();
  const by = -(metrics.py - INSET);
  const edge = slot?.edge ? slot.align : null;
  return {
    box: metrics.height - INSET * 2,
    radius: nestedRadius(controlRadius(metrics, scope), INSET),
    pull: {
      ...(edge === 'inline-start' ? { marginStart: by } : null),
      ...(edge === 'inline-end' ? { marginEnd: by } : null),
    },
  };
}

/** A labelled button that lives inside the shell. */
function GroupButton({ style, ...props }: Readonly<ButtonProps>) {
  const scope = useStyleScope();

  const at = useInShell('Button');
  const shape = sharedStyle(
    `input-group:button:${at.box}:${at.radius}:${JSON.stringify(at.pull)}`,
    {
      minHeight: at.box,
      paddingTop: 0,
      paddingBottom: 0,
      paddingStart: 12,
      paddingEnd: 12,
      borderRadius: at.radius,
      ...at.pull,
    },
    scope,
  );
  return <Button variant="ghost" size="sm" {...props} style={[shape, style]} />;
}

/** The icon-only one: its `label` is the accessible name, not visible text. */
function GroupIconButton({ style, ...props }: Readonly<IconButtonProps>) {
  const at = useInShell('IconButton');
  return (
    <IconButton
      variant="ghost"
      diameter={at.box}
      radius={at.radius}
      {...props}
      style={[at.pull, style]}
    />
  );
}

/** Unit text inside an addon. */
function GroupText({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Text variant="meta" color="textDim">
      {children}
    </Text>
  );
}

export { GroupButton, GroupIconButton, GroupInput, GroupText, GroupTextarea };
