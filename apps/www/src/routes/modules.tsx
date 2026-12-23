import { catalog } from 'virtual:kroma-modules';
import { createFileRoute } from '@tanstack/react-router';
import { CatalogList } from '#site/components/modules/catalog-list.component';
import { ModuleOrbit } from '#site/components/modules/module-orbit.component';
import { HowItWorks } from '#site/components/modules/how-it-works.component';
import { LitTop } from '#site/components/cinema/lit-top.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { COLOR_OF } from '#site/lib/kromie-parts';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/modules')({
  staticData: { stage: true },
  head: () =>
    seo({
      lang: getLocale(),
      title: m.modules_head_title(),
      path: '/modules',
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
        color={COLOR_OF.build}
        kromie={
          <ModuleOrbit modules={catalog.modules.filter(({ library }) => !library)}>
            <TopKromie plays="build" />
          </ModuleOrbit>
        }
      />
      <CatalogList catalog={catalog} />
      <HowItWorks />
    </>
  );
}
