import { tmdbKindOf } from '@kromatv/client/discovery';
import type { CalendarEntry } from '@kromatv/client/requests';
import {
  daysFromToday,
  episodeTag,
  relativeAirDate,
  sentenceCase,
  shortDayLabel,
} from '@kromatv/core';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import {
  Box,
  Focusable,
  Icon,
  Row,
  Skeleton,
  Surface,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { PosterArt } from '#admin/shared/titles/poster-art.component';
import {
  type CalendarMonth,
  calendarMonths,
  type DatedEntry,
} from '#admin/features/requests/upcoming-months';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const IMMINENT_DAYS = 7;
const POLL_MS = 60_000;
const PLACEHOLDERS = [0, 1, 2, 3, 4];
const SOON = { day: 'accent', when: 'accent/80' } as const;
const LATER = { day: 'text', when: 'textDim' } as const;

const sDefinition = styles({
  head: { row: true, align: 'center', gap: 16, flex: true, minW: 0 },
});

/** What a calendar row says under its title: the year and `tag`, the episode
 *  or the film, and whether its file is already secured. */
export function UpcomingEntryMeta({ entry, tag }: Readonly<{ entry: CalendarEntry; tag: string }>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textDim" mt={2}>
        {[entry.year ? String(entry.year) : '', tag].filter(Boolean).join(' · ')}
      </Text>
      {entry.status === 'grabbed' ? (
        <Row gap={4} mt={4}>
          <Icon name="checks" size={13} thickness={1.9} color="success" />
          <Text variant="meta" color="success">
            {t('requests.securedShort')}
          </Text>
        </Row>
      ) : null}
    </>
  );
}

/** The day an entry airs and, where the engine can say it, how far off it is,
 *  in the accent within a week. */
export function UpcomingAirDate({ airDate }: Readonly<{ airDate: string }>) {
  const locale = useLocale();
  const days = daysFromToday(airDate);
  const tone = days >= 0 && days <= IMMINENT_DAYS ? SOON : LATER;
  const when = relativeAirDate(airDate, locale);
  return (
    <Box align="flex-end" shrink={0}>
      <Text variant="label" color={tone.day}>
        {shortDayLabel(airDate, locale)}
      </Text>
      {when ? (
        <Text variant="meta" color={tone.when}>
          {sentenceCase(when, locale)}
        </Text>
      ) : null}
    </Box>
  );
}

function CalendarRow({ entry }: Readonly<{ entry: DatedEntry }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const tag = episodeTag(entry) || t('requests.movieLabel');
  return (
    <Surface pad="none" radius="xl" border="border" overflow="hidden">
      <Row align="center" gap={16} p={14}>
        <AdminLink
          to="/discover/$type/$tmdbId"
          params={{ type: tmdbKindOf(entry.kind), tmdbId: String(entry.tmdbId) }}
        >
          <Focusable label={`${entry.title} · ${tag}`} style={s.head}>
            <PosterArt url={entry.posterUrl} title={entry.title} w={46} h={68} radius="sm" />
            <Box minW={0} shrink={1}>
              <Text variant="label" lines={1}>
                {entry.title}
              </Text>
              <UpcomingEntryMeta entry={entry} tag={tag} />
            </Box>
            <Box flex />
            <UpcomingAirDate airDate={entry.airDate} />
          </Focusable>
        </AdminLink>
      </Row>
    </Surface>
  );
}

function CalendarSkeleton() {
  return (
    <Box mt={24} gap={10}>
      {PLACEHOLDERS.map((row) => (
        <Skeleton key={row} h={96} radius="xl" />
      ))}
    </Box>
  );
}

type EntryRow = ComponentType<{ entry: DatedEntry }>;

function MonthBlock({ month, Entry }: Readonly<{ month: CalendarMonth; Entry: EntryRow }>) {
  return (
    <Box>
      <Text variant="overline" color="textDim" mt={28} mb={10} accessibilityRole="header">
        {month.label}
      </Text>
      <Box gap={10}>
        {month.items.map((entry) => (
          <Entry
            key={`${entry.requestId}:${entry.season ?? 0}:${entry.episode ?? 0}`}
            entry={entry}
          />
        ))}
      </Box>
    </Box>
  );
}

interface MonthsProps {
  entries: readonly CalendarEntry[] | null;
  Entry: EntryRow;
}

/** The calendar month by month, each dated entry drawn by `Entry`: a skeleton
 *  while `entries` is null, and a note when it holds none. */
export function UpcomingMonths({ entries, Entry }: Readonly<MonthsProps>) {
  const locale = useLocale();
  if (entries === null) {
    return <CalendarSkeleton />;
  }
  if (entries.length === 0) {
    return <EmptyNote icon="calendar-clock" title="requests.calendarEmpty" />;
  }
  return calendarMonths(entries, locale).map((month) => (
    <MonthBlock key={month.key} month={month} Entry={Entry} />
  ));
}

/** What is due to land, month by month: the reader's requests, and for a
 *  library manager the titles the server follows too. */
export function UpcomingList() {
  const { client } = useAdminHost();
  const { data } = usePoll(
    ['admin', 'requests', 'calendar'],
    () => client.requests.calendar({ mine: true }),
    POLL_MS,
  );
  return <UpcomingMonths entries={data} Entry={CalendarRow} />;
}
