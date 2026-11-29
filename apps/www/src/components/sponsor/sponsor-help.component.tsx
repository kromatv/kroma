import { site } from '@kromatv/site-meta';
import { IconBug, IconLanguage, IconStar, type TablerIcon } from '@tabler/icons-react';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { Container } from '#site/components/container.component';
import { localizePath, useLang } from '#site/lib/i18n';
import { m } from '#site/paraglide/messages';

const HELP: readonly {
  Icon: TablerIcon;
  href: string;
  title: () => string;
  description: () => string;
  action: () => string;
}[] = [
  {
    Icon: IconStar,
    href: site.repo,
    title: m.sponsor_help_star_title,
    description: m.sponsor_help_star_description,
    action: m.sponsor_help_star_action,
  },
  {
    Icon: IconLanguage,
    href: site.linguaUrl,
    title: m.sponsor_help_translate_title,
    description: m.sponsor_help_translate_description,
    action: m.sponsor_help_translate_action,
  },
  {
    Icon: IconBug,
    href: '/support',
    title: m.sponsor_help_bug_title,
    description: m.sponsor_help_bug_description,
    action: m.sponsor_help_bug_action,
  },
];

export function SponsorHelp() {
  const lang = useLang();
  return (
    <section className="pb-20 pt-8 sm:pb-28">
      <Container>
        <h2 className="font-display text-2xl font-bold text-text sm:text-3xl">
          {m.sponsor_help_title()}
        </h2>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted">{m.sponsor_help_intro()}</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {HELP.map(({ Icon, href, title, description, action }) => (
            <ContactCard
              key={href}
              icon={Icon}
              href={href.startsWith('/') ? localizePath(href, lang) : href}
              title={title()}
              description={description()}
              action={action()}
            />
          ))}
        </div>
      </Container>
    </section>
  );
}
