import { shortPath } from '@kromatv/admin';
import type { AdminLibrary } from '@kromatv/client/library';
import { useT } from '@kromatv/ui';
import { Button, GuidedFlow, IconButton, ListRow, Text } from '@kromatv/ui/kit';
import { useRemoveLibrary } from '#web/features/setup/media/use-libraries.hook';
import type { ScanFeed } from '#web/features/setup/scan-feed';
import { ScanLive } from '#web/features/setup/scan-live.component';
import { StepFooter } from '#web/features/setup/step-footer.component';
import { StepHeader } from '#web/features/setup/step-header.component';

function LibraryRows({ libraries }: Readonly<{ libraries: readonly AdminLibrary[] }>) {
  const t = useT();
  const remove = useRemoveLibrary();
  return (
    <ListRow.Group>
      {libraries.map((library) => (
        <ListRow.Root key={library.id} icon="folder" label={library.name} chevron={false}>
          <ListRow.Label>{library.name}</ListRow.Label>
          <ListRow.Hint lines={1}>{library.folders.map(shortPath).join(', ')}</ListRow.Hint>
          <ListRow.Trailing>
            <IconButton
              variant="ghost"
              diameter={32}
              glyph={16}
              icon="trash"
              label={t('setup.mediaRemove', { name: library.name })}
              onPress={() => void remove(library.id)}
            />
          </ListRow.Trailing>
        </ListRow.Root>
      ))}
    </ListRow.Group>
  );
}

interface LibraryArrivingProps {
  libraries: readonly AdminLibrary[];
  feed: ScanFeed;
  onAddMore: () => void;
  onBack: () => void;
  onContinue: () => void;
}

/** The library as the scan fills it, and the folders it is made of. */
export function LibraryArriving({ libraries, feed, ...on }: Readonly<LibraryArrivingProps>) {
  const t = useT();
  return (
    <>
      <StepHeader title={t('setup.mediaLiveTitle')} subtitle={t('setup.mediaLiveSub')} />
      <GuidedFlow.Panel>
        <ScanLive feed={feed} />
        <LibraryRows libraries={libraries} />
        <Button
          variant="outline"
          size="md"
          icon="folder-plus"
          label={t('setup.mediaAddMore')}
          onPress={on.onAddMore}
        />
        <Text variant="meta" color="textDim">
          {t('setup.mediaRemoveHint')}
        </Text>
      </GuidedFlow.Panel>
      <StepFooter onBack={on.onBack}>
        <GuidedFlow.Next onPress={on.onContinue} />
      </StepFooter>
    </>
  );
}
