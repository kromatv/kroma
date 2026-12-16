import { entryId, type HomeEntry } from '@kromatv/core';
import type { ReactElement, ReactNode } from 'react';
import { TitleLink } from '#web/shared/ui/navigation/title-link.component';

/** The anchor to an entry's own page, as the one element a control rendered
 * `asChild` takes: `children` is what the control then draws inside it. */
export function entryLink(entry: HomeEntry, children?: ReactNode): ReactElement {
  return (
    <TitleLink type={entry.type} id={entryId(entry)}>
      {children}
    </TitleLink>
  );
}
