import { BuildRow } from '#site/components/archive/build-row.component';
import type { Archive } from '#site/components/archive/use-archive.hook';
import { buttonClass } from '#site/components/button.component';
import { fromDownload } from '#site/lib/build-file';
import { m } from '#site/paraglide/messages';

function Head() {
  return (
    <div className="hidden grid-cols-[minmax(0,1fr)_14rem_6rem_1rem] gap-x-4 border-b border-border py-3 text-sm text-muted sm:grid">
      <span>{m.archive_column_version()}</span>
      <span>{m.archive_column_date()}</span>
      <span className="text-end">{m.archive_column_files()}</span>
    </div>
  );
}

function Count({ channel, shown, total }: Readonly<Pick<Archive, 'channel' | 'shown' | 'total'>>) {
  return (
    <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-muted">
      <output>{m.archive_showing({ showing: String(shown.length), total: String(total) })}</output>
      {channel === 'canary' && <p>{m.download_channel_canary_note()}</p>}
    </div>
  );
}

export function ArchiveList({ channel, shown, total, newest, more }: Readonly<Archive>) {
  return (
    <>
      <Count channel={channel} shown={shown} total={total} />
      <div className="border-t border-border">
        <Head />
        {total === 0 && <p className="py-12 text-muted">{m.archive_no_match()}</p>}
        {shown.map(({ item, downloads }) => (
          <BuildRow
            key={`${channel}-${item.key}`}
            version={item.version}
            at={item.at}
            files={downloads.map(fromDownload)}
            source={{ href: item.notesUrl, label: m.download_release_notes() }}
            featured={item.key === newest}
          />
        ))}
      </div>
      {shown.length < total && (
        <button
          type="button"
          onClick={more}
          className={buttonClass({ variant: 'outline', className: 'mt-8' })}
        >
          {m.archive_load_more()}
        </button>
      )}
    </>
  );
}
