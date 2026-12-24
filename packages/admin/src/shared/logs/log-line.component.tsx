import type { LogEntry } from '@kromatv/client/admin';
import { intlLocale } from '@kromatv/i18n';
import { TABULAR } from '@kromatv/module-sdk';
import { useLocaleDefault } from '@kromatv/ui';
import { Box, type ColorValue, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import { useModuleName } from '#admin/shared/module-api/module-name.hook';
import { lineParts, shortTarget } from '#admin/shared/logs/log-line-parts';

interface Tone {
  bg: ColorValue;
  ink: ColorValue;
  text: ColorValue;
}

const INFO_TONE: Tone = { bg: 'tint/6', ink: 'textMuted', text: 'textMuted' };
const QUIET_TONE: Tone = { bg: 'tint/4', ink: 'textDim', text: 'textDim' };

const LEVEL_TONE: Readonly<Record<string, Tone>> = {
  error: { bg: 'danger/15', ink: 'dangerHover', text: 'text' },
  warn: { bg: 'accentWash/15', ink: 'accentText', text: 'text' },
  info: INFO_TONE,
  debug: QUIET_TONE,
  trace: QUIET_TONE,
};

const LEVEL_W = 60;
const LEVEL_H = 20;
const MESSAGE_MIN = 160;

function toneOf(level: string): Tone {
  return LEVEL_TONE[level] ?? INFO_TONE;
}

function Clock({ ts }: Readonly<{ ts: number }>) {
  const locale = useLocaleDefault();
  return (
    <Text variant="meta" font="mono" color="textDim" style={TABULAR} shrink={0}>
      {new Date(ts).toLocaleTimeString(intlLocale(locale), { hour12: false })}
    </Text>
  );
}

function Level({ level }: Readonly<{ level: string }>) {
  const tone = toneOf(level);
  return (
    <Box w={LEVEL_W} h={LEVEL_H} shrink={0} center radius="xs" bg={tone.bg} px={6}>
      <Text variant="overline" color={tone.ink} textAlign="center" lines={1}>
        {level}
      </Text>
    </Box>
  );
}

function Source({ source }: Readonly<{ source: string }>) {
  const moduleName = useModuleName();
  if (source === 'core') {
    return null;
  }
  return (
    <Box shrink={0} maxW="100%" radius="xs" bg="accentSoft" px={6}>
      <Text variant="meta" color="accentText" lines={1}>
        {moduleName(source) ?? source}
      </Text>
    </Box>
  );
}

function Target({ target }: Readonly<{ target: string }>) {
  if (!target) {
    return null;
  }
  return (
    <Text variant="meta" font="mono" color="textDim" lines={1} shrink={1} minW={0}>
      {target}
    </Text>
  );
}

function PhoneLine({ entry }: Readonly<{ entry: LogEntry }>) {
  const parts = lineParts(entry);
  return (
    <Box gap={6}>
      <Row align="center" gap={8} minW={0}>
        <Clock ts={entry.ts} />
        <Level level={entry.level} />
        <Source source={entry.source} />
        <Target target={shortTarget(parts.target)} />
      </Row>
      <Text variant="meta" font="mono" color={toneOf(entry.level).text}>
        {parts.message}
      </Text>
    </Box>
  );
}

function WideLine({ entry }: Readonly<{ entry: LogEntry }>) {
  const parts = lineParts(entry);
  return (
    <Row align="flex-start" gap={12}>
      <Row align="center" gap={10} shrink={0}>
        <Clock ts={entry.ts} />
        <Level level={entry.level} />
      </Row>
      <Row grow={1} shrink={1} wrap align="baseline" gapX={8} gapY={4} minW={0}>
        <Source source={entry.source} />
        <Text
          variant="meta"
          font="mono"
          color={toneOf(entry.level).text}
          flex={1}
          minW={MESSAGE_MIN}
        >
          {parts.target ? (
            <Text variant="meta" font="mono" color="textDim">
              {parts.target}:{' '}
            </Text>
          ) : null}
          {parts.message}
        </Text>
      </Row>
    </Row>
  );
}

/** One log line: its time, level, source and message. Where there is room the
 *  time and level keep to a column beside the message; on a phone they head
 *  the line, with where it came from, and the message takes the width under
 *  them. */
export function LogLine({ entry }: Readonly<{ entry: LogEntry }>) {
  if (useBreakpoint() === 'base') {
    return <PhoneLine entry={entry} />;
  }
  return <WideLine entry={entry} />;
}
