import { createFileRoute } from '@tanstack/react-router';
import { DownloadChannelProvider } from '#site/components/download/channel';
import { Closing } from '#site/components/download/closing.component';
import { DeviceRoom } from '#site/components/download/device-room.component';
import { DownloadHero } from '#site/components/download/hero.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/download')({
  staticData: { stage: true },
  head: () =>
    seo({ lang: getLocale(), title: m.download_head_title(), path: '/download', card: 'download' }),
  component: Download,
});

function Download() {
  return (
    <DownloadChannelProvider>
      <DownloadHero />
      <DeviceRoom />
      <Closing />
    </DownloadChannelProvider>
  );
}
