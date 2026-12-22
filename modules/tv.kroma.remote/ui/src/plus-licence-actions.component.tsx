import { useT } from '@kromatv/module-sdk';
import { Button, Row, useConfirm } from '@kromatv/ui/kit';
import type { Licence } from './api.gen';
import type { PlusActs } from './use-plus-acts.hook';

interface PlusLicenceActionsProps {
  licence: Licence;
  acts: PlusActs;
}

export function PlusLicenceActions({ licence, acts }: Readonly<PlusLicenceActionsProps>) {
  const t = useT();
  const { newKey, release } = useConfirmedActs(acts);
  const { busy } = acts;
  return (
    <Row wrap gap={12}>
      {licence.isManaged ? <Manage acts={acts} /> : null}
      <Button
        size="sm"
        variant="outline"
        icon="key"
        label={t('admin.plusNewKey')}
        disabled={busy}
        onPress={() => void newKey()}
      />
      <Button
        size="sm"
        variant="ghost"
        label={t('admin.plusRelease')}
        disabled={busy}
        onPress={() => void release()}
      />
    </Row>
  );
}

function Manage({ acts }: Readonly<{ acts: PlusActs }>) {
  const t = useT();
  return (
    <Button
      size="sm"
      icon="external-link"
      label={t('admin.plusManage')}
      disabled={acts.busy}
      onPress={() => void acts.manage()}
    />
  );
}

function useConfirmedActs(acts: PlusActs) {
  const t = useT();
  const confirm = useConfirm();
  const cancelLabel = t('common.cancel');
  const newKey = async () => {
    const title = t('admin.plusNewKey');
    const message = t('admin.plusNewKeyHint');
    if (await confirm({ title, message, confirmLabel: title, cancelLabel })) {
      await acts.newKey();
    }
  };
  const release = async () => {
    const title = t('admin.plusRelease');
    const message = t('admin.plusReleaseHint');
    if (await confirm({ title, message, confirmLabel: title, cancelLabel, destructive: true })) {
      await acts.release();
    }
  };
  return { newKey, release };
}
