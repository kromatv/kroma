import { Callout } from '@kromatv/ui/kit';

/** Why the last attempt failed, or nothing while it has not. */
export function FailureNote({ text }: Readonly<{ text: string | null }>) {
  if (!text) {
    return null;
  }
  return (
    <Callout.Root size="sm" tone="danger" icon="alert-triangle">
      <Callout.Title>{text}</Callout.Title>
    </Callout.Root>
  );
}
