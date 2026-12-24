import { site } from '@kromatv/site-meta';
import { Faq } from '#site/components/contact/faq.component';
import { CodeRows } from '#site/components/developers/code-rows.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { m } from '#site/paraglide/messages';

const ERRORS = [
  { code: 'no server answers, and there is none to start', says: m.dev_help_docker },
  { code: 'net.connect: … for purpose "webhook" is not declared', says: m.dev_help_net },
  { code: 'migrations/0001_kept.sql changed after it was locked', says: m.dev_help_locked },
  { code: 'migrations/0002_votes.sql is not locked yet', says: m.dev_help_lock },
  { code: 'no token for https://…', says: m.dev_help_token },
  { code: '… which its module.json does not declare', says: m.dev_help_notice },
  { code: 'requires server >=0.1.40', says: m.dev_help_engine },
] as const;

const QUESTIONS = [
  { question: m.dev_faq_rust, answer: m.dev_faq_rust_body },
  { question: m.dev_faq_tv, answer: m.dev_faq_tv_body },
  { question: m.dev_faq_limits, answer: m.dev_faq_limits_body },
  { question: m.dev_faq_private, answer: m.dev_faq_private_body },
  { question: m.dev_faq_data, answer: m.dev_faq_data_body },
  { question: m.dev_faq_licence, answer: m.dev_faq_licence_body },
  { question: m.dev_faq_ask, answer: m.dev_faq_ask_body },
] as const;

const entries = () =>
  QUESTIONS.map(({ question, answer }) => ({
    question: question(),
    answer: <Rich to={`${site.repo}/issues`}>{answer()}</Rich>,
  }));

/** What the commands say when something is wrong, and what to do. */
export function Help() {
  return (
    <Section id="help" title={m.dev_help_title()} lead={m.dev_help_lead()}>
      <CodeRows rows={ERRORS.map(({ code, says }) => ({ code, says: says() }))} />
    </Section>
  );
}

/** What people ask before they write a module. */
export function Questions() {
  return (
    <Section title={m.dev_faq_title()}>
      <Faq items={entries()} />
    </Section>
  );
}
