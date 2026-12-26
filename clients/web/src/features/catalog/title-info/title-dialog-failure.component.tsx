import { Callout } from '@kromatv/ui/kit';

/** Why a dialog that changes one title could not read it or change it. Nothing
 * while `text` is null. */
export function TitleDialogFailure({ text }: Readonly<{ text: string | null }>) {
  return text ? (
    <Callout.Root tone="danger">
      <Callout.Title>{text}</Callout.Title>
    </Callout.Root>
  ) : null;
}
