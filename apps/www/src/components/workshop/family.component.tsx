import { lazy } from 'react';
import { Exhibit } from '#site/components/workshop/exhibit.component';

const LiveFamily = lazy(() =>
  import('#site/components/workshop/live-family.component').then((mod) => ({
    default: mod.LiveFamily,
  })),
);

export interface FamilyProps {
  label: string;
  caption: string;
}

/** The six Kromies side by side. */
export function Family(words: Readonly<FamilyProps>) {
  return (
    <Exhibit still="kromie-family" {...words}>
      <LiveFamily />
    </Exhibit>
  );
}
