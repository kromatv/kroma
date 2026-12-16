import type { LogEntry } from '@kromatv/client/admin';
import { intlLocale } from '@kromatv/i18n';
import { useLocaleDefault, useT } from '@kromatv/ui';
import {
  Box,
  type BoxProps,
  Divider,
  MessageScroller,
  Row,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { Fragment } from 'react';
import { LogLine } from '#admin/shared/logs/log-line.component';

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

function DayLines({ day }: Readonly<{ day: Day }>) {
  const phone = useBreakpoint() === 'base';
  return (
    <Box gap={phone ? 12 : 8}>
      <DayMark ts={day.ts} />
      {day.entries.map((entry, index) => (
        <Fragment key={entry.seq}>
          {phone && index > 0 ? <Divider color="tint/6" /> : null}
          <LogLine entry={entry} />
        </Fragment>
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
