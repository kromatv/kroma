import { apiErrorText, type ModuleTranslate, useT } from '@kromatv/module-sdk';
import { type ConfirmOptions, useConfirm } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { OrganizePlan, OrganizeResult } from './api.gen';
import { useTorrentsApi } from './api.hook';

const question = (t: ModuleTranslate): ConfirmOptions => ({
  title: t('naming.confirmTitle'),
  message: t('naming.confirmBody'),
  confirmLabel: t('naming.confirmApply'),
  cancelLabel: t('common.cancel'),
});

/** Renaming the library to its templates: `preview` asks for the plan, `apply`
 *  runs it once the person confirms, and `notice` says how the last one ended. */
export function useLibraryRename() {
  const t = useT();
  const torrents = useTorrentsApi();
  const confirm = useConfirm();
  const [plan, setPlan] = useState<OrganizePlan | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const during = (work: Promise<void>, failure: string) => {
    setBusy(true);
    void work
      .catch((e: unknown) => setNotice(apiErrorText(e, failure)))
      .finally(() => setBusy(false));
  };

  const preview = () => {
    setNotice(null);
    during(torrents.organizePreview().then(setPlan), t('naming.previewFailed'));
  };

  const report = ({ moved, failed }: OrganizeResult) => {
    setNotice(t('naming.applied', { moved: String(moved), failed: String(failed) }));
    setPlan(null);
  };

  const apply = async () => {
    if (await confirm(question(t))) {
      during(torrents.organizeApply().then(report), t('naming.applyFailed'));
    }
  };

  return { plan, notice, busy, preview, apply };
}
