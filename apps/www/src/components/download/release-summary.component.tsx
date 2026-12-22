import { formatMoment } from '#site/lib/day';
import { useLang } from '#site/lib/i18n';
import { m } from '#site/paraglide/messages';
import { useDownloadChannel, useDownloadRelease } from '#site/components/download/channel';

export function ReleaseSummary() {
  const release = useDownloadRelease();
  const channel = useDownloadChannel();
  const lang = useLang();
  if (!release) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2 text-sm text-muted">
      <span>
        {channel === 'canary' ? m.download_channel_canary() : `v${release.version}`}
      </span>
      {release.publishedAt && (
        <time dateTime={release.publishedAt} className="hidden sm:inline">
          {formatMoment(release.publishedAt, lang)}
        </time>
      )}
      <a
        href={release.notesUrl}
        target="_blank"
        rel="noreferrer noopener"
        className="font-semibold text-text underline-offset-4 hover:underline"
      >
        {channel === 'canary' ? m.download_release_notes_canary() : m.download_release_notes()}
      </a>
    </div>
  );
}
