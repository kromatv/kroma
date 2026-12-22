import { IconArrowUpRight, IconChevronRight } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { DownloadButton } from '#site/components/download/download-button.component';
import type { BuildFile } from '#site/lib/build-file';
import { formatMoment } from '#site/lib/day';
import { useLang } from '#site/lib/i18n';
import { m } from '#site/paraglide/messages';

export interface BuildRowProps {
  /** The version, or the commit when a build carries none. */
  version: string;
  /** When the build was made. Absent for one whose timestamp cannot be read. */
  at?: string | null;
  /** The commit title or the release's opening line. */
  note?: string | null;
  /** A short mono tag beside the version, such as a commit sha. */
  tag?: ReactNode;
  files: readonly BuildFile[];
  /** Where the build came from, on GitHub. */
  source?: { href: string; label: string };
  /** Extra detail under the files, such as checksums. */
  /** Mark the newest build while keeping the file list folded. */
  featured?: boolean;
}

/**
 * One build in a channel, folding out to every file it hands over.
 *
 * A native `<details>`, so the whole list is in the prerendered HTML and a
 * reader with no JS can still open any of it.
 */
export function BuildRow({
  version,
  at,
  note,
  tag,
  files,
  source,
  featured,
}: Readonly<BuildRowProps>) {
  const lang = useLang();
  const made = formatMoment(at, lang);

  return (
    <details className="group/build border-b border-border">
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 py-5 sm:grid-cols-[minmax(0,1fr)_14rem_6rem_1rem] sm:gap-x-4 [&::-webkit-details-marker]:hidden">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="break-all font-display text-xl font-bold tracking-[-0.02em]">
            {version}
          </span>
          {tag}
          {featured && (
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold">
              {m.archive_latest()}
            </span>
          )}
        </div>
        {at && made && (
          <time
            dateTime={at}
            className="col-start-1 row-start-2 mt-1 text-sm tabular-nums text-muted sm:col-start-2 sm:row-start-1 sm:mt-0"
          >
            {made}
          </time>
        )}
        <span className="col-start-2 row-start-1 text-end text-sm tabular-nums text-muted sm:col-start-3">
          {m.archive_file_count({ count: String(files.length) })}
        </span>
        <IconChevronRight
          size={15}
          stroke={1.75}
          className="col-start-3 row-start-1 shrink-0 text-dim transition-transform duration-200 group-open/build:rotate-90 sm:col-start-4 rtl:rotate-180"
          aria-hidden
        />
        {note && (
          <span className="col-start-1 mt-1 min-w-0 truncate text-sm text-muted sm:col-span-3">
            {note}
          </span>
        )}
      </summary>
      <div className="pb-8 pt-1">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {files.map((file) => (
            <DownloadButton key={file.key} file={file} withPlatform />
          ))}
        </div>
        {source && (
          <a
            href={source.href}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold underline-offset-4 hover:underline"
          >
            {source.label}
            <IconArrowUpRight size={13} stroke={1.75} aria-hidden />
          </a>
        )}
      </div>
    </details>
  );
}
