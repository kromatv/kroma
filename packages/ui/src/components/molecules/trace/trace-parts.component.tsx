import { Activity, type ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { INK, useTrace, useTraceItem, WASH } from './trace-context';

interface TraceMarkProps {
  /** A glyph, sized and inked for the step's tone. Media that is not a glyph,
   *  such as a `<Spinner>`, goes in as children instead. */
  name?: IconName;
  children?: ReactNode;
}

function Mark({ part, name, children }: Readonly<TraceMarkProps & { part: string }>) {
  const { shape } = useTrace(part);
  const { tone } = useTraceItem(part);
  return (
    <Box w={shape.glyph} center shrink={0}>
      {name ? <Icon name={name} size={shape.glyph} color={INK[tone].mark} /> : children}
    </Box>
  );
}

/** The mark before the title, naming the kind of step: a terminal, a file, a
 *  search. A face, read by nobody: the title says what happened. */
function Media(props: Readonly<TraceMarkProps>) {
  return <Mark part="Media" {...props} />;
}

/** The mark after the title: where a pressed line goes, a chevron or an
 *  arrow out of the app. */
function Trailing(props: Readonly<TraceMarkProps>) {
  return <Mark part="Trailing" {...props} />;
}

/** What happened, as one sentence on one line: "Ran pnpm install". Its plain
 *  text names a line that presses. */
function Title({ children }: Readonly<{ children: ReactNode }>) {
  const { shape } = useTrace('Title');
  const { tone } = useTraceItem('Title');
  return (
    <Text variant={shape.text} color={INK[tone].title} lines={1} shrink={1}>
      {children}
    </Text>
  );
}

/** The particular after the title: a diff stat, a duration, a count. It never
 *  truncates. */
function Detail({ children }: Readonly<{ children: ReactNode }>) {
  const { shape } = useTrace('Detail');
  useTraceItem('Detail');
  return (
    <Text variant={shape.text} color="textDim" shrink={0}>
      {children}
    </Text>
  );
}

interface TracePanelProps {
  /** Keep the detail mounted while the step is closed, so the steps nested in
   *  it keep their own open state. Hidden through `<Activity>`, so it leaves
   *  the D-pad ring. Defaults to false. */
  keepMounted?: boolean;
  /** What the step opens onto: a nested `<Trace.Root>`, an output, a list. A
   *  string is set in the step's muted type. */
  children?: ReactNode;
}

/** The detail a step opens onto, set in under its title. Unmounted while the
 *  step is closed. */
function Panel({ keepMounted = false, children }: Readonly<TracePanelProps>) {
  const { shape } = useTrace('Panel');
  const { open } = useTraceItem('Panel');
  if (!open && !keepMounted) {
    return null;
  }
  const body = (
    <Box ps={WASH + shape.glyph + shape.gap} pe={WASH} pb={shape.py}>
      {typeof children === 'string' ? (
        <Text variant={shape.text} color="textMuted">
          {children}
        </Text>
      ) : (
        children
      )}
    </Box>
  );
  return keepMounted ? <Activity mode={open ? 'visible' : 'hidden'}>{body}</Activity> : body;
}

export type { TraceMarkProps, TracePanelProps };
export { Detail, Media, Panel, Title, Trailing };
