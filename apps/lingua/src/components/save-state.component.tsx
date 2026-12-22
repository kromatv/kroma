import { Row } from '@kromatv/ui/kit/atoms/box';
import { Icon } from '@kromatv/ui/kit/atoms/icon';
import { Text } from '@kromatv/ui/kit/atoms/text';
import type { SaveStatus } from '#site/lib/use-message-save.hook';

const LOOK = {
  saved: { icon: 'check', tone: 'success' },
  failed: { icon: 'alert-circle', tone: 'danger' },
} as const;

/** Whether a message's last edit is saved, or why it was not. */
export function SaveState({ status }: Readonly<{ status: SaveStatus }>) {
  if (status.kind === 'idle') {
    return null;
  }
  const { icon, tone } = LOOK[status.kind];
  return (
    <Row gap={6} align="flex-start" accessibilityLiveRegion="polite" ms="auto">
      <Icon name={icon} size={15} color={tone} />
      <Text variant="meta" color={tone}>
        {status.kind === 'failed' ? status.message : 'Saved'}
      </Text>
    </Row>
  );
}
