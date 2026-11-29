import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { Card } from '#ui/components/molecules/card';
import { Marker } from '#ui/components/molecules/marker';
import { INCIDENT } from './chat-scripts.fixtures';
import { MessageScroller } from './message-scroller.component';
import { Head, Note, Turn } from './message-scroller.fixtures';

const OPENING = 5;

function Load({ more, onLoad }: Readonly<{ more: boolean; onLoad: () => void }>) {
  return (
    <Box flex align="center" gap={8}>
      <Button
        block
        variant="outline"
        label={more ? 'Load History' : 'History Loaded'}
        disabled={!more}
        onPress={onLoad}
      />
      <Text variant="meta" color="textDim">
        Restore earlier messages while keeping your place.
      </Text>
    </Box>
  );
}

function Transcript({ count }: Readonly<{ count: number }>) {
  return (
    <MessageScroller.Root>
      {INCIDENT.slice(-count).map((line) => (
        <MessageScroller.Item key={line.id} id={line.id}>
          <Turn line={line} />
        </MessageScroller.Item>
      ))}
      <MessageScroller.Item id="end">
        <Marker.Root variant="separator">End of Conversation</Marker.Root>
      </MessageScroller.Item>
      <MessageScroller.Jump />
    </MessageScroller.Root>
  );
}

export function History() {
  const [count, setCount] = useState(OPENING);
  const [round, setRound] = useState(0);
  const reset = () => {
    setCount(OPENING);
    setRound(round + 1);
  };
  return (
    <Box gap={12}>
      <Card.Root h={560} spacing={16}>
        <Head
          title="Load History"
          subtitle="Prepended messages keep your place."
          reset="Reset loaded messages"
          disabled={count === OPENING}
          onReset={reset}
        />
        <Box flex minH={0}>
          <Transcript key={round} count={count} />
        </Box>
        <Card.Footer>
          <Load more={count < INCIDENT.length} onLoad={() => setCount(INCIDENT.length)} />
        </Card.Footer>
      </Card.Root>
      <Note>Press Load History to load the entire conversation</Note>
    </Box>
  );
}
