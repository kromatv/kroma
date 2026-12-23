import { Container } from '#site/components/container.component';
import { AppPlatforms } from '#site/components/download/app-platforms.component';
import { ArchiveLink } from '#site/components/download/archive-link.component';
import { ChannelToggle } from '#site/components/download/channel';
import { ReleaseSummary } from '#site/components/download/release-summary.component';
import { LitTop } from '#site/components/cinema/lit-top.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { COLOR_OF } from '#site/lib/kromie-parts';
import { m } from '#site/paraglide/messages';

export interface DownloadHeroProps {
  serverId: string;
}

function Introduction({ serverId }: Readonly<DownloadHeroProps>) {
  return (
    <>
      {m.download_hero_lede()}{' '}
      <a href={`#${serverId}`} className="font-semibold text-text underline underline-offset-4">
        {m.download_server_prompt()}
      </a>
    </>
  );
}

export function DownloadHero({ serverId }: Readonly<DownloadHeroProps>) {
  return (
    <>
      <LitTop
        title={m.download_hero_h1()}
        color={COLOR_OF.welcome}
        kromie={<TopKromie plays="welcome" />}
        lead={<Introduction serverId={serverId} />}
      />
      <Container className="pb-16 sm:pb-24">
        <AppPlatforms />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 lg:ps-[21rem]">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
            <ReleaseSummary />
            <ArchiveLink />
          </div>
          <ChannelToggle />
        </div>
      </Container>
    </>
  );
}
