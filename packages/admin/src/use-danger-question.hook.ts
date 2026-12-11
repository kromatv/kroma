import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { useConfirm } from '@kromatv/ui/kit';

/** The words of a question that asks before something is lost. */
export interface DangerWords {
  title: MessageKey;
  message: MessageKey;
  confirm: MessageKey;
  cancel: MessageKey;
}

/** Asks, in the console's confirm dialog worded by `words`, before something
 *  is lost; it settles on whether the person went ahead. */
export function useDangerQuestion(words: DangerWords): () => Promise<boolean> {
  const t = useT();
  const confirm = useConfirm();
  return () =>
    confirm({
      title: t(words.title),
      message: t(words.message),
      confirmLabel: t(words.confirm),
      cancelLabel: t(words.cancel),
      destructive: true,
    });
}
