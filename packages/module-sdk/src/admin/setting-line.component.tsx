import { useT } from '@kromatv/ui';
import {
  Box,
  ExpandableText,
  Focusable,
  Icon,
  Text,
  useBreakpoint,
  useControlMetrics,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const TRAILING_SHARE = '55%';
const HINT_LINES = 3;
const LABEL_ROOM = 144;
const WRAPPED_GAP = 8;
const PRESSED_WASH = { hover: { bg: 'tint/6' }, press: { bg: 'tint/10' } } as const;

interface SettingLineProps {
  label: string;
  hint?: string | null;
  note?: ReactNode;
  children: ReactNode;
}

/** A setting's hint: whole where there is room, three lines on a compact width
 *  with a press that opens the rest in place. */
export function SettingHint({ text }: Readonly<{ text: string }>) {
  const t = useT();
  if (useBreakpoint() === 'base') {
    return (
      <ExpandableText
        variant="meta"
        color="textDim"
        lines={HINT_LINES}
        moreLabel={t('admin.hintMore')}
      >
        {text}
      </ExpandableText>
    );
  }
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
 *  runs the whole width below, three lines with the rest opened in place. */
export function SettingLine({ label, hint, note, children }: Readonly<SettingLineProps>) {
  const below = (
    <>
      {hint ? <SettingHint text={hint} /> : null}
      {note}
    </>
  );
  return <Line label={label} below={below} trailing={children} />;
}

interface SettingLinkProps {
  label: string;
  hint?: string | null;
  value: string;
  unset: boolean;
  onPress: () => void;
}

/** A setting edited somewhere else: the whole line is one press, and its value
 *  trails in a quieter ink with a chevron. The hint keeps to three lines, since
 *  what the press opens says the rest. */
export function SettingLink({ label, hint, value, unset, onPress }: Readonly<SettingLinkProps>) {
  const below = hint ? (
    <Text variant="meta" color="textDim" lines={HINT_LINES}>
      {hint}
    </Text>
  ) : null;
  const trailing = (
    <Box row align="center" gap={6}>
      <Text color={unset ? 'textDim' : 'textMuted'} lines={1} shrink={1} minW={0}>
        {value}
      </Text>
      <Icon name="chevron-right" size={16} color="textDim" />
    </Box>
  );
  return (
    <Focusable label={`${label}: ${value}`} onPress={onPress} focusScale={1} states={PRESSED_WASH}>
      <Line label={label} below={below} trailing={trailing} />
    </Focusable>
  );
}
