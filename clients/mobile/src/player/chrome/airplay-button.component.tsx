import { activeTheme, Box, color, styles, useStyleScope, useStyles } from '@kromatv/ui/kit';
import { VideoAirPlayButton } from 'expo-video';
import { Platform } from 'react-native';

/** The system's AirPlay picker, the size of the player buttons beside it:
 *  `glass` on the landscape row, `ghost` in the portrait header. Draws nothing
 *  on a phone with no AirPlay. */
export function AirPlayButton({
  diameter,
  variant,
}: Readonly<{ diameter: number; variant: 'glass' | 'ghost' }>) {
  const s = useStyles(definition);
  const scope = useStyleScope();
  if (Platform.OS !== 'ios') {
    return null;
  }
  const theme = activeTheme(scope.theme);
  const size = { width: diameter, height: diameter };
  return (
    <Box style={[s.root, variant === 'glass' && s.glass, size]}>
      <VideoAirPlayButton
        style={size}
        tint={color('text', theme)}
        activeTint={color('accentText', theme)}
        prioritizeVideoDevices
      />
    </Box>
  );
}

const definition = styles({
  root: { center: true, radius: 'pill', overflow: 'hidden' },
  glass: { bg: 'tint/12', border: 'tint/20' },
});
