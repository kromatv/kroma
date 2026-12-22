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
}

const WAYS: readonly Way[] = [
  {
    id: 'github',
    Icon: IconBrandGithub,
    href: site.funding.github,
    title: m.sponsor_github_title,
    description: m.sponsor_github_description,
  },
  {
    id: 'kofi',
    Icon: IconCoffee,
    href: site.funding.kofi,
    title: m.sponsor_kofi_title,
    description: m.sponsor_kofi_description,
  },
];

function Option({ Icon, href, title, description }: Readonly<Way>) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="group flex items-center gap-5 h-full rounded-2xl bg-surface-1 p-6 transition-colors duration-200 hover:bg-surface-2"
    >
      <Icon size={30} stroke={1.5} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-xl font-bold tracking-[-0.02em]">{title()}</span>
        <span className="mt-0.5 block text-[0.95rem] text-muted">{description()}</span>
      </span>
      <IconArrowUpRight
        size={20}
        stroke={1.75}
        aria-hidden
        className="shrink-0 text-muted transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
      />
    </a>
  );
}

export function GiveCard() {
  return (
    <div>
      <ul className="grid gap-3 md:grid-cols-2">
        {WAYS.map((way) => (
          <li key={way.id}>
            <Option {...way} />
          </li>
        ))}
      </ul>
      <p className="mt-5 text-pretty leading-relaxed text-muted">
        {m.sponsor_unlocks()} {m.sponsor_choose_note()}
      </p>
    </div>
  );
}
