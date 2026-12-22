import { catalog } from 'virtual:kroma-modules';
import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { Lead, Title } from '#site/components/title.component';
import { useLang } from '#site/lib/i18n';
import { ordered, spoken } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

/** Every official module by name, set as one long line of type. */
export function Modules() {
  const mods = ordered(spoken(catalog.modules, useLang())).filter(({ library }) => !library);

  return (
    <section className="py-24 sm:py-36">
      <Container>
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
          <Title>{m.home_modules_title()}</Title>
          <div>
            <Lead>{m.home_modules_intro()}</Lead>
            <L
              to="/modules"
              className={`mt-5 inline-block ${textLink}`}
            >
              {m.home_modules_cta()}
            </L>
          </div>
        </div>
        <ul className="module-list mt-14 flex flex-wrap gap-x-9 gap-y-4 sm:mt-20 sm:gap-x-12 sm:gap-y-6">
          {mods.map(({ id, name, icon }) => (
            <li key={id} className="module-name flex items-center gap-3 sm:gap-4">
              {icon && (
                <img
                  src={icon}
                  alt=""
                  width={44}
                  height={44}
                  className="size-8 rounded-lg sm:size-11"
                />
              )}
              <span className="font-display text-2xl font-bold tracking-[-0.03em] sm:text-[2.6rem] sm:leading-none">
                {name}
              </span>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
