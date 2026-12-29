import { Button, FocusColumn, ListRow, styles } from '@kromatv/ui/kit';
import type { TitleAction } from '#tv/features/catalog/title-action';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useTitleActions } from '#tv/features/catalog/use-title-actions.hook';

const s = styles({ actions: { gap: 18 } });

interface TitlePeekActionsProps {
  title: HeldTitle;
  onClose: () => void;
}

function ActionRow({ icon, label, run }: Readonly<Omit<TitleAction, 'id'>>) {
  return (
    <ListRow.Root icon={icon} size="tv" chevron={false} onPress={run}>
      <ListRow.Label>{label}</ListRow.Label>
    </ListRow.Root>
  );
}

/** What can be done with a held title: play it first, the rest under it. A press closes the title. */
export function TitlePeekActions({ title, onClose }: Readonly<TitlePeekActionsProps>) {
  const [play, ...rest] = useTitleActions(title);
  const press = (action: TitleAction | undefined) => () => {
    onClose();
    action?.run();
  };

  return (
    <FocusColumn style={s.actions}>
      <Button
        size="tv"
        block
        autoFocus
        icon={play?.icon}
        label={play?.label}
        onPress={press(play)}
      />
      <ListRow.Group>
        {rest.map((action) => (
          <ActionRow key={action.id} {...action} run={press(action)} />
        ))}
      </ListRow.Group>
    </FocusColumn>
  );
}
