import { FocusColumn, ListRow, styles } from '@kromatv/ui/kit';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useTitleActions } from '#tv/features/catalog/use-title-actions.hook';

const s = styles({ actions: { gap: 12 } });

/** What can be done with a held title, one row for each thing. A press closes what holds the list. */
export function TitleActionList({
  title,
  onClose,
}: Readonly<{ title: HeldTitle; onClose: () => void }>) {
  const actions = useTitleActions(title);

  return (
    <FocusColumn style={s.actions}>
      {actions.map((action, at) => (
        <ListRow.Root
          key={action.id}
          icon={action.icon}
          size="tv"
          ground="surface"
          chevron={false}
          autoFocus={at === 0}
          onPress={() => {
            onClose();
            action.run();
          }}
        >
          <ListRow.Label>{action.label}</ListRow.Label>
        </ListRow.Root>
      ))}
    </FocusColumn>
  );
}
