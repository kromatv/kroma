import type { PlaybackBackend } from '#tv/features/playback/player/playback-backend';
import type { EngineListeners } from '#tv/shared/playback/engine';
import { StubEngine } from '#tv/shared/playback/stub-engine.fixture';

interface BuiltEngine {
  engine: StubEngine;
  on: EngineListeners;
}

/** A backend that plays every title with a {@link StubEngine}, paused where it
 * was opened, and the engines it built with the listeners each reports to. */
export function fakeTvBackend() {
  const built: BuiltEngine[] = [];
  const backend: PlaybackBackend = {
    planEngine: () => ({
      eng: 'video',
      surface: 'video',
      playbackMode: 'direct',
      deviceLabel: 'a television',
      rebuildKey: 'video',
    }),
    createTvEngine: ({ startSec, listeners }) => {
      const engine = new StubEngine();
      engine.at = startSec;
      built.push({ engine, on: listeners });
      return engine;
    },
    Surface: ({ title }) => <div>{`picture of ${title}`}</div>,
    pictureInPicture: () => false,
  };
  return { backend, built };
}
