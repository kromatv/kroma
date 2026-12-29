import { useT } from '@kromatv/ui';
import { IconButton } from '@kromatv/ui/kit';

/** How wide the round controls of the hero are, in points. */
export const CONTROL_D = 36;

interface PauseToggleProps {
  paused: boolean;
  onToggle: () => void;
  diameter?: number;
}

/** The press that stops the hero turning by itself, and starts it again. */
export function PauseToggle({
  paused,
  onToggle,
  diameter = CONTROL_D,
}: Readonly<PauseToggleProps>) {
  const t = useT();

  return (
    <IconButton
      variant="glass"
      diameter={diameter}
      icon={paused ? 'player-play' : 'player-pause'}
      label={paused ? t('content.heroResume') : t('content.heroPause')}
      onPress={onToggle}
    />
  );
}

/** The presses that turn the hero one title back and one title on. */
export function TurnButtons({ onTurn }: Readonly<{ onTurn: (by: number) => void }>) {
  const t = useT();

  return (
    <>
      <IconButton
        variant="glass"
        diameter={CONTROL_D}
        icon="chevron-left"
        label={t('content.heroPrevious')}
        onPress={() => onTurn(-1)}
      />
      <IconButton
        variant="glass"
        diameter={CONTROL_D}
        icon="chevron-right"
        label={t('content.heroNext')}
        onPress={() => onTurn(1)}
      />
    </>
  );
}
