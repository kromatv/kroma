import { PageHeader } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import { type AdminTarget, useAdminPlatform } from '#admin/admin-platform';

/** A page header's back control to `target`, named `label`: a link on the
 *  web, a press that opens the screen in an app. Rendered as the header's own
 *  back part, so it keeps its place beside the title. */
export function useBackLink({ label, ...target }: AdminTarget & { label: string }): ReactElement {
  const { Link, open } = useAdminPlatform();
  return (
    <PageHeader.Back label={label} asChild onPress={() => open(target)}>
      <Link {...target} />
    </PageHeader.Back>
  );
}
