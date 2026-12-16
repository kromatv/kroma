import { PageHeader } from '@kromatv/ui/kit';
import type { ReactElement } from 'react';
import { type AdminTarget, useAdminPlatform } from '#admin/shared/platform/admin-platform';

/** A page header's back control to `target`, named `label`: a link on the
 *  web, a press that opens the screen in an app. Rendered as the header's own
 *  back part, so it keeps its place beside the title. Null where the shell
 *  draws the way back in its own bar. */
export function useBackLink({
  label,
  ...target
}: AdminTarget & { label: string }): ReactElement | null {
  const { Link, open, drawsBack } = useAdminPlatform();
  if (drawsBack) {
    return null;
  }
  return (
    <PageHeader.Back label={label} asChild onPress={() => open(target)}>
      <Link {...target} />
    </PageHeader.Back>
  );
}
