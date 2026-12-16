import { Children, type ReactNode, useContext, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { type StyleScope, sharedStyle, sv, useStyleScope } from '#ui/core';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import {
  SHAPE,
  TraceContext,
  TraceItemContext,
  type TraceShape,
  type TraceTone,
  useTrace,
  WASH,
} from './trace-context';
import { Detail, Media, Panel, Title, Trailing } from './trace-parts.component';

const traceStepControl = defineControl('trace-step', {
  state: { open: false },
  actions: { toggle: ({ open }) => ({ open: !open }) },
});

interface TraceRootProps {
  /** How loud the steps read, defaulting to the list this one is nested in,
   *  then to the app's entry size (`KitProvider`). */
  size?: ControlSize;
  /** The `<Trace.Item>`s, in the order the work happened. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function Root({ size, children, style }: Readonly<TraceRootProps>) {
  const entryDefaults = useEntryDefaults();
  const outer = useContext(TraceContext);
  const shell = size ?? outer?.size ?? entryDefaults.size;
  const list = useMemo(() => ({ size: shell, shape: SHAPE[shell] }), [shell]);
  return (
    <TraceContext value={list}>
      <Box style={style}>{children}</Box>
    </TraceContext>
  );
}

interface TraceItemProps {
  /** Where the work stands, defaulting to `done`. The title says it too:
   *  "Running pnpm build", "Failed to run pnpm lint". */
  tone?: TraceTone;
  /** Present: you own whether the step's `<Trace.Panel>` shows (controlled).
   *  Absent: the step runs itself from `defaultOpen` and reports through
   *  `onOpenChange`. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (next: boolean, details: ChangeDetails) => void;
  /** Makes the whole line the control, one D-pad stop: a link, or what opens a
   *  dialog or a drawer. A step with a `<Trace.Panel>` opens that instead. */
  onPress?: () => void;
  /** A page outside the app: the line is a real link on the browser targets.
   *  Pass `onPress` too for a television, which has no document. */
  href?: string;
  /** Names a line that presses. Defaults to the plain text of its
   *  `<Trace.Title>`. */
  label?: string;
  /** The line's faces in the order they read: a `<Trace.Media>`, the
   *  `<Trace.Title>`, a `<Trace.Detail>`, a `<Trace.Trailing>`. A DIRECT
   *  `<Trace.Panel>` makes the line the control that opens it. */
  children?: ReactNode;
}

function wordsOf(node: ReactNode): string | undefined {
  const parts = Children.toArray(node);
  if (parts.length > 0 && parts.every((part) => typeof part !== 'object')) {
    return parts.join('');
  }
  return nameOf(node);
}

const titleOf = (line: ReactNode) => wordsOf(partsOf(line, Title)[0]?.props.children);

function Item({
  tone = 'done',
  onPress,
  href,
  label,
  children,
  ...state
}: Readonly<TraceItemProps>) {
  const [{ open, toggle }] = useControl(traceStepControl, state);
  const [panel, line] = useMemo(() => sortParts(children, Panel), [children]);
  const step = useMemo(() => ({ tone, open }), [tone, open]);
  const expands = panel.length > 0;
  return (
    <TraceItemContext value={step}>
      <Line
        label={label ?? titleOf(line)}
        press={expands ? toggle : onPress}
        href={expands ? undefined : href}
        expanded={expands ? open : undefined}
      >
        {line}
      </Line>
      {panel}
    </TraceItemContext>
  );
}

interface LineProps {
  label: string | undefined;
  press: (() => void) | undefined;
  href: string | undefined;
  expanded: boolean | undefined;
  children: ReactNode;
}

const lineOf = (shape: TraceShape, scope: StyleScope) =>
  sharedStyle(
    `trace:line:${shape.gap}:${shape.py}`,
    { row: true, align: 'center', gap: shape.gap, px: WASH, py: shape.py, radius: 'sm' },
    scope,
  );

function Line({ label, press, href, expanded, children }: Readonly<LineProps>) {
  const scope = useStyleScope();
  const { shape } = useTrace('Item');
  const style = lineOf(shape, scope);
  if (press === undefined && href === undefined) {
    return <Box style={style}>{children}</Box>;
  }
  return (
    <Focusable
      label={label}
      expanded={expanded}
      onPress={press}
      href={href}
      ring="inside"
      focusScale={1}
      sv={traceLine}
      style={style}
    >
      {children}
      {expanded === undefined ? null : (
        <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={shape.glyph} color="textDim" />
      )}
    </Focusable>
  );
}

const traceLine = sv({
  base: { _hover: { bg: 'tint/5' }, _focus: { bg: 'tint/8' } },
});

/**
 * The steps an agent took: a list of lines, each an icon, a title and the
 * particular after it. A line that holds a `<Trace.Panel>` opens onto its
 * detail; one with an `onPress` goes somewhere. Either way the whole line is
 * one D-pad stop, and a line that does neither is text.
 *
 * ```tsx
 * <Trace.Root>
 *   <Trace.Item>
 *     <Trace.Media name="search" />
 *     <Trace.Title>Searched for minimumReleaseAge</Trace.Title>
 *   </Trace.Item>
 *   <Trace.Item tone="error" defaultOpen>
 *     <Trace.Media name="terminal" />
 *     <Trace.Title>Failed to run pnpm --version</Trace.Title>
 *     <Trace.Panel>command not found: pnpm</Trace.Panel>
 *   </Trace.Item>
 * </Trace.Root>
 * ```
 */
const Trace = { Root, Item, Media, Title, Detail, Trailing, Panel };

export type { TraceTone } from './trace-context';
export type { TraceMarkProps, TracePanelProps } from './trace-parts.component';
export type { TraceItemProps, TraceRootProps };
export { Trace };
