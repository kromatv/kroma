import { createFileRoute } from '@tanstack/react-router';
import { DownloadChannelProvider } from '#site/components/download/channel';
import { Closing } from '#site/components/download/closing.component';
import { DownloadHero } from '#site/components/download/hero.component';
import { ServerOptions } from '#site/components/download/server-options.component';
import { Section } from '#site/components/section.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/download')({
  staticData: { stage: true },
  head: () =>
    seo({ lang: getLocale(), title: m.download_head_title(), path: '/download', card: 'download' }),
  component: Download,
});

const SERVER = 'serveur';

function Download() {
  return (
    <DownloadChannelProvider>
      <DownloadHero serverId={SERVER} />
      <Section id={SERVER} title={m.download_server_title()} lead={m.download_server_lead()}>
        <ServerOptions />
      </Section>
      <Closing />
    </DownloadChannelProvider>
  );
}
