import { useT } from '@kromatv/ui';
import { ListRow } from '@kromatv/ui/kit';
import { GroupSummary } from './group-summary.component';
import { type SettingsPane, paneId } from './panes';
import type { PaneRowEvents } from './use-pane-focus.hook';

interface PaneRowProps {
  pane: SettingsPane;
  active: boolean;
  entry: boolean;
  events: PaneRowEvents;
}

function PaneHint({ pane }: Readonly<{ pane: SettingsPane }>) {
  const t = useT();
  const hint =
    pane.kind === 'group' ? <GroupSummary items={pane.group.summary} /> : pane.hint && t(pane.hint);
  return hint ? <ListRow.Hint lines={1}>{hint}</ListRow.Hint> : null;
}

/** A left-pane row: a group or a panel previews on the right as it takes focus
 * and is entered on OK, an action runs on OK. */
export function PaneRow({ pane, active, entry, events }: Readonly<PaneRowProps>) {
  const t = useT();
  const id = paneId(pane);
  const face = pane.kind === 'group' ? pane.group : pane;
  return (
    <ListRow.Root
      ground="surface"
      size="tv"
      icon={face.icon}
      autoFocus={entry}
      selected={active}
      chevron={pane.kind !== 'action'}
      focusHandle={(handle) => events.register(id, handle)}
      onFocus={() => events.onFocus(id)}
      onBlur={events.onBlur}
      onPress={pane.kind === 'action' ? pane.run : events.onEnter}
    >
      <ListRow.Label>{t(face.label)}</ListRow.Label>
      <PaneHint pane={pane} />
    </ListRow.Root>
  );
}
