import { Button, useBreakpoint } from '@kromatv/ui/kit';

interface DeleteLineProps {
  /** What it deletes: "Delete the account", never "Delete" alone. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** The button that deletes what a form edits, on a line of its own: the last
 *  thing in the form's body, away from Save. What it opens asks first. */
export function DeleteLine({ label, onPress, disabled }: Readonly<DeleteLineProps>) {
  const phone = useBreakpoint() === 'base';
  return (
    <Button
      variant="dangerGhost"
      icon="trash"
      label={label}
      onPress={onPress}
      disabled={disabled}
      style={{ alignSelf: phone ? 'stretch' : 'flex-start' }}
    />
  );
}
