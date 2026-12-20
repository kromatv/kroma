import type { NotificationAction } from '@kromatv/client/notifications';
import { Button, type ButtonVariant, Row } from '@kromatv/ui/kit';
import { useState } from 'react';

const VARIANT: Record<NotificationAction['style'], ButtonVariant> = {
  primary: 'primary',
  default: 'glass',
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

/** A notification's buttons, in the order the server sent them, laid under
 *  its card rather than inside it, so a press never also opens the row. While
 *  one press runs, that button spins and the others wait. The shell decides
 *  what a press does and where the row starts its text. */
export function NotificationButtons({
  actions,
  inset,
  onPress,
}: Readonly<{
  actions: readonly NotificationAction[];
  inset: number;
  onPress: (action: string) => Promise<void>;
}>) {
  const { pressing, press } = usePressing(onPress);
  if (actions.length === 0) {
    return null;
  }
  return (
    <Row wrap gap={8} ps={inset} pe={16} pb={12}>
      {actions.map((action) => (
        <Button
          key={action.id}
          size="sm"
          variant={VARIANT[action.style]}
          label={action.label}
          loading={pressing === action.id}
          disabled={pressing !== null && pressing !== action.id}
          onPress={() => press(action.id)}
        />
      ))}
    </Row>
  );
}
