import { entryBackdrop, entryId, type HomeEntry } from '@kromatv/core';
import { styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { TvDetailFrame } from '#tv/features/catalog/detail/detail-frame.component';
import { useClient } from '#tv/shared/navigation/router';
import { STAGE_H, STAGE_W } from '#tv/shared/stage';

const s = styles({ content: { pt: 196, pb: 72, gap: 56 } });

interface TitleFrameProps {
  entry: HomeEntry;
  /** The opening, then the sections below it. */
  children: ReactNode;
}

/** The page of a title: its picture behind the first screen, then sections as wide as the page. */
export function TitleFrame({ entry, children }: Readonly<TitleFrameProps>) {
  const backdrop = entryBackdrop(useClient(), entry, STAGE_W);

  return (
    <TvDetailFrame
      id={entryId(entry)}
      src={backdrop}
      opening={STAGE_H}
      contentStyle={s.content}
      sinks
    >
      {children}
    </TvDetailFrame>
  );
}
