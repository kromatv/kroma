import type { LogsView } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  EmptyState,
  PageHeader,
  Row,
  Select,
  Spacer,
  Surface,
  Switch,
  TableSkeleton,
  Text,
} from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { LogLines } from '#admin/log-lines.component';
import { RealtimeBadge } from '#admin/realtime-badge.component';
import { ConsoleSearch } from '#admin/table-console';

type LevelFilter = 'all' | 'info' | 'warn' | 'error';

const LEVELS: readonly { value: LevelFilter; labelKey: MessageKey }[] = [
  { value: 'all', labelKey: 'logs.levelAll' },
  { value: 'info', labelKey: 'logs.levelInfo' },
  { value: 'warn', labelKey: 'logs.levelWarn' },
  { value: 'error', labelKey: 'logs.levelError' },
];

const ALL = 'all';
const POLL_MS = 3000;
const SEARCH_MS = 350;
const LIMIT = 1000;
const PANE = { base: 520, md: 640 };

interface Query {
  level: LevelFilter;
  source: string;
  q: string;
}

function useLogs({ level, source, q }: Query): LogsView | null {
  const { client } = useAdminHost();
  const { data } = usePoll(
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
  return data;
}

function useSearchText() {
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_MS);
    return () => clearTimeout(timer);
  }, [typed]);
  return { typed, setTyped, q };
}

function useSourceLabel() {
  const t = useT();
  return (source: string) => {
    if (source === ALL) {
      return t('logs.allSources');
    }
    return source === 'core' ? t('logs.sourceCore') : source;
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
      <Select.Trigger />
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
    <Row gap={8}>
      <Text variant="meta" color="textMuted">
        {t('logs.follow')}
      </Text>
      <Switch checked={on} onCheckedChange={onChange} label={t('logs.follow')} />
    </Row>
  );
}

function LogsBody({ data, follow }: Readonly<{ data: LogsView | null; follow: boolean }>) {
  const t = useT();
  if (data === null) {
    return <TableSkeleton rows={10} />;
  }
  if (data.entries.length === 0) {
    return (
      <EmptyState.Root icon="terminal-2">
        <EmptyState.Title>{t('logs.empty')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  return (
    <Surface elevated pad="none" radius="xl" border="border" overflow="hidden">
      <LogLines entries={data.entries} height={PANE} follow={follow} />
    </Surface>
  );
}

function LogsHeader() {
  const t = useT();
  return (
    <PageHeader.Root>
      <PageHeader.Title>{t('admin.logsTitle')}</PageHeader.Title>
      <PageHeader.Subtitle>{t('admin.logsSub')}</PageHeader.Subtitle>
      <PageHeader.Actions>
        <RealtimeBadge />
      </PageHeader.Actions>
    </PageHeader.Root>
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

function LogsToolbar({ filters, known }: Readonly<{ filters: Filters; known: readonly string[] }>) {
  const t = useT();
  return (
    <Row wrap gap={12} mt={8} mb={16}>
      <Select.Root
        label={t('logs.levelAll')}
        value={filters.level}
        onValueChange={filters.pickLevel}
      >
        <Select.Trigger />
        {LEVELS.map((choice) => (
          <Select.Item key={choice.value} value={choice.value} label={t(choice.labelKey)} />
        ))}
      </Select.Root>
      <SourcePicker source={filters.shown} known={known} onChange={filters.pick} />
      <ConsoleSearch
        value={filters.search.typed}
        onChange={filters.search.setTyped}
        placeholder={t('logs.searchPlaceholder')}
      />
      <Spacer />
      <FollowSwitch on={filters.follow} onChange={filters.setFollow} />
    </Row>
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
  const data = useLogs({ level: filters.level, source: filters.shown, q: filters.search.q });
  return (
    <>
      <LogsHeader />
      <LogsToolbar filters={filters} known={data?.sources ?? []} />
      <LogsBody data={data} follow={filters.follow} />
    </>
  );
}
