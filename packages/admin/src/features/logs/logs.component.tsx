import type { LogsView } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Row, Select, Surface, Switch, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { FilterTrigger } from '#admin/shared/console/filter-trigger.component';
import { LogLines } from '#admin/shared/logs/log-lines.component';
import { useModuleName } from '#admin/shared/module-api/module-name.hook';
import { RealtimeBadge } from '#admin/shared/page/realtime-badge.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';
import { useSearchText } from '#admin/shared/console/use-search-text.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { Polled } from '#admin/shared/page/poll-status.component';

type LevelFilter = 'all' | 'info' | 'warn' | 'error';

const LEVELS: readonly { value: LevelFilter; labelKey: MessageKey }[] = [
  { value: 'all', labelKey: 'logs.levelAll' },
  { value: 'info', labelKey: 'logs.levelInfo' },
  { value: 'warn', labelKey: 'logs.levelWarn' },
  { value: 'error', labelKey: 'logs.levelError' },
];

const ALL = 'all';
const POLL_MS = 3000;
const LIMIT = 1000;
const PANE = { base: 520, md: 640 };

interface Query {
  level: LevelFilter;
  source: string;
  q: string;
}

function useLogs({ level, source, q }: Query) {
  const { client } = useAdminHost();
  return usePoll(
    ['admin', 'logs', level, source, q],
    () =>
      client.admin.logs({
        level: level === ALL ? undefined : level,
        source: source === ALL ? undefined : source,
        q: q || undefined,
        limit: LIMIT,
      }),
    POLL_MS,
  );
}

function useSourceLabel() {
  const t = useT();
  const moduleName = useModuleName();
  return (source: string) => {
    if (source === ALL) {
      return t('logs.allSources');
    }
    return source === 'core' ? t('logs.sourceCore') : (moduleName(source) ?? source);
  };
}

interface SourceProps {
  source: string;
  known: readonly string[];
  onChange: (source: string) => void;
}

function SourcePicker({ source, known, onChange }: Readonly<SourceProps>) {
  const t = useT();
  const label = useSourceLabel();
  const missing = source !== ALL && !known.includes(source) ? [source] : [];
  return (
    <Select.Root label={t('logs.allSources')} value={source} onValueChange={onChange}>
      <FilterTrigger />
      {[ALL, ...known, ...missing].map((option) => (
        <Select.Item key={option} value={option} label={label(option)} />
      ))}
    </Select.Root>
  );
}

function FollowSwitch({
  on,
  onChange,
}: Readonly<{ on: boolean; onChange: (on: boolean) => void }>) {
  const t = useT();
  return (
    <Row between gap={8}>
      <Text variant="meta" color="textMuted">
        {t('logs.follow')}
      </Text>
      <Switch checked={on} onCheckedChange={onChange} label={t('logs.follow')} />
    </Row>
  );
}

function LogsBody({ entries, follow }: Readonly<Pick<LogsView, 'entries'> & { follow: boolean }>) {
  if (entries.length === 0) {
    return <EmptyNote icon="terminal-2" title="logs.empty" />;
  }
  return (
    <Surface elevated pad="none" radius="xl" border="border" overflow="hidden">
      <LogLines entries={entries} height={PANE} follow={follow} />
    </Surface>
  );
}

function LogsHeader() {
  const t = useT();
  return (
    <ConsoleHeader
      title={t('admin.logsTitle')}
      subtitle={t('admin.logsSub')}
      aside={<RealtimeBadge />}
    />
  );
}

function useShownSource(source: string | undefined, onChange?: (source: string) => void) {
  const [own, setOwn] = useState(ALL);
  const pick = (next: string) => {
    setOwn(next);
    onChange?.(next);
  };
  return { shown: source ?? own, pick };
}

function useFilters(source: string | undefined, onSourceChange?: (source: string) => void) {
  const { shown, pick } = useShownSource(source, onSourceChange);
  const [level, setLevel] = useState<LevelFilter>(ALL);
  const [follow, setFollow] = useState(true);
  const search = useSearchText();
  const pickLevel = (next: string) => {
    const choice = LEVELS.find((option) => option.value === next);
    if (choice) {
      setLevel(choice.value);
    }
  };
  return { shown, pick, level, pickLevel, follow, setFollow, search };
}

type Filters = ReturnType<typeof useFilters>;

function narrowedBy(filters: Filters): number {
  return Number(filters.level !== ALL) + Number(filters.shown !== ALL) + Number(!filters.follow);
}

function LevelPicker({ filters }: Readonly<{ filters: Filters }>) {
  const t = useT();
  return (
    <Select.Root label={t('logs.levelAll')} value={filters.level} onValueChange={filters.pickLevel}>
      <FilterTrigger />
      {LEVELS.map((choice) => (
        <Select.Item key={choice.value} value={choice.value} label={t(choice.labelKey)} />
      ))}
    </Select.Root>
  );
}

function LogsFilters({ filters, known }: Readonly<{ filters: Filters; known: readonly string[] }>) {
  const t = useT();
  const reset = () => {
    filters.pickLevel(ALL);
    filters.pick(ALL);
    filters.setFollow(true);
  };
  return (
    <ConsoleFilters.Root active={narrowedBy(filters)} onReset={reset}>
      <ConsoleFilters.Item label={t('logs.level')}>
        <LevelPicker filters={filters} />
      </ConsoleFilters.Item>
      <ConsoleFilters.Item label={t('logs.source')}>
        <SourcePicker source={filters.shown} known={known} onChange={filters.pick} />
      </ConsoleFilters.Item>
      <FollowSwitch on={filters.follow} onChange={filters.setFollow} />
    </ConsoleFilters.Root>
  );
}

function LogsToolbar({ filters, known }: Readonly<{ filters: Filters; known: readonly string[] }>) {
  const t = useT();
  return (
    <Box mt={8} mb={16}>
      <ConsoleToolbar
        search={
          <ConsoleSearch
            value={filters.search.typed}
            onChange={filters.search.setTyped}
            placeholder={t('logs.searchPlaceholder')}
          />
        }
        filters={<LogsFilters filters={filters} known={known} />}
      />
    </Box>
  );
}

interface LogsScreenProps {
  /** The lines shown: `core`, a module id, or `all`. Left out, the page keeps
   *  its own choice, starting with every source. */
  source?: string;
  onSourceChange?: (source: string) => void;
}

/** The server's recent log lines, the core's and every module's, filtered by
 *  level, source and text, and following the newest line while it is on. */
export function LogsScreen({ source, onSourceChange }: Readonly<LogsScreenProps>) {
  const filters = useFilters(source, onSourceChange);
  const poll = useLogs({ level: filters.level, source: filters.shown, q: filters.search.q });
  return (
    <>
      <LogsHeader />
      <LogsToolbar filters={filters} known={poll.data?.sources ?? []} />
      <Polled poll={poll} rows={10}>
        {(data) => <LogsBody entries={data.entries} follow={filters.follow} />}
      </Polled>
    </>
  );
}
