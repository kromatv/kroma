import { Denied, ModuleFailed, ModuleLoading, useCap, useT } from '@kromatv/module-sdk';
import { PageHeader } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import type { NamingView } from './api.gen';
import { useTorrentsApi } from './api.hook';
import { NamingForm } from './naming-form.component';
import { NamingTokenModal } from './naming-tokens.component';
import { RenameSection } from './rename-section.component';

/** The naming page (`/admin/naming`): the templates with a live sample, then a
 *  library-wide rename. Default export so the module runtime can `React.lazy`
 *  it into its own chunk. */
export default function NamingPage() {
  const t = useT();
  const torrents = useTorrentsApi();
  const canManage = useCap('library.manage');
  const [stored, setStored] = useState<NamingView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    torrents
      .naming()
      .then(setStored)
      .catch(() => setFailed(true));
  }, [torrents]);

  if (!canManage) {
    return <Denied />;
  }
  if (!stored) {
    return failed ? <ModuleFailed /> : <ModuleLoading />;
  }
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.namingTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.namingSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <NamingForm stored={stored} />
      <RenameSection />
      <NamingTokenModal />
    </>
  );
}
