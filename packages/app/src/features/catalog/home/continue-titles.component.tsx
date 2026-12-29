import type { ContinueItem } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import type { ReactNode } from 'react';
import { ContinueRail } from './continue-rail.component';
import { ResumeShape } from './shapes/resume-shape.component';

interface ContinueTitlesProps {
  entries: readonly ContinueItem[];
  /** What the shell draws over any row. */
  renderHeading: (title: string) => ReactNode;
}

/** What the viewer left part way, under its heading. Nothing for a viewer who left nothing. */
export function ContinueTitles({ entries, renderHeading }: Readonly<ContinueTitlesProps>) {
  const t = useT();
  const shaped = useFlag('newLayouts');
  const Titles = shaped ? ResumeShape : ContinueRail;

  if (entries.length === 0) {
    return null;
  }
  return (
    <>
      {renderHeading(shaped ? t('content.pickUp') : t('content.continueWatching'))}
      <Titles entries={entries} />
    </>
  );
}
