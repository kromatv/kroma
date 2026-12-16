import type { Importer, ImporterList } from '@kromatv/client/importers';
import { useT } from '@kromatv/ui';
import { Box, Button, Callout, Grid, ListRow, Skeleton, styles, useStyles } from '@kromatv/ui/kit';
import { ImportFrame } from '#admin/features/import/import-frame.component';
import { useImportSession } from '#admin/features/import/import-session.component';
import { ImporterIcon } from '#admin/features/import/importer-icon.component';
import { StepFailure } from '#admin/features/import/step-failure.component';
import { useImporters } from '#admin/features/import/use-importers.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const CHOICE_MIN = 240;
const FIRST_ROOM = 480;

const sDefinition = styles({ fill: { flex: 1 } });

interface SourceProps {
  onBack?: () => void;
  onSkip?: () => void;
}

function ImporterRow({ importer, onPick }: Readonly<{ importer: Importer; onPick: () => void }>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <ListRow.Root size="md" ground="surface" onPress={onPick} style={s.fill}>
      <ListRow.Leading>
        <ImporterIcon importer={importer} />
      </ListRow.Leading>
      <ListRow.Label>{importer.label ?? importer.name}</ListRow.Label>
      {importer.installed ? null : <ListRow.Hint>{t('setup.importInstalls')}</ListRow.Hint>}
    </ListRow.Root>
  );
}

function NoSource() {
  return (
    <Box flex justify="center">
      <EmptyNote
        size="md"
        icon="plug-connected-x"
        title="setup.importNoneTitle"
        hint="setup.importNone"
      />
    </Box>
  );
}

function RegistryDown({ error }: Readonly<{ error: string | undefined }>) {
  const t = useT();
  if (!error) {
    return null;
  }
  return (
    <Callout.Root tone="neutral" icon="alert-triangle" size="sm">
      <Callout.Title>{t('setup.importRegistryDown')}</Callout.Title>
      <Callout.Detail>{error}</Callout.Detail>
    </Callout.Root>
  );
}

function Sources({ list }: Readonly<{ list: ImporterList }>) {
  const { update } = useImportSession();
  if (list.importers.length === 0) {
    return (
      <>
        <NoSource />
        <RegistryDown error={list.registryError} />
      </>
    );
  }
  return (
    <>
      <Grid min={CHOICE_MIN} width={FIRST_ROOM} gap={12}>
        {list.importers.map((importer) => (
          <ImporterRow
            key={importer.id}
            importer={importer}
            onPick={() => update({ importer: importer.id })}
          />
        ))}
      </Grid>
      <RegistryDown error={list.registryError} />
    </>
  );
}

function SourceActions({ onBack, onSkip }: Readonly<SourceProps>) {
  const t = useT();
  if (!onBack && !onSkip) {
    return null;
  }
  return (
    <ImportFrame.Footer>
      {onBack ? <ImportFrame.Previous onPress={onBack} /> : null}
      <ImportFrame.Actions>
        {onSkip ? <Button variant="ghost" label={t('setup.skip')} onPress={onSkip} /> : null}
      </ImportFrame.Actions>
    </ImportFrame.Footer>
  );
}

function SourcesLoading() {
  return (
    <Box gap={8}>
      <Skeleton w="100%" h={84} radius="lg" />
      <Skeleton w="100%" h={84} radius="lg" />
    </Box>
  );
}

/** Which server the owner comes from. The choice is the list of importers the
 * server can use, each in its own name. */
export function ImportSource({ onBack, onSkip }: Readonly<SourceProps>) {
  const t = useT();
  const { data, error } = useImporters();
  return (
    <>
      <ImportFrame.Header>
        <ImportFrame.Title>{t('setup.importSourceTitle')}</ImportFrame.Title>
        <ImportFrame.Subtitle>{t('setup.importSourceSub')}</ImportFrame.Subtitle>
      </ImportFrame.Header>
      <ImportFrame.Panel>
        {data ? <Sources list={data} /> : null}
        {!data && !error ? <SourcesLoading /> : null}
        <StepFailure error={error ? t('setup.importListFailed') : null} />
      </ImportFrame.Panel>
      <SourceActions onBack={onBack} onSkip={onSkip} />
    </>
  );
}
