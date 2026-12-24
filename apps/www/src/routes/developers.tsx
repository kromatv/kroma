import { createFileRoute } from '@tanstack/react-router';
import { LitName } from '#site/components/cinema/lit-name.component';
import { Commands } from '#site/components/developers/commands.component';
import { CopyCommand } from '#site/components/developers/copy-command.component';
import { Declared } from '#site/components/developers/declared.component';
import { Files } from '#site/components/developers/files.component';
import { OwnModules } from '#site/components/developers/own-modules.component';
import { PlaygroundSection } from '#site/components/developers/playground.component';
import { Publish } from '#site/components/developers/publish.component';
import { Recipes } from '#site/components/developers/recipes.component';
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
      <Start />
      <Files />
      <Recipes />
      <OwnModules />
      <Tests />
      <Declared />
      <Publish />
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
