import { Chip } from '#ui/components/atoms/chip';

import { Text } from '#ui/components/atoms/text';

import { ListRow } from '#ui/components/molecules/list-row';

import { Section } from './section.component';

export function Parts() {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>Playback</Section.Title>
        <Section.Actions>
          <Chip variant="subtle" label="See all" />
        </Section.Actions>
      </Section.Header>
      <Text color="textMuted">First line of the band</Text>
      <Text color="textMuted">Second line of the band</Text>
    </Section.Root>
  );
}

export function Untitled() {
  return (
    <Section.Root>
      <Text color="textMuted">A band with no header carries no rule either</Text>
    </Section.Root>
  );
}

export function Footnoted() {
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>Downloads</Section.Title>
      </Section.Header>
      <ListRow.Group>
        <ListRow.Root ground="surface">
          <ListRow.Label>Quality</ListRow.Label>
          <ListRow.Trailing>
            <Text color="textMuted">High</Text>
          </ListRow.Trailing>
        </ListRow.Root>
        <ListRow.Root ground="surface">
          <ListRow.Label>Keep for</ListRow.Label>
          <ListRow.Trailing>
            <Text color="textMuted">30 days</Text>
          </ListRow.Trailing>
        </ListRow.Root>
      </ListRow.Group>
      <Section.Footer>Downloads stay on this device and play without a connection.</Section.Footer>
    </Section.Root>
  );
}
