import { Column } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { CopyValue } from '#site/components/copy-value.component';
import { RepositoryRow } from '#site/components/repository-row.component';
import { SetupStep } from '#site/components/setup-step.component';
import { repositoriesState } from '#site/lib/sync-facts';
import type { RepositoryStatus } from '#site/lib/views';

function AddRepository() {
  return (
    <Column gap={8}>
      <Text>
        To add one, list it in the Worker variable <Text font="mono">LINGUA_PROJECTS</Text> and
        commit a <Text font="mono">lingua.json</Text> at its root.
      </Text>
      <CopyValue label="LINGUA_PROJECTS" value="owner/repo, owner/other@branch" />
      <Text color="textMuted">
        Entries are comma separated: <Text font="mono">owner/repo</Text> tracks the default branch,{' '}
        <Text font="mono">owner/repo@branch</Text> another one. The repository must be public. The
        next sync, within five minutes, picks it up.
      </Text>
    </Column>
  );
}

/** The repositories step of the status page: where each listed repository stands, and how to list another. */
export function RepositoriesStep({
  repositories,
  canSync,
}: Readonly<{ repositories: readonly RepositoryStatus[]; canSync: boolean }>) {
  return (
    <SetupStep
      title="Repositories"
      purpose="The public repositories Lingua translates. It reads each one every five minutes, and when one of its pages opens."
      state={repositoriesState(repositories.map((repository) => repository.sync))}
    >
      {repositories.map((repository) => (
        <RepositoryRow key={repository.id} repository={repository} canSync={canSync} />
      ))}
      <AddRepository />
    </SetupStep>
  );
}
