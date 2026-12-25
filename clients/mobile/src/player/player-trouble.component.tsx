import { TroublePage, type TroubleProps } from '#mobile/components/trouble.component';
import { useT } from '#mobile/lib/i18n';
import { PlayerFrame } from './player-frame.component';

/** The player once it cannot play: why, and what the reader can do about it.
 *  With nothing else to do, the button leads back. */
export function PlayerTrouble({ onBack, ...trouble }: Readonly<TroubleProps & { onBack(): void }>) {
  const t = useT();
  const back = { icon: 'arrow-left', label: t('player.back'), onPress: onBack } as const;
  const action = trouble.action ?? (trouble.onRetry ? undefined : back);
  return (
    <PlayerFrame onBack={onBack}>
      <TroublePage {...trouble} action={action} />
    </PlayerFrame>
  );
}
