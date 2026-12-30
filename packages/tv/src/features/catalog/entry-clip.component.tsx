import type { HomeEntry } from '@kromatv/core';
import { type PreviewedTitle, previewedTitle, usePreviewClip } from '@kromatv/ui';
import { PreviewClip, type PreviewClipProps } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';

const titleOf = (entry: HomeEntry): PreviewedTitle | null =>
  entry.type === 'show' ? { show: entry.show.id } : previewedTitle(entry.item);

interface EntryClipProps extends Pick<PreviewClipProps, 'onShow' | 'onEnd' | 'children'> {
  entry: HomeEntry;
  /** Whether the viewer is on it: its picture comes back when they leave. */
  watched: boolean;
}

/** A few seconds of `entry` over its picture, where the server made some and the viewer wants
 *  them. `children` is the veil of that picture, which the clip covers too. */
export function EntryClip({ entry, watched, ...clip }: Readonly<EntryClipProps>) {
  const { src, ...sound } = usePreviewClip(useClient(), titleOf(entry));
  return <PreviewClip {...sound} {...clip} src={watched ? src : null} />;
}
