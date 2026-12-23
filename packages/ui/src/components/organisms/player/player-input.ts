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
      // On a TV (flags.pointer false) a magic-remote cursor emits phantom
      // pointer moves that would keep the chrome pinned open.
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
    // A long press is the cross-platform spelling of double-click-to-fullscreen.
    onStageLongPress: () => {
      if (flags.fullscreen) {
        controller.toggleFullscreen();
      }
    },
  };
}

export { playerInputHandlers };
