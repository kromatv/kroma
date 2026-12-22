import { site } from '@kromatv/site-meta';
import { LinkRows } from '#site/components/link-rows.component';
import { Section } from '#site/components/section.component';
import { m } from '#site/paraglide/messages';

export function SponsorHelp() {
  return (
    <Section title={m.sponsor_help_title()}>
      <LinkRows
        rows={[
          {
            href: site.repo,
            title: m.sponsor_help_star_title(),
            description: m.sponsor_help_star_description(),
          },
          {
            href: site.linguaUrl,
            title: m.sponsor_help_translate_title(),
            description: m.sponsor_help_translate_description(),
          },
          {
            href: '/support',
            title: m.sponsor_help_bug_title(),
            description: m.sponsor_help_bug_description(),
          },
        ]}
      />
    </Section>
  );
}
