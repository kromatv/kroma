import { site } from '@kromatv/site-meta';
import { createFileRoute } from '@tanstack/react-router';
import { BackLink } from '#site/components/back-link.component';
import { ContactCard } from '#site/components/contact/contact-card.component';
import { Container } from '#site/components/container.component';
import { join } from '#site/components/download/links.component';
import { MainAction } from '#site/components/download/main-action.component';
import { StepList } from '#site/components/download/step-list.component';
import { Lead, PageTitle } from '#site/components/title.component';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/beta/android')({
  head: () =>
    seo({
      lang: getLocale(),
      title: m.android_beta_head_title(),
      description: m.android_beta_lead(),
      path: '/beta/android',
      card: 'android',
    }),
  component: AndroidBeta,
});

function Device({
  title,
  steps,
  note,
}: Readonly<{ title: string; steps: readonly string[]; note?: string }>) {
  return (
    <article>
      <h2 className="text-3xl font-extrabold tracking-[-0.03em]">{title}</h2>
      <div className="mt-5">
        <StepList steps={steps} />
      </div>
      {note && <p className="mt-5 leading-relaxed text-muted">{note}</p>}
    </article>
  );
}

function Join() {
  return (
    <div className="my-12 grid gap-3 sm:my-16 sm:grid-cols-3">
      <MainAction
        kind="page"
        href={join.playGroup}
        note="Google Groups"
        label={m.android_beta_join_group()}
      />
      <MainAction
        kind="page"
        href={join.playOptIn}
        note="Google Play"
        label={m.android_beta_join_play()}
      />
      <MainAction
        kind="page"
        href={join.playStore}
        note="Google Play"
        label={m.android_beta_install_play()}
      />
    </div>
  );
}

function Devices() {
  return (
    <div className="grid gap-12 sm:grid-cols-2 sm:gap-20">
      <Device
        title={m.android_beta_mobile_title()}
        steps={[
          m.android_beta_mobile_step_1(),
          m.android_beta_mobile_step_2(),
          m.android_beta_mobile_step_3(),
        ]}
      />
      <Device
        title={m.android_beta_tv_title()}
        steps={[m.android_beta_tv_step_1(), m.android_beta_tv_step_2(), m.android_beta_tv_step_3()]}
        note={m.android_beta_tv_body()}
      />
    </div>
  );
}

function AndroidBeta() {
  return (
    <Container className="pb-20 pt-10 sm:pb-28 sm:pt-16">
      <BackLink to="/download">{m.android_beta_back()}</BackLink>
      <header className="pt-8">
        <PageTitle>{m.android_beta_title()}</PageTitle>
        <Lead className="mt-6 max-w-[42rem] sm:text-xl">{m.android_beta_lead()}</Lead>
      </header>
      <Join />
      <Devices />
      <div className="mt-16 grid gap-10 sm:grid-cols-2 sm:gap-20">
        <div>
          <h2 className="text-2xl font-bold tracking-[-0.025em]">
            {m.android_beta_before_title()}
          </h2>
          <Lead className="mt-3 text-base">{m.android_beta_before_body()}</Lead>
        </div>
        <ContactCard
          title={m.support_email_title()}
          description={m.android_beta_feedback_body()}
          action={site.email.support}
          href={`mailto:${site.email.support}`}
        />
      </div>
    </Container>
  );
}
