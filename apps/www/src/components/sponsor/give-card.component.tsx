import { site } from '@kromatv/site-meta';
import {
  IconArrowUpRight,
  IconBrandGithub,
  IconCoffee,
  type TablerIcon,
} from '@tabler/icons-react';
import { m } from '#site/paraglide/messages';

interface Way {
  id: string;
  Icon: TablerIcon;
  href: string;
  title: () => string;
  description: () => string;
  action: () => string;
}

const WAYS: readonly Way[] = [
  {
    id: 'github',
    Icon: IconBrandGithub,
    href: site.funding.github,
    title: m.sponsor_github_title,
    description: m.sponsor_github_description,
    action: m.sponsor_github_action,
  },
  {
    id: 'kofi',
    Icon: IconCoffee,
    href: site.funding.kofi,
    title: m.sponsor_kofi_title,
    description: m.sponsor_kofi_description,
    action: m.sponsor_kofi_action,
  },
];

function Option({ Icon, href, title, description, action }: Readonly<Way>) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="group flex items-start gap-4 rounded-3xl border border-border bg-bg/60 p-4 transition-colors duration-200 hover:border-accent/60 hover:bg-surface-2 focus-visible:border-accent focus-visible:outline-none"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
        <Icon size={24} stroke={1.75} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold text-text">{title()}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-muted">{description()}</span>
        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-text">
          {action()}
          <IconArrowUpRight
            size={16}
            stroke={2}
            className="transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            aria-hidden
          />
        </span>
      </span>
    </a>
  );
}

export function GiveCard() {
  return (
    <div className="surface-hairline relative rounded-[2rem] border border-border-strong bg-surface-1 p-2 shadow-card">
      <p className="px-4 pb-3 pt-3 font-sans text-xs font-bold uppercase tracking-[0.18em] text-dim">
        {m.sponsor_choose_title()}
      </p>
      <ul className="flex flex-col gap-2">
        {WAYS.map((way) => (
          <li key={way.id}>
            <Option {...way} />
          </li>
        ))}
      </ul>
      <p className="px-4 pb-3 pt-4 text-xs leading-relaxed text-dim">{m.sponsor_choose_note()}</p>
    </div>
  );
}
