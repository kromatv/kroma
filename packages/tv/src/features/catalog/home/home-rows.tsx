import type { CardSection, ContinueItem } from '@kromatv/client/media';
import type { ReactNode } from 'react';
import { ContinueTitles } from '#tv/features/catalog/home/continue-titles.component';
import { HomeSection } from '#tv/features/catalog/home/home-section.component';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

/** The rows under the opening of the home, in order: what is left to finish, then each section
 *  that holds a title. They carry no key: a row belongs to its place, and is drawn again there when
 *  another one comes above it. */
export function homeRows(
  continued: ContinueItem[],
  sections: readonly CardSection[],
  onHold: (title: HeldTitle) => void,
): ReactNode[] {
  const rows: ReactNode[] = [];
  if (continued.length > 0) {
    rows.push(<ContinueTitles items={continued} onHold={onHold} />);
  }
  for (const section of sections) {
    if (section.layout === 'hero' || section.items.length === 0) {
      continue;
    }
    rows.push(<HomeSection section={section} onHold={onHold} />);
  }
  return rows;
}
