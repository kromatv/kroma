import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import { HoverCard } from './hover-card.component';

export function NextjsCard({ side, align }: Readonly<{ side?: AnchorSide; align?: AnchorAlign }>) {
  return (
    <HoverCard.Root openDelay={10} closeDelay={100}>
      <HoverCard.Trigger variant="ghost" label="Hover Here" />
      <HoverCard.Popup side={side} align={align}>
        <Box row gap={12}>
          <Avatar name="nextjs" size={40} circle />
          <Box gap={2} shrink={1}>
            <Text variant="label">@nextjs</Text>
            <Text variant="meta">The React Framework - created and maintained by @vercel.</Text>
            <Text variant="meta" color="textMuted" mt={4}>
              Joined December 2021
            </Text>
          </Box>
        </Box>
      </HoverCard.Popup>
    </HoverCard.Root>
  );
}

const SIDES: readonly { side: AnchorSide; label: string }[] = [
  { side: 'start', label: 'Start' },
  { side: 'top', label: 'Top' },
  { side: 'bottom', label: 'Bottom' },
  { side: 'end', label: 'End' },
];

export function Sides() {
  return (
    <Box row wrap justify="center" gap={8}>
      {SIDES.map(({ side, label }) => (
        <HoverCard.Root key={side} openDelay={100} closeDelay={100}>
          <HoverCard.Trigger variant="outline" label={label} />
          <HoverCard.Popup side={side}>
            <Box gap={4}>
              <Text variant="label">Hover Card</Text>
              <Text variant="meta">This hover card appears on the {side} side of the trigger.</Text>
            </Box>
          </HoverCard.Popup>
        </HoverCard.Root>
      ))}
    </Box>
  );
}
