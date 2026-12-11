import type { LogEntry } from '@kromatv/client/admin';
import { intlLocale } from '@kromatv/i18n';
import { TABULAR } from '@kromatv/module-sdk';
import { useLocaleDefault, useT } from '@kromatv/ui';
import { Box, type BoxProps, type ColorValue, MessageScroller, Row, Text } from '@kromatv/ui/kit';

interface Tone {
  bg: ColorValue;
  ink: ColorValue;
}

const INFO_TONE: Tone = { bg: 'tint/6', ink: 'textMuted' };

const LEVEL_TONE: Readonly<Record<string, Tone>> = {
  error: { bg: 'danger/15', ink: 'dangerHover' },
  warn: { bg: 'accentWash/15', ink: 'accentText' },
  info: INFO_TONE,
  debug: { bg: 'tint/4', ink: 'textDim' },
  trace: { bg: 'tint/4', ink: 'textDim' },
};

const LEVEL_W = 52;
const MESSAGE_MIN = 160;

interface Day {
  key: string;
  ts: number;
  entries: LogEntry[];
}

function byDay(entries: readonly LogEntry[]): Day[] {
  const days: Day[] = [];
  for (const entry of entries) {
    const key = new Date(entry.ts).toDateString();
    const last = days.at(-1);
    if (last?.key === key) {
      last.entries.push(entry);
    } else {
      days.push({ key, ts: entry.ts, entries: [entry] });
    }
  }
  return days;
}

function DayMark({ ts }: Readonly<{ ts: number }>) {
  const locale = useLocaleDefault();
  return (
    <Row align="center" gap={10} pb={4}>
      <Text variant="overline" color="textDim" shrink={0}>
        {new Date(ts).toLocaleDateString(intlLocale(locale), {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })}
      </Text>
      <Box flex minH={0} h={1} bg="tint/8" />
    </Row>
  );
}

function Source({ source }: Readonly<{ source: string }>) {
  if (source === 'core') {
    return null;
  }
  return (
    <Box shrink={0} maxW="100%" radius="xs" bg="accentSoft" px={6}>
      <Text variant="overline" color="accentText" lines={1}>
        {source.replace(/^dev\.kroma\./, '')}
      </Text>
    </Box>
  );
}

function LineStamp({ entry }: Readonly<{ entry: LogEntry }>) {
  const locale = useLocaleDefault();
  const time = new Date(entry.ts).toLocaleTimeString(intlLocale(locale), { hour12: false });
  const tone = LEVEL_TONE[entry.level] ?? INFO_TONE;
  return (
    <Row align="center" gap={10} shrink={0}>
      <Text variant="meta" font="mono" color="textDim" style={TABULAR}>
        {time}
      </Text>
      <Box w={LEVEL_W} radius="xs" bg={tone.bg} px={6}>
        <Text variant="overline" color={tone.ink} textAlign="center" lines={1}>
          {entry.level}
        </Text>
      </Box>
    </Row>
  );
}

function LogLine({ entry }: Readonly<{ entry: LogEntry }>) {
  return (
    <Box
      row={{ base: false, md: true }}
      align={{ base: 'stretch', md: 'flex-start' }}
      gap={{ base: 4, md: 10 }}
    >
      <LineStamp entry={entry} />
      <Row grow={1} shrink={1} wrap align="baseline" gapX={8} gapY={4} minW={0}>
        <Source source={entry.source} />
        <Text variant="meta" font="mono" color="textMuted" flex={1} minW={MESSAGE_MIN}>
          {entry.target ? (
            <Text font="mono" color="textDim">
              {entry.target}:{' '}
            </Text>
          ) : null}
          {entry.message}
        </Text>
      </Row>
    </Box>
  );
}

function DayLines({ day }: Readonly<{ day: Day }>) {
  return (
    <Box gap={8}>
      <DayMark ts={day.ts} />
      {day.entries.map((entry) => (
        <LogLine key={entry.seq} entry={entry} />
      ))}
    </Box>
  );
}

/** Draws `entries` newest last, a day at a time, in a pane `height` tall that
 *  opens on the newest line. With `follow`, it keeps to the newest line as
 *  lines arrive, until the reader scrolls away. */
export function LogLines({
  entries,
  height,
  follow = false,
}: Readonly<{ entries: readonly LogEntry[]; height: BoxProps['h']; follow?: boolean }>) {
  const t = useT();
  return (
    <Box h={height}>
      <MessageScroller.Root autoScroll={follow} label={t('admin.logsTitle')}>
        {byDay(entries).map((day) => (
          <MessageScroller.Item key={day.key} id={day.key}>
            <DayLines day={day} />
          </MessageScroller.Item>
        ))}
        <MessageScroller.Jump />
      </MessageScroller.Root>
    </Box>
  );
}
