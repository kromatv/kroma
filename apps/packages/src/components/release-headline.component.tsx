import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { ChannelBadge } from '#site/components/channel-badge.component';
import { NotesAction } from '#site/components/notes-action.component';
import type { Release } from '#site/lib/release';

const NO_OTHERS: readonly Release[] = [];

export interface ReleaseHeadlineProps {
  label: string;
  release: Release;
  others?: readonly Release[];
}

export function ReleaseHeadline({
  label,
  release,
  others = NO_OTHERS,
}: Readonly<ReleaseHeadlineProps>) {
  return (
    <Box bg="surface1" p={20} radius="xl" grow={1} basis={280}>
      <Column gap={10}>
        <Row gap={8} between>
          <Box shrink={1} minW={0}>
            <Text variant="overline" color="textDim" lines={1}>
              {label}
            </Text>
          </Box>
          <ChannelBadge channel={release.channel} />
        </Row>
        <Text variant="h2" font="mono" lines={1}>
          {release.version}
        </Text>
        <Text color="textMuted" variant="meta">
          {release.day} · {release.size}
        </Text>
        <Row gap={8} mt={4} wrap>
          <Downloads releases={[release, ...others]} />
          <NotesAction release={release} />
        </Row>
      </Column>
    </Box>
  );
}

function Downloads({ releases }: Readonly<{ releases: readonly Release[] }>) {
  return releases.map((r) => (
    <Button
      key={r.spk}
      variant="primary"
      size="sm"
      icon="download"
      href={r.spk}
      label={releases.length > 1 ? r.arch : 'Download'}
    />
  ));
}
