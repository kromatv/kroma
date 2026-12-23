import { catalog } from 'virtual:kroma-modules';
import { Container } from '#site/components/container.component';
import { Import } from '#site/components/home/import.component';
import { ModuleJuggler } from '#site/components/juggler/module-juggler.component';
import { Mood } from '#site/components/home/mood.component';
import { Subtitles } from '#site/components/home/subtitles.component';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { Lead, Title } from '#site/components/title.component';
import { useLang } from '#site/lib/i18n';
import { ordered, spoken } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

/** Every official module, then what three of them do. */
export function Modules() {
  const modules = ordered(spoken(catalog.modules, useLang())).filter(({ library }) => !library);

  return (
    <section className="overflow-x-clip py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-[46rem] text-center">
          <Title>{m.home_modules_title()}</Title>
          <Lead className="mt-6 sm:text-balance sm:text-xl">{m.home_modules_intro()}</Lead>
          <L to="/modules" className={`mt-6 inline-block text-lg ${textLink}`}>
            {m.home_modules_cta()}
          </L>
        </div>
      </Container>
      <ModuleJuggler modules={modules} />
      <Container>
        <div className="mt-10 grid gap-4 sm:gap-5 lg:grid-cols-12">
          <Mood />
          <Subtitles />
          <Import modules={modules} />
        </div>
      </Container>
    </section>
  );
}
