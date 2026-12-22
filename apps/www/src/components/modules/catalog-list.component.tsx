import { site } from '@kromatv/site-meta';
import { Container } from '#site/components/container.component';
import { ModuleEntry } from '#site/components/modules/module-entry.component';
import { textLink } from '#site/components/text-link';
import { Lead } from '#site/components/title.component';
import { useLang } from '#site/lib/i18n';
import { catalogDay, needsOf, ordered, type SiteCatalog, spoken } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

/** Every module of the official catalog, in the words its author gave it. */
export function CatalogList({ catalog }: Readonly<{ catalog: SiteCatalog }>) {
  const all = spoken(catalog.modules, useLang());
  const mods = ordered(all).filter(({ library }) => !library);
  const day = catalogDay(catalog.generatedAt);

  return (
    <section id="catalogue" className="scroll-mt-20 pb-16 sm:pb-24">
      <Container>
        {mods.length === 0 ? (
          <Lead>{m.modules_catalog_empty()}</Lead>
        ) : (
          <ul className="grid gap-x-20 lg:grid-cols-2">
            {mods.map((mod) => (
              <ModuleEntry key={mod.id} mod={mod} needs={needsOf(mod, all)} />
            ))}
          </ul>
        )}
        <p className="mt-12 flex flex-wrap items-baseline gap-x-6 gap-y-3 text-muted">
          {day && <span>{m.modules_catalog_updated({ day })}</span>}
          <a href={site.modulesUrl} className={`${textLink} text-text`}>
            {m.modules_catalog_link()}
          </a>
        </p>
      </Container>
    </section>
  );
}
