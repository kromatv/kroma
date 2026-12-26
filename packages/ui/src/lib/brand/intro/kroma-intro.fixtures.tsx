import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { KromaIntro } from './kroma-intro.component';

/** Plays the film over the whole window, onto an app that is ready or on one that never is. */
export function Stage({ appIsReady }: Readonly<{ appIsReady: boolean }>) {
  const [isPlaying, setIsPlaying] = useState(false);
  return (
    <Box gap={16}>
      <Box gap={6}>
        <Text variant="label">Takes over the window</Text>
        <Text variant="meta" color="textDim">
          Full screen, with sound. Enter, Space, Escape or a click goes to the logo.
        </Text>
      </Box>
      <Button
        label="Play the intro"
        icon="player-play"
        variant="primary"
        onPress={() => setIsPlaying(true)}
      />
      {isPlaying && <KromaIntro isAppReady={appIsReady} onDone={() => setIsPlaying(false)} />}
    </Box>
  );
}
