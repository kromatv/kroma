import { useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import type { QualityProfile } from './rules-schemas';
import { type AfterSave, useRulesSave } from './use-rules-save.hook';

export function useProfileForm(profile: QualityProfile, whenSaved: AfterSave) {
  const t = useT();
  const { saveProfile } = useAcquisitionApi();
  const [draft, setDraft] = useState(profile);
  const { busy, error, save } = useRulesSave(whenSaved);
  const name = draft.name.trim();
  const notice = t('acq.profileSaved', { name });
  return {
    draft,
    setDraft,
    busy,
    error,
    ready: name !== '',
    save: () => void save(() => saveProfile({ ...draft, name }), notice),
  };
}
