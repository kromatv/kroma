import { useT } from '@kromatv/module-sdk';
import { useAcquisitionApi } from './api.hook';
import type { QualityProfile } from './rules-schemas';
import { useDeleteQuestion } from './use-delete-question.hook';
import { useRulesSave } from './use-rules-save.hook';

export function useProfileChanges(onSaved: () => Promise<void>) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const agreesTo = useDeleteQuestion();
  const { busy, error, save } = useRulesSave({ onSaved });

  const makeDefault = ({ id }: QualityProfile) => save(() => acquisition.setDefaultProfile(id));

  const remove = async ({ id, name }: QualityProfile) => {
    if (await agreesTo(t('acq.profileDeleteTitle', { name }), t('acq.profileDeleteHint'))) {
      await save(() => acquisition.deleteProfile(id));
    }
  };

  return { busy, error, makeDefault, remove };
}
