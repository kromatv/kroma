import type { PlayerNav } from './hooks/use-player-nav.hook';
import type { PlayerController, PlayerFlags } from './types';

interface InputTarget {
  nav: Pick<PlayerNav, 'poke'>;
  controller: Pick<PlayerController, 'togglePlay' | 'toggleFullscreen'>;
  flags: PlayerFlags;
  locked: boolean;
}

function playerInputHandlers({ nav, controller, flags, locked }: InputTarget) {
  return {
    onPointerMove: (e: { nativeEvent?: { pointerType?: string } }) => {
      // On a television, a magic remote's cursor sends phantom moves that would keep the chrome
      // open.
      if (flags.pointer && e.nativeEvent?.pointerType !== 'touch') {
        nav.poke();
      }
    },
    onStagePress: () => {
      if (!locked) {
        nav.poke();
        controller.togglePlay();
      }
    },
    onStageLongPress: () => {
      if (flags.fullscreen) {
        controller.toggleFullscreen();
      }
    },
  };
}

export { playerInputHandlers };
