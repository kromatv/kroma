import { Column } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { PageHeader } from '@kromatv/ui/kit/molecules/page-header';
import { AddLanguageDialog } from '#site/components/add-language-dialog.component';
import { LanguageList } from '#site/components/language-list.component';
import { LinguaPage } from '#site/components/lingua-page.component';
import { OutsideLink } from '#site/components/outside-link.component';
import { SyncError } from '#site/components/sync-error.component';
import { SyncStrip } from '#site/components/sync-strip.component';
import { Trail } from '#site/components/trail.component';
import { counted } from '#site/lib/counted';
import { repositoryUrl } from '#site/lib/github-links';
import { useAddingLanguage, useProjectCommands } from '#site/lib/use-adding-language.hook';
import { useProjectSync } from '#site/lib/use-project-sync.hook';
import type { ProjectView } from '#site/lib/views';

function subtitleOf({ project, locales }: ProjectView): string {
  const source = project.source
    ? `Translated from ${project.source.name}`
    : 'No source language set';
  return `${source} · ${counted(locales.length, 'language')} · branch ${project.branch}`;
}

function Heading({ view, onAdd }: Readonly<{ view: ProjectView; onAdd: (() => void) | null }>) {
  const { id } = view.project;
  return (
    <Column gap={12}>
      <Trail project={id} />
      <PageHeader.Root>
        <PageHeader.Title>{id}</PageHeader.Title>
        <PageHeader.Subtitle>{subtitleOf(view)}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <Button variant="ghost" size="sm" icon="brand-github" label="Repository" asChild>
            <OutsideLink to={repositoryUrl(id)} />
          </Button>
          {onAdd ? <Button size="sm" icon="plus" label="Add a language" onPress={onAdd} /> : null}
        </PageHeader.Actions>
      </PageHeader.Root>
    </Column>
  );
}

/** One project: where its sync stands, its languages, and for a signed-in viewer a way to add one. */
export function ProjectPage({ view }: Readonly<{ view: ProjectView }>) {
  const { project } = view;
  const { sync, drive } = useProjectSync(view);
  const { open, add, close } = useAddingLanguage(view);
  useProjectCommands(project.id, { add, drive });
  return (
    <LinguaPage>
      <Heading view={view} onAdd={add} />
      <SyncStrip sync={sync} syncedAt={project.syncedAt} drive={drive} />
      {project.error ? <SyncError error={project.error} /> : null}
      <LanguageList view={view} />
      {open ? (
        <AddLanguageDialog
          project={project.id}
          taken={new Set(view.locales.map((locale) => locale.language.tag))}
          onClose={close}
        />
      ) : null}
    </LinguaPage>
  );
}
