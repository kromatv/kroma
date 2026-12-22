import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import { ListRow } from '@kromatv/ui/kit/molecules/list-row';
import { Section } from '@kromatv/ui/kit/molecules/section';
import { LanguageBadges, StageLegend } from '#site/components/language-badges.component';
import { ProgressRow } from '#site/components/progress-row.component';
import { RouteLink } from '#site/components/route-link.component';
import { listedHint } from '#site/lib/language-hint';
import { projectParams } from '#site/lib/project-id';
import type { LocaleSummary, ProjectView } from '#site/lib/views';

function LanguageRow({ project, locale }: Readonly<{ project: string; locale: LocaleSummary }>) {
  const facts = {
    title: locale.language.name,
    badges: <LanguageBadges locale={locale} />,
    hint: listedHint(locale),
    progress: locale.progress,
    stage: locale.stage,
  };
  const params = { ...projectParams(project), locale: locale.language.tag };
  return (
    <ProgressRow facts={facts}>
      {(parts) => (
        <RouteLink to="/$owner/$repo/$locale" params={params}>
          {parts}
        </RouteLink>
      )}
    </ProgressRow>
  );
}

function Languages({ view }: Readonly<{ view: ProjectView }>) {
  if (view.locales.length === 0) {
    return (
      <EmptyState.Root size="sm" icon="language-off">
        <EmptyState.Title>No language to translate</EmptyState.Title>
        <EmptyState.Hint>The project’s i18n.json lists no language yet.</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  const sourceFirst = [...view.locales].sort((a, b) => Number(b.isSource) - Number(a.isSource));
  return (
    <ListRow.Group>
      {sourceFirst.map((locale) => (
        <LanguageRow key={locale.language.tag} project={view.project.id} locale={locale} />
      ))}
    </ListRow.Group>
  );
}

/** The languages of a project, the source first, each with how far it has come, then what their stages mean. */
export function LanguageList({ view }: Readonly<{ view: ProjectView }>) {
  return (
    <Section.Root gap={16}>
      <Section.Header>
        <Section.Title>Languages</Section.Title>
      </Section.Header>
      <Languages view={view} />
      <StageLegend />
    </Section.Root>
  );
}
