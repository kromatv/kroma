import type { NotificationAction } from '@kromatv/client/notifications';
import { Button, type ButtonVariant, Row } from '@kromatv/ui/kit';
import { type ReactElement, useState } from 'react';

const VARIANT: Record<NotificationAction['style'], ButtonVariant> = {
  primary: 'glass',
  default: 'ghost',
  danger: 'dangerGhost',
};

function usePressing(onPress: (action: string) => Promise<void>) {
  const [pressing, setPressing] = useState<string | null>(null);
  const press = (action: string) => {
    setPressing(action);
    void onPress(action).finally(() => setPressing(null));
  };
  return { pressing, press };
}

/** Draws the anchor a link button is, for its destination. */
export type LinkFor = (href: string, onFollow: () => void) => ReactElement;

function anchorOf(
  action: NotificationAction,
  link: LinkFor | undefined,
  onFollow: () => void,
): ReactElement | undefined {
  return action.kind === 'link' && action.href && link ? link(action.href, onFollow) : undefined;
}

function ActionButton({
  action,
  pressing,
  link,
  press,
}: Readonly<{
  action: NotificationAction;
  pressing: string | null;
  link: LinkFor | undefined;
  press: (action: string) => void;
}>) {
  const anchor = anchorOf(action, link, () => press(action.id));
  return (
    <Button
      size="sm"
      variant={VARIANT[action.style]}
      label={action.label}
      loading={pressing === action.id}
      disabled={pressing !== null && pressing !== action.id}
      asChild={anchor !== undefined}
      onPress={() => press(action.id)}
    >
      {anchor}
    </Button>
  );
}

const TEXT_START = 76;

/** A notification's buttons, in the order the server sent them, laid under
 *  its card rather than inside it, so a press never also opens the row. None is
 *  filled with the accent, as each row of an inbox may have its own. While one
 *  press runs, that button spins and the others wait. The shell decides what a
 *  press does. Given `link`, a link button is the anchor it returns for the
 *  destination, which calls `onFollow` when followed so the press still reaches
 *  `onPress`. */
export function NotificationButtons({
  actions,
  link,
  onPress,
}: Readonly<{
  actions: readonly NotificationAction[];
  link?: LinkFor;
  onPress: (action: string) => Promise<void>;
}>) {
  const { pressing, press } = usePressing(onPress);
  if (actions.length === 0) {
    return null;
  }
  return (
    <Row wrap gap={8} ps={TEXT_START} pe={16} pb={12}>
      {actions.map((action) => (
        <ActionButton
          key={action.id}
          action={action}
          pressing={pressing}
          link={link}
          press={press}
        />
      ))}
    </Row>
  );
}
