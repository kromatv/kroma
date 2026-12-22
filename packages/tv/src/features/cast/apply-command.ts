// One cast order, executed on this TV. Orders reach the running player
// through the cast bridge rather than props, so one arriving while the TV
// sits on its home screen is a no-op instead of a crash.

import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import type { CastCommand } from '@kromatv/client/cast';
import type { RoomId } from '@kromatv/client/together';
import type { CastBridge } from '#tv/shared/cast/cast-bridge';
import type { Playing } from '#tv/shared/playback/playing';
import { playingOnceIn } from '#tv/shared/together/playing-in';

export interface CastRouter {
  reset: (name: 'player', params: Playing) => void;
  swap: (name: 'player', params: Playing) => void;
  home: () => void;
}

export interface CastDeps {
  client: Pick<KromaClient, 'media' | 'playback' | 'together'>;
  user: { id: UserId } | null | undefined;
  nav: CastRouter;
  bridge: CastBridge;
}

type Play = Extract<CastCommand, { type: 'play' }>;
type Controller = NonNullable<ReturnType<CastBridge['castTarget']>>['controller'];

// The title is already on screen: the engine is kept, since remounting it
// blacks the screen for a second. A position that was asked for is seeked to;
// a film that ran to its end starts again because the engine's `play` does that.
function carryOn(controller: Controller, startMs: number): void {
  if (startMs > 0) {
    controller.seekTo(startMs / 1000);
  }
  if (!controller.playing) {
    controller.togglePlay();
  }
}

async function launch(command: Play, deps: CastDeps): Promise<void> {
  const item = await deps.client.media.item(command.itemId).catch(() => null);
  if (!item) {
    return;
  }
  deps.bridge.requestCastSeek(item.id, command.positionMs ?? 0);
  // reset, not push: a cast launch has no detail screen behind it.
  deps.nav.reset('player', { item });
}

async function launchIn(roomId: RoomId, command: Play, deps: CastDeps): Promise<void> {
  const playing = await playingOnceIn(deps.client, roomId, deps.user?.id ?? null).catch(() => null);
  if (!playing) {
    return launch(command, deps);
  }
  deps.nav.reset('player', playing);
}

async function play(
  command: Play,
  deps: CastDeps,
  target: ReturnType<CastBridge['castTarget']>,
): Promise<void> {
  if (command.roomId) {
    return command.roomId === target?.room?.id
      ? undefined
      : launchIn(command.roomId, command, deps);
  }
  if (target?.item.id !== command.itemId) {
    return launch(command, deps);
  }
  carryOn(target.controller, command.positionMs ?? 0);
}

async function skipNext(
  deps: CastDeps,
  target: NonNullable<ReturnType<CastBridge['castTarget']>>,
): Promise<void> {
  if (target.room) {
    target.room.playNext?.();
    return;
  }
  const next = await deps.client.playback.nextEpisode(target.item.id).catch(() => null);
  // swap, not push: what is behind the player stays behind it.
  if (next) {
    deps.nav.swap('player', { item: next });
  }
}

/** Execute one order against the running player (or the router, for `play`). */
export async function applyCastCommand(command: CastCommand, deps: CastDeps): Promise<void> {
  const target = deps.bridge.castTarget();
  const controller = target?.controller;

  switch (command.type) {
    case 'play':
      return play(command, deps, target);
    case 'skipNext':
      return target ? skipNext(deps, target) : undefined;
    case 'pause':
      if (controller?.playing) {
        controller.togglePlay();
      }
      return;
    case 'resume':
      if (controller && !controller.playing) {
        controller.togglePlay();
      }
      return;
    case 'togglePlay':
      controller?.togglePlay();
      return;
    case 'seek':
      controller?.seekTo(command.positionMs / 1000);
      return;
    case 'skip':
      controller?.skip(command.deltaMs / 1000);
      return;
    case 'stop':
      // Only leaves the PLAYER: a stale `stop` must not yank a viewer out of
      // whatever they have browsed to since.
      if (target) {
        deps.nav.home();
      }
      return;
    case 'setAudio':
      controller?.setAudio(command.index);
      return;
    case 'setSubtitle':
      controller?.setSubtitle(command.index);
      return;
  }
}
