import { IconButton, Row } from '@kromatv/ui/kit';
import type { HoldEntry } from './hold-menu/hold-menu-props';

interface SwipedActionsProps {
  entries: readonly HoldEntry[];
  /** Puts the row back in its place, which a press does before it acts. */
  close: () => void;
}

/** The entries of a row's menu as the round buttons a swipe uncovers. The one
 *  whose key is `delete` is red. */
export function SwipedActions({ entries, close }: Readonly<SwipedActionsProps>) {
  return (
    <Row align="center" gap={8} px={12}>
      {entries.map((entry) => (
        <IconButton
          key={entry.key}
          icon={entry.icon}
          label={entry.label}
          diameter={44}
          variant={entry.key === 'delete' ? 'danger' : 'glass'}
          onPress={() => {
            close();
            entry.onSelect();
          }}
        />
      ))}
    </Row>
  );
}
