import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Tooltip } from '@kromatv/ui/kit/molecules/tooltip';
import type { GroupStatus } from '#site/lib/row-filter';

type Tone = 'danger' | 'warning' | 'info' | 'success' | 'neutral';

const STATUS: Record<GroupStatus, { label: string; tone: Tone; hint: string } | null> = {
  missing: { label: 'Missing', tone: 'danger', hint: 'Not translated yet' },
  draft: { label: 'Not sent', tone: 'info', hint: 'Saved here; send your changes to propose it' },
  proposed: { label: 'In pull request', tone: 'success', hint: 'Waiting for a maintainer' },
  confirmed: { label: 'Confirmed', tone: 'neutral', hint: 'Your next send records it as read' },
  outdated: {
    label: 'Outdated',
    tone: 'warning',
    hint: 'The source changed since this was translated',
  },
  unreviewed: {
    label: 'Unreviewed',
    tone: 'info',
    hint: 'A machine translated it; read it, then confirm or fix it',
  },
  translated: null,
};

/** Where a message stands, as a badge that says what it means; nothing once it is simply translated. */
export function MessageStatus({ status }: Readonly<{ status: GroupStatus }>) {
  const said = STATUS[status];
  if (!said) {
    return null;
  }
  return (
    <Tooltip label={said.hint}>
      <Badge tone={said.tone}>{said.label}</Badge>
    </Tooltip>
  );
}
