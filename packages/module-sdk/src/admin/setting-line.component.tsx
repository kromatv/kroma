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
const HINT_LINES = 2;
const PRESSED_WASH = { hover: { bg: 'tint/6' }, press: { bg: 'tint/10' } } as const;

interface SettingLineProps {
  label: string;
  hint?: string | null | undefined;
  note?: ReactNode;
  children: ReactNode;
}

/** A setting's hint: whole where there is room, two lines on a compact width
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

function Line({ lead, trailing }: Readonly<{ lead: ReactNode; trailing: ReactNode }>) {
  const metrics = useControlMetrics();
  return (
    <Box row align="center" gap={metrics.gap} px={metrics.px} py={metrics.py} minH={metrics.height}>
      {lead}
      <Box shrink={0} maxW={TRAILING_SHARE}>
        {trailing}
      </Box>
    </Box>
  );
}

/** One setting on one line at every width, as a phone's settings list reads it:
 *  the label and its hint lead, the control trails, centred on them. On a
 *  compact width the hint keeps to two lines and opens the rest in place. */
export function SettingLine({ label, hint, note, children }: Readonly<SettingLineProps>) {
  const lead = (
    <Lead label={label}>
      {hint ? <SettingHint text={hint} /> : null}
      {note}
    </Lead>
  );
  return <Line lead={lead} trailing={children} />;
}

interface SettingLinkProps {
  label: string;
  hint?: string | null | undefined;
  value: string;
  unset: boolean;
  onPress: () => void;
}

/** A setting edited somewhere else: the whole line is one press, and its value
 *  trails in a quieter ink with a chevron. The hint keeps to two lines, since
 *  what the press opens says the rest. */
export function SettingLink({ label, hint, value, unset, onPress }: Readonly<SettingLinkProps>) {
  const lead = (
    <Lead label={label}>
      {hint ? (
        <Text variant="meta" color="textDim" lines={HINT_LINES}>
          {hint}
        </Text>
      ) : null}
    </Lead>
  );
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
      <Line lead={lead} trailing={trailing} />
    </Focusable>
  );
}
