import { useDownloadChannel } from '#site/components/download/channel';
import { localizePath, useLang } from '#site/lib/i18n';
import { m } from '#site/paraglide/messages';

export function ArchiveLink() {
  const { channel } = useDownloadChannel();
  const lang = useLang();
  return (
    <a
      href={`${localizePath('/download/archive', lang)}${channel === 'canary' ? '?channel=canary' : ''}`}
      className="text-sm font-semibold underline-offset-4 hover:underline"
    >
      {m.download_archive_link()}
    </a>
  );
}
