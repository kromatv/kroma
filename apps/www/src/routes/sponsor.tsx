import { site } from '@kromatv/site-meta';
import {
  IconBrandGithub,
  IconBug,
  IconCoffee,
  IconLanguage,
  IconStar,
  type TablerIcon,
} from '@tabler/icons-react';
import { createFileRoute } from '@tanstack/react-router';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { PageShell } from '#site/components/contact/page-shell.component';
import { getLocale, localizePath, useLang } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/sponsor')({
  head: () =>
    seo({
      lang: getLocale(),
      title: m.sponsor_head_title(),
      description: m.sponsor_head_description(),
      path: '/sponsor',
    }),
  component: Sponsor,
});

interface Way {
  icon: TablerIcon;
  href: string;
  title: () => string;
  description: () => string;
  action: () => string;
}

const funding: readonly Way[] = [
  {
    icon: IconBrandGithub,
    href: site.funding.github,
    title: m.sponsor_github_title,
    description: m.sponsor_github_description,
    action: m.sponsor_github_action,
  },
  {
    icon: IconCoffee,
    href: site.funding.kofi,
    title: m.sponsor_kofi_title,
    description: m.sponsor_kofi_description,
    action: m.sponsor_kofi_action,
  },
];

const help: readonly Way[] = [
  {
    icon: IconStar,
    href: site.repo,
    title: m.sponsor_help_star_title,
    description: m.sponsor_help_star_description,
    action: m.sponsor_help_star_action,
  },
  {
    icon: IconLanguage,
    href: site.linguaUrl,
    title: m.sponsor_help_translate_title,
    description: m.sponsor_help_translate_description,
    action: m.sponsor_help_translate_action,
  },
  {
    icon: IconBug,
    href: '/support',
    title: m.sponsor_help_bug_title,
    description: m.sponsor_help_bug_description,
    action: m.sponsor_help_bug_action,
  },
];

function Ways({ items, className }: Readonly<{ items: readonly Way[]; className: string }>) {
  const lang = useLang();
  return (
    <div className={className}>
      {items.map(({ icon, href, title, description, action }) => (
        <ContactCard
          key={href}
          icon={icon}
          href={href.startsWith('/') ? localizePath(href, lang) : href}
          title={title()}
          description={description()}
          action={action()}
        />
      ))}
    </div>
  );
}

function Sponsor() {
  return (
    <PageShell eyebrow={m.sponsor_eyebrow()} title={m.sponsor_title()} intro={m.sponsor_intro()}>
      <Ways items={funding} className="mt-14 grid gap-4 sm:grid-cols-2" />

      <section className="mt-20">
        <h2 className="font-display text-2xl font-bold text-text sm:text-3xl">
          {m.sponsor_help_title()}
        </h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted">{m.sponsor_help_intro()}</p>
        <Ways items={help} className="mt-8 grid gap-4 sm:grid-cols-3" />
      </section>
    </PageShell>
  );
}
