import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { PageHeader } from '@kromatv/ui/kit/molecules/page-header';
import { LanguageBadges } from '#site/components/language-badges.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { ProgressMeter } from '#site/components/progress-meter.component';
import { RouteLink } from '#site/components/route-link.component';
import { SectionList } from '#site/components/section-list.component';
import { SendBar } from '#site/components/send-bar.component';
import { SignInPrompt } from '#site/components/sign-in-prompt.component';
import { Trail } from '#site/components/trail.component';
import { languageHint } from '#site/lib/language-hint';
import { nextNamespace } from '#site/lib/namespace-filter';
import { projectParams } from '#site/lib/project-id';
import { useLanguageWork } from '#site/lib/use-language-work.hook';
import type { LocaleView } from '#site/lib/views';

function Continue({ view }: Readonly<{ view: LocaleView }>) {
  const next = nextNamespace(view.namespaces);
  if (!next || view.locale.isSource) {
    return null;
  }
  const params = { ...projectParams(view.project.id), locale: view.locale.language.tag };
  return (
    <Button size="sm" icon="player-play" label="Continue translating" asChild>
      <RouteLink to="/$owner/$repo/$locale/$" params={{ ...params, _splat: next.file }} />
    </Button>
  );
}

function Heading({ view }: Readonly<{ view: LocaleView }>) {
  const { language, states } = view.locale;
  return (
    <Column gap={12}>
      <Trail project={view.project.id} language={language} />
      <PageHeader.Root>
        <PageHeader.Title>{language.name}</PageHeader.Title>
        <PageHeader.Subtitle>{languageHint(language, states)}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <Continue view={view} />
        </PageHeader.Actions>
      </PageHeader.Root>
      <Row gap={8} wrap align="center">
        <LanguageBadges locale={view.locale} />
      </Row>
    </Column>
  );
}

/** One language of a project: how far it has come, its sections, and what the viewer has to send in it. */
export function LanguagePage({ view }: Readonly<{ view: LocaleView }>) {
  const { language, progress, stage } = view.locale;
  const { work, act } = useLanguageWork(view);
  return (
    <LinguaPage>
      <Heading view={view} />
      <Box p={16} radius="xl" bg="surface1" border="border">
        <ProgressMeter progress={progress} stage={stage} label={`${language.name} progress`} />
      </Box>
      {view.viewer ? null : <SignInPrompt />}
      <SectionList view={view} />
      {view.viewer ? <SendBar work={work} act={act} /> : null}
    </LinguaPage>
  );
}
