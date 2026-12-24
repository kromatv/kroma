import { LitTop } from '#site/components/cinema/lit-top.component';
import { CopyCommand } from '#site/components/developers/copy-command.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { COLOR_OF } from '#site/lib/kromie-parts';
import { m } from '#site/paraglide/messages';

const PARTS = [
  { id: 'try', label: m.dev_nav_try },
  { id: 'inside', label: m.dev_nav_inside },
  { id: 'create', label: m.dev_nav_create },
  { id: 'build', label: m.dev_nav_build },
  { id: 'examples', label: m.dev_nav_examples },
  { id: 'test', label: m.dev_nav_test },
  { id: 'publish', label: m.dev_nav_publish },
  { id: 'help', label: m.dev_nav_help },
] as const;

/** The top of the developer page: the command that starts a module, and what is under it. */
export function DevelopersTop() {
  return (
    <LitTop
      title={m.dev_hero_title()}
      lead={m.dev_hero_lead()}
      color={COLOR_OF.write}
      kromie={<TopKromie plays="write" />}
    >
      <div className="mt-8 flex max-md:justify-center">
        <CopyCommand />
      </div>
      <nav
        aria-label={m.dev_nav_label()}
        className="mt-7 flex flex-wrap gap-x-6 gap-y-1 max-md:justify-center"
      >
        {PARTS.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            className="py-1.5 font-semibold text-muted transition-colors hover:text-text"
          >
            {label()}
          </a>
        ))}
      </nav>
    </LitTop>
  );
}
