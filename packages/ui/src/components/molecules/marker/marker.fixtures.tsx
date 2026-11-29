import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { Marker } from './marker.component';

export function LinksAndButtons() {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Box gap={16}>
      <Marker.Root href="https://kroma.tv">
        <Marker.Media name="git-branch" />
        View the pull request
      </Marker.Root>
      <Marker.Root onPress={() => setSaid('You clicked the revert button')}>
        <Marker.Media name="rotate" />
        Revert this change
      </Marker.Root>
      <Text variant="meta" color="textDim">
        {said ?? 'Press the revert marker.'}
      </Text>
    </Box>
  );
}
