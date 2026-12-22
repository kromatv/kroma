import type { RequestKind, SearchScope } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { Button, useBreakpoint } from '@kromatv/ui/kit';
import type { JudgedFile } from './judgement-schemas';
import { SearchResultsDialog } from './search-results-dialog.component';
import { unitTag } from './unit-tag';
import { upgradeScope } from './upgrade-scope';
import { useSearchDialog } from './use-search-dialog.hook';

interface UpgradeSearchButtonProps {
  kind: RequestKind;
  tmdbId: number;
  title: string;
  files: readonly JudgedFile[];
}

export function UpgradeSearchButton(props: Readonly<UpgradeSearchButtonProps>) {
  const { kind, tmdbId, title, files } = props;
  const t = useT();
  const search = useSearchDialog(kind, tmdbId);
  const narrow = useBreakpoint() === 'base';
  const scope = upgradeScope(kind, files);
  return (
    <>
      <Button
        size="sm"
        variant="primary"
        icon="search"
        block={narrow}
        label={t('acq.improveNow')}
        loading={search.busy}
        onPress={() => search.open(scope)}
      />
      {search.opened ? (
        <SearchResultsDialog subject={subjectOf(title, scope)} {...search.results} />
      ) : null}
    </>
  );
}

function subjectOf(title: string, scope: SearchScope): string {
  switch (scope.scope) {
    case 'season':
      return `${title} ${unitTag(scope.season)}`;
    case 'episode':
      return `${title} ${unitTag(scope.season, scope.episode)}`;
    default:
      return title;
  }
}
