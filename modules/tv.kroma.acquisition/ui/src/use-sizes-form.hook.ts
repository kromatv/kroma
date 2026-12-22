import { useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import type { RulesView } from './rules-schemas';
import { badCell, draftOfSizes, RUNTIME_OF, type SizeTable, setCell, toSizes } from './sizes-draft';
import { useRulesSave } from './use-rules-save.hook';

export function useSizesForm({ sizes, qualities }: RulesView, onSaved: () => Promise<void>) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const [draft, setDraft] = useState(() => draftOfSizes(sizes, qualities));
  const { busy, error, save } = useRulesSave({ onSaved });
  return {
    draft,
    bad: badCell(draft, qualities),
    busy,
    error,
    onCell: (key: string, value: string) => setDraft((was) => setCell(was, key, value)),
    onRuntime: (table: SizeTable, minutes: string) =>
      setDraft((was) => ({ ...was, [RUNTIME_OF[table]]: minutes })),
    save: () => save(() => acquisition.saveSizes(toSizes(draft, qualities)), t('acq.sizesSaved')),
  };
}
