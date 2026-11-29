import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { Bubble } from './bubble.component';

const REPLIES = [
  { label: 'I forgot my password', toast: 'You clicked forgot password' },
  { label: 'I need help with my subscription', toast: 'You clicked help with subscription' },
  {
    label: 'Something else. Talk to a human.',
    toast: 'You clicked something else. Talk to a human.',
  },
];

const REVIEW = `The accessibility review found two focus states that were visually too subtle in dark mode.

I checked the dialog, menu, and drawer paths because each one renders focusable controls inside a layered surface.

The dialog and drawer are fine. The menu needs the hover and focus tokens split so keyboard focus stays visible when the pointer is not involved.

I also recommend keeping the change in the style file instead of the primitive so the other themes can choose their own focus treatment later.`;

const PREVIEW_LENGTH = 180;

export function SuggestedReplies() {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Box gap={32}>
      <Bubble.Root variant="muted">How can I help you today?</Bubble.Root>
      <Bubble.Group>
        {REPLIES.map((reply) => (
          <Bubble.Root
            key={reply.label}
            variant="tinted"
            align="end"
            onPress={() => setSaid(reply.toast)}
          >
            {reply.label}
          </Bubble.Root>
        ))}
      </Bubble.Group>
      <Text variant="meta" color="textDim">
        {said ?? 'Press a reply.'}
      </Text>
    </Box>
  );
}

export function ShowMore() {
  const [open, setOpen] = useState(false);
  const preview = `${REVIEW.slice(0, PREVIEW_LENGTH)}...`;
  return (
    <Box gap={32}>
      <Bubble.Root variant="muted">How can I help you today?</Bubble.Root>
      <Bubble.Root variant="muted" align="end">
        {open ? REVIEW : preview}
        <Box self="flex-start">
          <Button
            variant="ghost"
            size="sm"
            label={open ? 'Show less' : 'Show more'}
            iconRight={open ? 'chevron-up' : 'chevron-down'}
            expanded={open}
            onPress={() => setOpen(!open)}
          />
        </Box>
      </Bubble.Root>
    </Box>
  );
}
