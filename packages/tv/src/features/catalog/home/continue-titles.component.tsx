import { useFlag } from '@kromatv/core/react';
import type { ComponentProps } from 'react';
import { ContinueRail } from '#tv/features/catalog/home/continue-rail.component';
import { ResumeShape } from '#tv/features/catalog/home/shapes/resume-shape.component';

/** What the viewer left part way, in the shape their account has. */
export function ContinueTitles(props: Readonly<ComponentProps<typeof ContinueRail>>) {
  const Titles = useFlag('newLayouts') ? ResumeShape : ContinueRail;
  return <Titles {...props} />;
}
