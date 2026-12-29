import { type IconName, ListRow } from '@kromatv/ui/kit';
import { type RefObject, useRef } from 'react';
import { RoundAction } from '#mobile/components/secondary-actions.component';
import { SheetBody, type SheetHandle, SheetModal, SheetTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

/** One line of a title's More sheet. */
export interface MoreEntry {
  key: string;
  icon: IconName;
  label: string;
  onSelect(): void;
}

function applies(entry: MoreEntry | null): entry is MoreEntry {
  return entry !== null;
}

function EntryRow({ entry, onPress }: Readonly<{ entry: MoreEntry; onPress(): void }>) {
  return (
    <ListRow.Root icon={entry.icon} chevron={false} onPress={onPress}>
      <ListRow.Label>{entry.label}</ListRow.Label>
    </ListRow.Root>
  );
}

interface ActionSheetProps {
  ref: RefObject<SheetHandle | null>;
  title: string;
  entries: readonly MoreEntry[];
}

function ActionSheet({ ref, title, entries }: Readonly<ActionSheetProps>) {
  return (
    <SheetModal ref={ref} title={title}>
      <SheetBody>
        <SheetTitle>{title}</SheetTitle>
        <ListRow.Group>
          {entries.map((entry) => (
            <EntryRow
              key={entry.key}
              entry={entry}
              onPress={() => ref.current?.dismiss(() => entry.onSelect())}
            />
          ))}
        </ListRow.Group>
      </SheetBody>
    </SheetModal>
  );
}

/** The More round, and the sheet it opens on the title's other actions, skipping
 *  the nulls. */
export function MoreActions({
  title,
  entries,
}: Readonly<{ title: string; entries: readonly (MoreEntry | null)[] }>) {
  const t = useT();
  const sheet = useRef<SheetHandle>(null);
  return (
    <>
      <RoundAction icon="dots" label={t('content.more')} onPress={() => sheet.current?.present()} />
      <ActionSheet ref={sheet} title={title} entries={entries.filter(applies)} />
    </>
  );
}
