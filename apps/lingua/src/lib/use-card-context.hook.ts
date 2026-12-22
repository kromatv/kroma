import { useConfirmMessage } from '#site/lib/use-confirm-message.hook';
import { useLinkedKey } from '#site/lib/use-linked-key.hook';
import type { MessageTarget } from '#site/lib/use-message-save.hook';
import type { NamespaceView } from '#site/lib/views';

/** What one message of the editor is shown with: whether the viewer may edit and confirm it, which form a link named, and the notes already shown above the list. */
export interface CardContext {
  target: MessageTarget;
  editable: boolean;
  linked: string | null;
  shared: readonly string[];
  confirm: { busy: boolean; run: (key: string) => void };
}

/** What every message of `view` is shown with, `shared` being the notes the page shows once above them all. */
export function useCardContext(view: NamespaceView, shared: readonly string[]): CardContext {
  const target = { project: view.project.id, locale: view.locale.language.tag, file: view.file };
  const confirming = useConfirmMessage(target);
  return {
    target,
    editable: view.viewer !== null,
    linked: useLinkedKey(),
    shared,
    confirm: { busy: confirming.busy, run: (key) => void confirming.confirm(key) },
  };
}
