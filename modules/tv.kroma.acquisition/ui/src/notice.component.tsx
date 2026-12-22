import { Callout } from '@kromatv/ui/kit';

/** One line on how an action went, and nothing while there is none to say. */
export function Notice({
  tone,
  text,
}: Readonly<{ tone: 'danger' | 'success'; text: string | null }>) {
  if (!text) {
    return null;
  }
  return (
    <Callout.Root tone={tone}>
      <Callout.Title>{text}</Callout.Title>
    </Callout.Root>
  );
}
