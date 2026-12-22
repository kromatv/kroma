import { useT } from '@kromatv/module-sdk';
import { Button, type IconName, Row } from '@kromatv/ui/kit';

interface DownloadsBulkActionsProps {
  busy: boolean;
  onPause: () => void;
  onResume: () => void;
  onAskPeers: () => void;
}

/** What can be done to every active download at once. */
export function DownloadsBulkActions({
  busy,
  onPause,
  onResume,
  onAskPeers,
}: Readonly<DownloadsBulkActionsProps>) {
  const t = useT();
  const actions = [
    { icon: 'player-pause', label: t('downloads.pauseAll'), onPress: onPause },
    { icon: 'player-play', label: t('downloads.resumeAll'), onPress: onResume },
    { icon: 'users-plus', label: t('downloads.askPeers'), onPress: onAskPeers },
  ] as const satisfies readonly { icon: IconName; label: string; onPress: () => void }[];
  return (
    <Row wrap gap={8} mb={12}>
      {actions.map((action) => (
        <Button key={action.icon} variant="glass" size="sm" disabled={busy} {...action} />
      ))}
    </Row>
  );
}
