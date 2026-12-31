import { Box, type FocusHandle, FocusScroll, styles, TopFade } from '@kromatv/ui/kit';
import type { RefObject } from 'react';
import { useLauncherBackend } from '#tv/shared/launcher/launcher';

const REST = 140;
const RING = 12;

/** The app's icon in the settings' right pane: OK gives the app the one in focus. */
export function AppIconPanel({ entry }: Readonly<{ entry: RefObject<FocusHandle | null> }>) {
  const Icons = useLauncherBackend()?.AppIcons;
  return Icons ? (
    <Box style={s.panel}>
      <TopFade style={s.scroll}>
        <FocusScroll style={s.scroll} contentStyle={s.content} offsetFromStart={REST}>
          <Icons entry={entry} />
        </FocusScroll>
      </TopFade>
    </Box>
  ) : null;
}

const s = styles({
  panel: { flex: true, minH: 0, mx: -RING },
  scroll: { flex: true, minH: 0 },
  content: { pt: 24, pb: 96, px: RING },
});
