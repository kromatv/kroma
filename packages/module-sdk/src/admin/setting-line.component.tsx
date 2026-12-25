import {
  Box,
  Focusable,
  Icon,
  styles,
  Text,
  useBreakpoint,
  useControlMetrics,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const TRAILING_SHARE = '55%';
const LABEL_ROOM = 120;
const WRAPPED_GAP = 8;
const s = styles({ link: { ':hover': { bg: 'tint/6' }, ':press': { bg: 'tint/10' } } });

interface SettingLineProps extends BelowProps {
  label: string;
  children: ReactNode;
}

interface BelowProps {
  hint?: string | null;
  note?: ReactNode;
}

function Below({ hint, note }: Readonly<BelowProps>) {
  return (
    <>
      {hint ? <SettingHint text={hint} /> : null}
      {note}
    </>
  );
}

/** A setting's hint, in full at every width. */
export function SettingHint({ text }: Readonly<{ text: string }>) {
  return (
    <Text variant="meta" color="textDim">
      {text}
    </Text>
  );
}

function Lead({ label, children }: Readonly<{ label: string; children?: ReactNode }>) {
  return (
    <Box grow={1} shrink={1} minW={0} gap={2}>
      <Text variant="label">{label}</Text>
      {children}
    </Box>
  );
}

interface LineProps {
  label: string;
  below: ReactNode;
  trailing: ReactNode;
}

function WideLine({ label, below, trailing }: Readonly<LineProps>) {
  const metrics = useControlMetrics();
  return (
    <Box row align="center" gap={metrics.gap} px={metrics.px} py={metrics.py} minH={metrics.height}>
      <Lead label={label}>{below}</Lead>
      <Box shrink={0} maxW={TRAILING_SHARE}>
        {trailing}
      </Box>
    </Box>
  );
}

function CompactLine({ label, below, trailing }: Readonly<LineProps>) {
  const metrics = useControlMetrics();
  return (
    <Box justify="center" gap={2} px={metrics.px} py={metrics.py} minH={metrics.height}>
      <Box row wrap align="center" gapX={metrics.gap} gapY={WRAPPED_GAP}>
        <Box grow={1} shrink={1} basis={0} minW={LABEL_ROOM}>
          <Text variant="label">{label}</Text>
        </Box>
        <Box shrink={1} minW={0} maxW="100%">
          {trailing}
        </Box>
      </Box>
      {below}
    </Box>
  );
}

function Line(props: Readonly<LineProps>) {
  return useBreakpoint() === 'base' ? <CompactLine {...props} /> : <WideLine {...props} />;
}

/** One setting as a settings list reads it: the label and its hint lead and
 *  the control trails, centred on them. On a compact width the control sits
 *  beside the label alone, or under it when the two do not fit, and the hint
 *  runs the whole width below. */
export function SettingLine({ label, hint, note, children }: Readonly<SettingLineProps>) {
  return <Line label={label} below={<Below hint={hint} note={note} />} trailing={children} />;
}

interface SettingLinkProps extends BelowProps {
  label: string;
  value: string;
  unset: boolean;
  onPress: () => void;
}

/** A setting edited somewhere else: the whole line is one press, and its value
 *  trails in a quieter ink with a chevron. */
export function SettingLink(props: Readonly<SettingLinkProps>) {
  const { label, hint, note, value, unset, onPress } = props;
  const trailing = (
    <Box row align="center" gap={6}>
      <Text color={unset ? 'textDim' : 'textMuted'} lines={1} shrink={1} minW={0}>
        {value}
      </Text>
      <Icon name="chevron-right" size={16} color="textDim" />
    </Box>
  );
  return (
    <Focusable label={`${label}: ${value}`} onPress={onPress} focusScale={1} style={s.link}>
      <Line label={label} below={<Below hint={hint} note={note} />} trailing={trailing} />
    </Focusable>
  );
}
