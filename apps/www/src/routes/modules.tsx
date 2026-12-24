import { catalog } from 'virtual:kroma-modules';
import { createFileRoute } from '@tanstack/react-router';
import { CatalogList } from '#site/components/modules/catalog-list.component';
import { HowItWorks } from '#site/components/modules/how-it-works.component';
import { LitTop } from '#site/components/cinema/lit-top.component';
import { JugglerScene } from '#site/components/juggler/juggler-scene.component';
import { picture } from '#site/lib/pictures';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

/** The colour of the one that juggles, counted from the top of the ring. */
const AMBER = 1;

export const Route = createFileRoute('/modules')({
  staticData: { stage: true },
  head: () =>
    seo({
      lang: getLocale(),
      title: m.modules_head_title(),
      path: '/modules',
      card: 'modules',
      description: m.modules_hero_lead(),
    }),
  component: Modules,
});

function Modules() {
  return (
    <>
      <LitTop
        title={m.modules_hero_title()}
        lead={m.modules_hero_lead()}
        color={AMBER}
        kromie={
          <JugglerScene
            modules={catalog.modules.filter(({ library }) => !library)}
            className="aspect-square"
            picture={<img src={picture('juggler-alone')} alt="" />}
          />
        }
      />
      <CatalogList catalog={catalog} />
      <HowItWorks />
    </>
  );
}
