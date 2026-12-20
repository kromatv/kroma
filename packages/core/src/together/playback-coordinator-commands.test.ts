import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { coordinated, playingFromZero, room, settle } from './together.fixture';

const pausedAt = (positionMs: number, seq: number) =>
  room({ phase: 'paused', anchor: { positionMs, atServerMs: 0 }, seq });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('PlaybackCoordinator reporting', () => {
  it('reports loading on joining, then watching once the player can play', () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));

    coordinator.ready();

    expect(reports).toEqual([
      { state: 'loading', seq: 3 },
      { state: 'watching', seq: 3 },
    ]);
  });

  it('reports loading for a seek it makes, and watching once that seek is done', async () => {
    const { coordinator, player, reports } = coordinated(pausedAt(0, 3));
    coordinator.ready();
    player.seekMs = 300;

    coordinator.update(pausedAt(90_000, 4));
    await vi.advanceTimersByTimeAsync(300);

    expect(reports.slice(2)).toEqual([
      { state: 'loading', seq: 4 },
      { state: 'watching', seq: 4 },
    ]);
  });

  it('reports a stall', () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));

    coordinator.stalled();

    expect(reports.at(-1)).toEqual({ state: 'stalled', seq: 3 });
  });

  it('reports being away when the app goes to the background', () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));

    coordinator.background();

    expect(reports.at(-1)).toEqual({ state: 'away', seq: 3 });
  });

  it('beats with its current state every 15 s', async () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));
    coordinator.ready();

    await vi.advanceTimersByTimeAsync(30_000);

    expect(reports.map(({ state }) => state)).toEqual([
      'loading',
      'watching',
      'watching',
      'watching',
    ]);
  });

  it('answers a starting room it already stands on with its state for that seq', async () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));
    coordinator.ready();

    coordinator.update(
      room({ phase: 'starting', anchor: { positionMs: 0, atServerMs: 0 }, seq: 4 }),
    );
    await settle();

    expect(reports.at(-1)).toEqual({ state: 'watching', seq: 4 });
  });

  it('stops reporting once stopped', async () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));

    coordinator.stop();
    coordinator.ready();
    await vi.advanceTimersByTimeAsync(30_000);

    expect(reports).toHaveLength(1);
  });
});

describe('PlaybackCoordinator commands', () => {
  it('pauses everyone on the frame this person sees', async () => {
    const { coordinator, commands, player } = coordinated(playingFromZero());
    await vi.advanceTimersByTimeAsync(1234);

    coordinator.pause();

    expect(commands).toEqual([{ type: 'pause', seq: 1, positionMs: 1234 }]);
    expect(player.playing).toBe(false);
  });

  it('asks to play with the seq of the room it holds, and waits for the room to start', () => {
    const { coordinator, commands, player } = coordinated(pausedAt(0, 7));

    coordinator.play();

    expect(commands).toEqual([{ type: 'play', seq: 7 }]);
    expect(player.playing).toBe(false);
  });

  it('holds the player while a command waits for its answer', async () => {
    const { coordinator, player } = coordinated(playingFromZero());
    await settle();

    coordinator.pause();
    await vi.advanceTimersByTimeAsync(2000);

    expect([player.playing, player.seeks]).toEqual([false, []]);
  });

  it('follows the room its command is answered with', async () => {
    const { coordinator, player, answer } = coordinated(playingFromZero());
    await settle();
    coordinator.pause();

    answer({ ...playingFromZero(), seq: 2 });
    await settle();

    expect(player.playing).toBe(true);
  });

  it('previews a drag on this screen alone, and moves everyone on the drop', async () => {
    const { coordinator, commands, player } = coordinated(pausedAt(0, 2));

    coordinator.preview(10_000);
    coordinator.preview(20_000);
    coordinator.seek(20_000);
    await settle();

    expect(player.seeks).toEqual([10_000, 20_000]);
    expect(commands).toEqual([{ type: 'seek', seq: 2, positionMs: 20_000 }]);
  });

  it('keeps a preview on screen while the room plays on', async () => {
    const { coordinator, player } = coordinated(playingFromZero());
    await settle();

    coordinator.preview(90_000);
    await vi.advanceTimersByTimeAsync(2000);

    expect(player.seeks).toEqual([90_000]);
  });

  it('goes back to the room when a preview is let go of without a drop', async () => {
    const { coordinator, player } = coordinated(pausedAt(0, 2));
    coordinator.preview(90_000);
    await settle();

    coordinator.cancelPreview();
    await settle();

    expect(player.seeks).toEqual([90_000, 0]);
  });
});
