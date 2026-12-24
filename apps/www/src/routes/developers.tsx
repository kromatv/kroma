import { createFileRoute } from '@tanstack/react-router';
import { LitName } from '#site/components/cinema/lit-name.component';
import { Abilities } from '#site/components/developers/abilities.component';
import { Build, SmallModules } from '#site/components/developers/build.component';
import { Commands } from '#site/components/developers/commands.component';
import { CopyCommand } from '#site/components/developers/copy-command.component';
import { Declared } from '#site/components/developers/declared.component';
import { Help, Questions } from '#site/components/developers/help.component';
import { Inside } from '#site/components/developers/inside.component';
import { OwnModules } from '#site/components/developers/own-modules.component';
import { PlaygroundSection } from '#site/components/developers/playground.component';
import { Publish } from '#site/components/developers/publish.component';
import { Start } from '#site/components/developers/start.component';
import { Tests } from '#site/components/developers/tests.component';
import { DevelopersTop } from '#site/components/developers/top.component';
import { Lockup } from '#site/components/lockup.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/developers')({
  staticData: { stage: true },
  head: () =>
    seo({
      lang: getLocale(),
      title: m.dev_head_title(),
      path: '/developers',
      description: m.dev_hero_lead(),
      card: 'modules',
    }),
  component: Developers,
});

function Developers() {
  return (
    <>
      <DevelopersTop />
      <PlaygroundSection />
      <Inside />
      <Abilities />
      <Start />
      <Build />
      <SmallModules />
      <OwnModules />
      <Tests />
      <Declared />
      <Publish />
      <Help />
      <Questions />
      <Commands />
      <LitName
        name={<Lockup className="h-[clamp(3.5rem,13vw,10.5rem)]" />}
        ringAt="45.7%"
        title={m.dev_ending_title()}
        action={
          <div className="mt-9 flex justify-center">
            <CopyCommand />
          </div>
        }
      />
    </>
  );
}
