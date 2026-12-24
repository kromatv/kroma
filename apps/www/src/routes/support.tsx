import { site } from '@kromatv/site-meta';
import { createFileRoute } from '@tanstack/react-router';
import { Button } from '#site/components/button.component';
import { LitTop } from '#site/components/cinema/lit-top.component';
import { TopKromie } from '#site/components/kromies/top-kromie.component';
import { COLOR_OF } from '#site/lib/kromie-parts';
import { BugReport } from '#site/components/contact/bug-report.component';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { SupportQuestions } from '#site/components/contact/support-questions.component';
import { Container } from '#site/components/container.component';
import { LinkRows } from '#site/components/link-rows.component';
import { Section } from '#site/components/section.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/support')({
  staticData: { stage: true },
  head: () =>
    seo({
      lang: getLocale(),
      title: m.support_head_title(),
      description: m.support_head_description(),
      path: '/support',
      card: 'support',
    }),
  component: Support,
});

const ISSUES = `${site.repo}/issues`;

function Places() {
  return (
    <LinkRows
      rows={[
        {
          href: '/docs',
          title: m.support_channel_install_title(),
          description: m.support_channel_install_description(),
        },
        {
          href: ISSUES,
          title: m.support_channel_issues_title(),
          description: m.support_channel_issues_description(),
        },
        {
          href: site.repo,
          title: m.support_channel_docs_title(),
          description: m.support_channel_docs_description(),
        },
        {
          href: site.statusUrl,
          title: m.support_channel_status_title(),
          description: m.support_channel_status_description(),
        },
      ]}
    />
  );
}

function Support() {
  return (
    <>
      <LitTop
        title={m.support_title()}
        lead={m.support_intro()}
        color={COLOR_OF.think}
        kromie={<TopKromie plays="think" />}
      />
      <Container className="space-y-12 pb-16 sm:pb-24">
        <Places />
        <ContactCard
          title={m.support_email_title()}
          description={m.support_email_body()}
          action={site.email.support}
          href={`mailto:${site.email.support}`}
        />
      </Container>
      <Section title={m.support_bug_title()} lead={m.support_bug_intro()}>
        <BugReport />
        <Button href={ISSUES} variant="outline" size="lg" className="mt-8">
          {m.support_bug_button()}
        </Button>
      </Section>
      <Section title={m.support_faq_title()}>
        <SupportQuestions />
      </Section>
    </>
  );
}
