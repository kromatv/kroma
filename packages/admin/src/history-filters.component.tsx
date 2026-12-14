import type { AdminUser, HistoryLibrary } from '@kromatv/client/admin';
import { resolveImageUrl } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Avatar, Chip, Row, Select } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { FilterTrigger } from '#admin/filter-trigger.component';
import {
  EVERY_WINDOW,
  HISTORY_RANGES,
  type HistoryRange,
  type HistorySearch,
  isHistoryRange,
} from '#admin/history-query';

const ANY_ID = 'all';

const RANGE_LABEL: Record<HistoryRange, MessageKey> = {
  '24h': 'admin.range24h',
  '7d': 'admin.range7d',
  '30d': 'admin.range30d',
  '90d': 'admin.range90d',
  '1y': 'admin.range1y',
  all: 'admin.rangeAll',
};
// The well a Select row gives its media slot.
const MARK = 18;

interface IdFilterProps<Id extends string> {
  label: string;
  anyLabel: string;
  value: Id | undefined;
  options: readonly { id: Id; name: string; media?: ReactNode }[];
  onPick: (value: Id | undefined) => void;
}

function IdFilter<Id extends string>({
  label,
  anyLabel,
  value,
  options,
  onPick,
}: Readonly<IdFilterProps<Id>>) {
  const pick = (next: string) => {
    if (next === ANY_ID) {
      onPick(undefined);
      return;
    }
    const picked = options.find((option) => option.id === next);
    if (picked) {
      onPick(picked.id);
    }
  };
  return (
    <Select.Root label={label} value={value ?? ANY_ID} onValueChange={pick}>
      <FilterTrigger />
      <Select.Item value={ANY_ID} label={anyLabel} />
      {options.map((option) => (
        <Select.Item key={option.id} value={option.id} label={option.name}>
          {option.media ? <Select.Media>{option.media}</Select.Media> : null}
        </Select.Item>
      ))}
    </Select.Root>
  );
}

interface HistoryFiltersProps {
  search: HistorySearch;
  libraries: readonly HistoryLibrary[];
  users: readonly AdminUser[];
  pinnedTitle: string | null;
  onSearchChange: (next: HistorySearch) => void;
}

type Narrow = (patch: Partial<HistorySearch>) => void;

function MemberFilter({
  users,
  value,
  narrow,
}: Readonly<{ users: readonly AdminUser[]; value: HistorySearch['user']; narrow: Narrow }>) {
  const t = useT();
  const { apiBase } = useAdminHost();
  const options = users.map((user) => ({
    id: user.id,
    name: user.username,
    media: (
      <Avatar
        name={user.username}
        src={resolveImageUrl(apiBase, user.avatarUrl)}
        size={MARK}
        circle
      />
    ),
  }));
  return (
    <IdFilter
      label={t('admin.colUser')}
      anyLabel={t('admin.everyMember')}
      value={value}
      options={options}
      onPick={(user) => narrow({ user })}
    />
  );
}

function RangeFilter({
  value,
  narrow,
}: Readonly<{ value: HistoryRange | undefined; narrow: Narrow }>) {
  const t = useT();
  const pick = (next: string) =>
    narrow({ range: next !== EVERY_WINDOW && isHistoryRange(next) ? next : undefined });
  return (
    <Select.Root label={t('admin.colWhen')} value={value ?? EVERY_WINDOW} onValueChange={pick}>
      <FilterTrigger />
      {HISTORY_RANGES.map((option) => (
        <Select.Item key={option.value} value={option.value} label={t(RANGE_LABEL[option.value])} />
      ))}
    </Select.Root>
  );
}

function PinnedTitle({ title, narrow }: Readonly<{ title: string | null; narrow: Narrow }>) {
  const t = useT();
  return (
    <Chip
      active
      icon="x"
      label={title ?? t('admin.colTitle')}
      onPress={() => narrow({ item: undefined })}
    />
  );
}

export function HistoryFilters({
  search,
  libraries,
  users,
  pinnedTitle,
  onSearchChange,
}: Readonly<HistoryFiltersProps>) {
  const t = useT();
  const narrow: Narrow = (patch) => onSearchChange({ ...search, ...patch, page: 1 });
  return (
    <Row gap={10} wrap maxW="100%">
      {search.item ? <PinnedTitle title={pinnedTitle} narrow={narrow} /> : null}
      <IdFilter
        label={t('admin.allLibrariesFilter')}
        anyLabel={t('admin.allLibrariesFilter')}
        value={search.library}
        options={libraries}
        onPick={(library) => narrow({ library })}
      />
      <MemberFilter users={users} value={search.user} narrow={narrow} />
      <RangeFilter value={search.range} narrow={narrow} />
    </Row>
  );
}
