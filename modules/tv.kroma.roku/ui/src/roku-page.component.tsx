import { useT } from '@kromatv/module-sdk';
import { Button, PageHeader } from '@kromatv/ui/kit';
import { AddBox } from './add-box.component';
import { useAdd, useScan, useStatus } from './api.gen';
import { Boxes } from './boxes.component';
import { PasswordCard } from './password-card.component';
import { Refusal } from './refusal.component';

export default function RokuPage() {
  const t = useT();
  const view = useStatus();
  const scan = useScan();
  const add = useAdd();
  const busy = scan.busy || add.busy;
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('roku.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('roku.subtitle')}</PageHeader.Subtitle>
        <Refusal reason={scan.error} />
        <PageHeader.Actions>
          <Button
            label={busy ? t('roku.scanning') : t('roku.scan')}
            icon="refresh"
            variant="primary"
            size="sm"
            onPress={() => void scan.run()}
            disabled={busy}
          />
        </PageHeader.Actions>
      </PageHeader.Root>
      <PasswordCard view={view} />
      <Boxes view={view}>
        <AddBox add={add} busy={busy} />
      </Boxes>
    </>
  );
}
