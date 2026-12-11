import { Text } from '@kromatv/ui/kit';

/** What a dialog's last attempt failed on, as the server said it, or nothing. */
export function DialogError({ error }: Readonly<{ error: string | null }>) {
  if (!error) {
    return null;
  }
  return (
    <Text variant="meta" color="danger">
      {error}
    </Text>
  );
}
