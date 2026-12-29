import { useDownloadChannel, useDownloadRelease } from '#site/components/download/channel';
import { formatMoment } from '#site/lib/day';
import { useLang } from '#site/lib/i18n';
import { m } from '#site/paraglide/messages';

/** Which release the chosen channel gives, when it was made, and where to read about it. */
export function ReleaseSummary() {
  const release = useDownloadRelease();
  const { channel } = useDownloadChannel();
  const lang = useLang();
  const isCanary = channel === 'canary';
  return (
    <div className="mt-4 text-sm leading-relaxed text-muted">
      {isCanary && <p>{m.download_channel_canary_note()}</p>}
      {release && (
        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 max-md:justify-center">
          {!isCanary && <bdi dir="ltr">{`v${release.version}`}</bdi>}
          {release.publishedAt && (
            <time dateTime={release.publishedAt}>{formatMoment(release.publishedAt, lang)}</time>
          )}
          <a
            href={release.notesUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="font-semibold text-text underline-offset-4 hover:underline"
          >
            {isCanary ? m.download_release_notes_canary() : m.download_release_notes()}
          </a>
        </p>
      )}
    </div>
  );
}
