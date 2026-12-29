import { previewedTitle, usePreviewClip } from '@kromatv/ui';
import { useState } from 'react';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The preview clip to lay on the artwork of a title's page, and whether it covers it now. */
export function useHeroClip(view: TitleView) {
  const held = heldTitle(view);
  const clip = usePreviewClip(useWebRuntime().client, held && previewedTitle(held.playable));
  const [clipShown, setClipShown] = useState(false);
  return { clip: { ...clip, onShow: setClipShown }, clipShown };
}
