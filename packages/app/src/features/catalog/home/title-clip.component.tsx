import type { QueryClient } from '@kromatv/client/query';
import type { HomeEntry } from '@kromatv/core';
import { type PreviewedTitle, usePreviewClip } from '@kromatv/ui';
import { PreviewClip, type PreviewClipProps } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';

const previewed = (entry: HomeEntry): PreviewedTitle =>
  entry.type === 'movie' ? { item: entry.item.id } : { show: entry.show.id };

interface TitleClipProps extends Pick<PreviewClipProps, 'paused' | 'onShow' | 'onEnd'> {
  entry: HomeEntry;
  /** Whether the title is the one looked at. The still comes back when it no longer is. */
  up: boolean;
}

function ClipOf({
  client,
  entry,
  up,
  ...clip
}: Readonly<TitleClipProps & { client: QueryClient }>) {
  return <PreviewClip {...usePreviewClip(client, up ? previewed(entry) : null)} {...clip} />;
}

/** The preview clip of a title of the home, laid on its picture. */
export function TitleClip(props: Readonly<TitleClipProps>) {
  const { client } = useAppPlatform();
  return client ? <ClipOf {...props} client={client} /> : null;
}
