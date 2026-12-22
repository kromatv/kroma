import { IconChevronDown, IconSearch } from '@tabler/icons-react';
import type { Archive } from '#site/components/archive/use-archive.hook';
import { TARGETS } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

const PLATFORMS = [...new Set(Object.values(TARGETS).map(({ label }) => label))];

const CHANNELS = [
  { id: 'stable', label: m.download_channel_stable },
  { id: 'canary', label: m.download_channel_canary },
] as const;

function Channels({ channel, choose }: Readonly<Pick<Archive, 'channel' | 'choose'>>) {
  return (
    <fieldset className="m-0 inline-flex min-w-0 shrink-0 rounded-full border-0 bg-surface-1 p-1">
      <legend className="sr-only">{m.download_channel_label()}</legend>
      {CHANNELS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={channel === id}
          onClick={() => choose(id)}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${channel === id ? 'bg-surface-3 text-text' : 'text-muted hover:text-text'}`}
        >
          {label()}
        </button>
      ))}
    </fieldset>
  );
}

function Search({ filter, narrow }: Readonly<Pick<Archive, 'filter' | 'narrow'>>) {
  return (
    <label className="order-3 flex w-full min-w-0 flex-1 items-center gap-2 rounded-full bg-surface-1 px-4 sm:order-none sm:w-auto">
      <IconSearch size={17} className="shrink-0 text-muted" aria-hidden />
      <input
        type="search"
        aria-label={m.archive_search_label()}
        placeholder={m.archive_search_hint()}
        value={filter.query}
        onChange={(event) => narrow({ query: event.target.value })}
        className="min-w-0 flex-1 bg-transparent py-3 text-sm placeholder:text-dim"
      />
    </label>
  );
}

function Platform({ filter, narrow }: Readonly<Pick<Archive, 'filter' | 'narrow'>>) {
  return (
    <div className="relative ms-auto min-w-0 sm:ms-0">
      <select
        aria-label={m.archive_platform_label()}
        value={filter.label ?? ''}
        onChange={(event) => narrow({ label: event.target.value || null })}
        className="w-full appearance-none rounded-full bg-surface-1 py-3 pe-10 ps-4 text-sm"
      >
        <option value="">{m.archive_all_platforms()}</option>
        {PLATFORMS.map((label) => (
          <option key={label} value={label}>
            {label}
          </option>
        ))}
      </select>
      <IconChevronDown
        size={14}
        stroke={1.75}
        aria-hidden
        className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

export function ArchiveFilters({ channel, choose, filter, narrow }: Readonly<Archive>) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Channels channel={channel} choose={choose} />
      <Search filter={filter} narrow={narrow} />
      <Platform filter={filter} narrow={narrow} />
    </div>
  );
}
