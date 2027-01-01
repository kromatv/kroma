import { type ReactNode, type Ref, useDeferredValue } from 'react';
import type { View } from 'react-native';

import { Box } from '#ui/components/atoms/box';
import { Ground } from '#ui/components/atoms/ground';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { PLAYER_ROOT_ID } from './hooks/use-idle-cursor.hook';
import { type PlayerView, usePlayerRoot } from './hooks/use-player-root.hook';
import { surfaceShrink } from './lib/surface-shrink';
import { PlayerCards } from './player-cards.component';
import { ControlsClearance } from './player-clearance.component';
import { PlayerControls } from './player-controls.component';
import { PlayerPicture } from './player-picture.component';
import { PlayerScope } from './player-scope.component';
import { PlayerSheets } from './player-sheets.component';
import type { PlayerCloseDetails, PlayerController, PlayerFlags } from './types';

export interface PlayerRootProps {
  controller: PlayerController;
  flags: PlayerFlags;
  /** What is playing, as a name for assistive tech and for the end card. It
   *  draws nothing: `<Player.Title>` is what puts it on screen. */
  title: string;
  /** Default true. False while the player stays mounted out of sight, behind a
   *  picture-in-picture window: it ignores the remote and leaves Back and Menu
   *  to the screen in front. */
  active?: boolean;
  /** Called inside the press itself, so a shell can open a picker the browser
   *  shows only from the viewer's gesture (Safari's AirPlay, Chrome's Cast).
   *  Offered while `flags.cast` is on. */
  onCast?: () => void;
  onClose: (details: PlayerCloseDetails) => void;
  ref?: Ref<View>;
  /** The parts. A `<Player.Media>`, then any of the faces (`Title`, `Subtitle`,
   *  `Warning`, `Actions`, `Panel`, `Elsewhere`) and the settings (`Transport`,
   *  `UpNext`, `Credits`, `PostPlay`, `SkipIntro`, `Resume`, `Subtitles`,
   *  `Report`, `OnScreen`). Only a DIRECT child takes its slot; anything else is drawn over
   *  the chrome, in the order it was written. */
  children?: ReactNode;
}

function Frame({
  player,
  ref,
  children,
}: Readonly<{ player: PlayerView; ref?: Ref<View>; children: ReactNode }>) {
  const { c, layout, input } = player;
  return (
    <Box
      ref={ref}
      nativeID={PLAYER_ROOT_ID}
      dir="ltr"
      fill
      z={60}
      // Transparent only over a hardware plane, which lies behind the page.
      bg={surfaceShrink(c.surface) === 'plane' ? 'transparent' : '#000000'}
      onLayout={layout.onStageLayout}
      onPointerMove={input.onPointerMove}
    >
      <Ground tone="dark" flex>
        {children}
      </Ground>
    </Box>
  );
}

function HostLayer({ player }: Readonly<{ player: PlayerView }>) {
  const { slots, chrome, intro, layout } = player;
  return (
    <>
      {slots.panel}
      <ControlsClearance
        shown={chrome.shown}
        bottom={chrome.cueClearance}
        intro={intro}
        lift={chrome.introLift}
        scale={layout.metrics.scale}
      >
        {slots.rest}
      </ControlsClearance>
    </>
  );
}

function Overlay({ player, title }: Readonly<{ player: PlayerView; title: string }>) {
  return (
    <>
      <PlayerCards player={player} title={title} />
      <PlayerControls player={player} />
      <PlayerSheets player={player} title={title} />
      <HostLayer player={player} />
    </>
  );
}

/**
 * The unified player chrome (§14): one component for web + TV. The platform
 * provides a {@link PlayerController} and feature flags; nothing here talks to an
 * engine directly. It owns the stage, so give it the whole screen and exactly
 * one `<Player.Media>`.
 */
// `title` and `ref` come out of the bag: reading a prop off a bag that holds `ref` is a ref access
// and costs the chrome its memoisation.
function Root({ title, ref, active = true, ...host }: Readonly<PlayerRootProps>) {
  const player = usePlayerRoot({ ...host, active });
  const scoped = useInsideFocusScope();
  const isPictureUp = useDeferredValue(true, host.flags.pictureFirst ? false : undefined);
  const chrome = (
    <PlayerScope>
      <Frame ref={ref} player={player}>
        <PlayerPicture player={player} />
        {isPictureUp ? <Overlay player={player} title={title} /> : null}
      </Frame>
    </PlayerScope>
  );
  return scoped ? chrome : <FocusScope>{chrome}</FocusScope>;
}

export { Root };
