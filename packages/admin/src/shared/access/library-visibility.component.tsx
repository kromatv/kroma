import type { AdminLibrary } from '@kromatv/client/library';
import type { LibraryId } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, ChoiceList, Row, Switch, Text } from '@kromatv/ui/kit';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { Polled } from '#admin/shared/page/poll-status.component';

/** A member's library grant as a label. A named grant stays a count even when it
 * happens to name every library today: a library added tomorrow would not be in
 * it. */
export function accessLabel(granted: readonly LibraryId[] | null, t: Translate): string {
  if (granted === null) {
    return t('admin.allLibraries');
  }
  if (granted.length === 0) {
    return t('admin.noLibraryGranted');
  }
  return t('admin.libraryCount', { count: granted.length });
}

type Grant = readonly LibraryId[] | null;

function EveryLibrary({
  granted,
  onChange,
}: Readonly<{ granted: Grant; onChange: (next: Grant) => void }>) {
  const t = useT();
  return (
    <Row between gap={16}>
      <Box flex minW={0}>
        <Text variant="label">{t('admin.allLibraries')}</Text>
        <Text variant="meta" color="textDim" mt={2}>
          {t('admin.visibleLibrariesHint')}
        </Text>
      </Box>
      <Switch
        checked={granted === null}
        onCheckedChange={(every) => onChange(every ? null : [])}
        label={t('admin.allLibraries')}
      />
    </Row>
  );
}

interface PickerProps {
  libraries: readonly AdminLibrary[];
  granted: readonly LibraryId[];
  onChange: (next: readonly LibraryId[]) => void;
}

function LibraryPicker({ libraries, granted, onChange }: Readonly<PickerProps>) {
  const t = useT();
  const pick = (next: string[]) => {
    const chosen = new Set(next);
    onChange(libraries.filter((lib) => chosen.has(lib.id)).map((lib) => lib.id));
  };
  return (
    <Box mt={12}>
      <ChoiceList.Root
        mode="multiple"
        size="sm"
        label={t('admin.visibleLibraries')}
        value={granted}
        onValueChange={pick}
      >
        {libraries.map((lib) => (
          <ChoiceList.Item key={lib.id} value={lib.id}>
            <ChoiceList.Label>{lib.name}</ChoiceList.Label>
            <ChoiceList.Hint>{t('admin.itemsCount', { count: lib.itemCount })}</ChoiceList.Hint>
          </ChoiceList.Item>
        ))}
      </ChoiceList.Root>
      {libraries.length === 0 ? (
        <Text variant="meta" color="textDim">
          {t('admin.noLibraries')}
        </Text>
      ) : null}
    </Box>
  );
}

/** Which libraries a member sees: every one, today's and tomorrow's, or the ones
 *  picked by name. */
export function LibraryVisibility({
  granted,
  onChange,
}: Readonly<{ granted: Grant; onChange: (next: Grant) => void }>) {
  const t = useT();
  const { client } = useAdminHost();
  const poll = usePoll(['admin', 'libraries'], () => client.library.list(), 30000);
  return (
    <Box>
      <Text variant="overline" color="textDim" mb={8}>
        {t('admin.visibleLibraries')}
      </Text>
      <EveryLibrary granted={granted} onChange={onChange} />
      {granted === null ? null : (
        <Polled poll={poll} rows={3}>
          {({ libraries }) => (
            <LibraryPicker libraries={libraries} granted={granted} onChange={onChange} />
          )}
        </Polled>
      )}
    </Box>
  );
}
