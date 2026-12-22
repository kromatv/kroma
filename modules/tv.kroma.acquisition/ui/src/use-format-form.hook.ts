import { useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { useAcquisitionApi } from './api.hook';
import { conditionsOf } from './condition-draft';
import { freeId } from './profile-draft';
import type { CustomFormat } from './rules-schemas';
import { useConditionRows } from './use-condition-rows.hook';
import { type AfterSave, useRulesSave } from './use-rules-save.hook';

export function useFormatForm(
  format: CustomFormat,
  taken: readonly string[],
  whenSaved: AfterSave,
) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const [typed, setTyped] = useState(format.name);
  const list = useConditionRows(format.conditions);
  const { busy, error, save } = useRulesSave(whenSaved);
  const name = typed.trim();
  const conditions = conditionsOf(list.rows);
  const id = format.id || freeId(typed, taken);
  return {
    typed,
    setTyped,
    list,
    conditions,
    busy,
    error,
    ready: name !== '' && conditions.length > 0,
    save: () =>
      void save(
        () => acquisition.saveFormat({ id, name, conditions }),
        t('acq.formatSaved', { name }),
      ),
  };
}
