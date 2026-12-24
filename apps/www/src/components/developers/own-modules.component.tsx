import { catalog } from 'virtual:kroma-modules';
import { Section } from '#site/components/section.component';
import { type OwnModule, ownModules } from '#site/lib/developers/own-modules';
import { useLang } from '#site/lib/i18n';
import { spoken } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

function Entry({ mod, teaches, source }: Readonly<OwnModule>) {
  return (
    <li className="border-t border-border">
      <a
        href={source}
        target="_blank"
        rel="noreferrer noopener"
        className="group flex h-full gap-5 py-6"
      >
        {mod.icon && (
          <img
            src={mod.icon}
            alt=""
            width={52}
            height={52}
            className="size-13 flex-none rounded-xl"
          />
        )}
        <span className="min-w-0">
          <span className="font-display text-2xl font-bold leading-tight tracking-[-0.025em] underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
            {mod.name}
          </span>
          <span className="mt-1.5 block text-pretty leading-relaxed text-muted">{teaches}</span>
        </span>
      </a>
    </li>
  );
}

/** The modules KROMA ships, as examples to read. */
export function OwnModules() {
  const modules = ownModules(spoken(catalog.modules, useLang()));
  if (modules.length === 0) {
    return null;
  }
  return (
    <Section title={m.dev_own_title()} lead={m.dev_own_lead()}>
      <ul className="grid gap-x-20 lg:grid-cols-2">
        {modules.map((own) => (
          <Entry key={own.mod.id} {...own} />
        ))}
      </ul>
    </Section>
  );
}
