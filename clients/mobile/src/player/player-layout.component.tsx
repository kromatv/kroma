import { Box, styles, useDirection, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FoldBand } from '../../modules/window-fold';
import { stagePanes } from './stage-panes';

export function PlayerLayout({
  fullscreen,
  fold = null,
  video,
  header,
  transport,
  details,
  children,
}: Readonly<{
  fullscreen: boolean;
  fold?: FoldBand | null;
  video: ReactNode;
  header: ReactNode;
  transport: ReactNode;
  details: ReactNode;
  children?: ReactNode;
}>) {
  const s = useStyles(definition);
  const panes = stagePanes({
    fullscreen,
    fold,
    window: useWindowDimensions(),
    insets: useSafeAreaInsets(),
    direction: useDirection(),
  });
  return (
    <Box style={[s.stage, panes.stage]}>
      {panes.inline ? header : null}
      <Box key="video" style={[s.video, panes.video]}>
        {video}
      </Box>
      {panes.inline ? transport : null}
      {panes.inline ? details : null}
      {panes.pane ? (
        <Box key="pane" style={panes.pane}>
          {header}
          <Box style={s.paneBody}>{details}</Box>
          {transport}
        </Box>
      ) : null}
      {children}
    </Box>
  );
}

const definition = styles({
  stage: { flex: true, bg: 'bg' },
  video: { w: '100%', bg: 'black' },
  paneBody: { flex: true },
});
