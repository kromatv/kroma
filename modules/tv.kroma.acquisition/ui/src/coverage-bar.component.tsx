import { useT } from '@kromatv/module-sdk';
import { Button, Row, Text } from '@kromatv/ui/kit';
import { type CoverageDraft, isEmpty } from './coverage-draft';
import { Notice } from './notice.component';
import type { CoverageEdit } from './use-coverage-edit.hook';

function CoverageActions({
  coverage,
  draft,
}: Readonly<{ coverage: CoverageEdit; draft: CoverageDraft }>) {
  const t = useT();
  return (
    <Row wrap gap={8}>
      <Button
        variant="ghost"
        size="sm"
        label={t('common.cancel')}
        onPress={() => coverage.change(null)}
      />
      <Button
        size="sm"
        icon="check"
        label={t('requests.coverageSave')}
        onPress={coverage.save}
        loading={coverage.saving}
        disabled={isEmpty(draft)}
      />
    </Row>
  );
}

/** What the pick in progress comes to, and the two ways out of it. Nothing
 *  while no pick is open. */
export function CoverageBar({ coverage }: Readonly<{ coverage: CoverageEdit }>) {
  const t = useT();
  if (!coverage.draft) {
    return null;
  }
  return (
    <>
      <Row wrap between gap={10} align="center">
        <Text variant="meta" color="textDim">
          {t('requests.coverageCount', { count: coverage.episodeCount })}
        </Text>
        <CoverageActions coverage={coverage} draft={coverage.draft} />
      </Row>
      <Notice tone="danger" text={coverage.failure} />
    </>
  );
}
