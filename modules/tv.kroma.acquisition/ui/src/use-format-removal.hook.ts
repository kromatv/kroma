import { useT } from '@kromatv/module-sdk';
import { useAcquisitionApi } from './api.hook';
import type { CustomFormat } from './rules-schemas';
import { useDeleteQuestion } from './use-delete-question.hook';
import { useRulesSave } from './use-rules-save.hook';

export function useFormatRemoval(onSaved: () => Promise<void>) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const agreesTo = useDeleteQuestion();
  const { busy, error, save } = useRulesSave({ onSaved });

  const remove = async ({ id, name }: CustomFormat) => {
    if (await agreesTo(t('acq.formatDeleteTitle', { name }), t('acq.formatDeleteHint'))) {
      await save(() => acquisition.deleteFormat(id));
    }
  };

  return { busy, error, remove };
}
