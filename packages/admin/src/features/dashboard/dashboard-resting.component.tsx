import type { LiveTranscode, Resting } from '@kromatv/client/admin';
import type { MessageKey } from '@kromatv/i18n';
import { TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { type IconName, ListRow, Text } from '@kromatv/ui/kit';
import { transcodeName } from '#admin/features/dashboard/dashboard-transcode-name';

const WHY: Record<Resting, { icon: IconName; hint: MessageKey }> = {
  beforePlay: { icon: 'player-play', hint: 'admin.tcReadyBeforePlay' },
  unread: { icon: 'player-pause', hint: 'admin.tcPausedUnread' },
  farAhead: { icon: 'player-pause', hint: 'admin.tcPausedFarAhead' },
};

function RestingRow({ s, why }: Readonly<{ s: LiveTranscode; why: Resting }>) {
  const t = useT();
  const fmt = useFormat();
  const { icon, hint } = WHY[why];
  return (
    <ListRow.Root icon={icon}>
      <ListRow.Label>{transcodeName(s, t)}</ListRow.Label>
      <ListRow.Hint>{t(hint)}</ListRow.Hint>
      <ListRow.Trailing>
        <Text variant="meta" color="textDim" style={TABULAR}>
          {fmt.bytes(s.bytes)}
        </Text>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The conversions of `sessions` the server has paused, a line each: they use its
 *  disk and nothing else. */
export function RestingGroup({ sessions }: Readonly<{ sessions: LiveTranscode[] }>) {
  const rows = sessions.flatMap((s) =>
    s.resting ? [<RestingRow key={s.id} s={s} why={s.resting} />] : [],
  );
  return rows.length > 0 ? <ListRow.Group>{rows}</ListRow.Group> : null;
}
