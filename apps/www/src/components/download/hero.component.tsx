import { LitTop } from '#site/components/cinema/lit-top.component';
import { useDownloadChannel } from '#site/components/download/channel';
import { ChannelToggle } from '#site/components/download/channel-toggle.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { m } from '#site/paraglide/messages';

/** The colour of the ring that lights the page: canary is yellow. */
const LIGHT = { stable: 0, canary: 1 } as const;

function Introduction() {
  return (
    <>
      {m.download_hero_lede()}{' '}
      <a href="#docker" className="font-semibold text-text underline underline-offset-4">
        {m.download_server_prompt()}
      </a>
    </>
  );
}

export function DownloadHero() {
  const { channel } = useDownloadChannel();
  return (
    <LitTop
      isShort
      title={m.download_hero_h1()}
      color={LIGHT[channel]}
      kromie={<TopKromie plays="welcome" />}
      lead={<Introduction />}
    >
      <div className="mt-7">
        <ChannelToggle />
      </div>
    </LitTop>
  );
}
