import { beforeEach, describe, expect, it, vi } from 'vitest';
import { coordinated, playingFromZero, room, settle } from './together.fixture';

const pausedAt = (positionMs: number, seq: number) =>
  room({ phase: 'paused', anchor: { positionMs, atServerMs: 0 }, seq });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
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

  it('stays away when a seek finishes in the background', async () => {
    const { coordinator, player, reports } = coordinated(pausedAt(0, 3));
    coordinator.ready();
    player.seekMs = 300;
    coordinator.update(pausedAt(90_000, 4));
    coordinator.background();

    await vi.advanceTimersByTimeAsync(300);

    expect(reports.at(-1)).toEqual({ state: 'away', seq: 4 });
  });

  it.each(['ready', 'stalled'] as const)(
    'stays away when the player says it is %s in the background',
    (event) => {
      const { coordinator, reports } = coordinated(pausedAt(0, 3));
      coordinator.background();

      coordinator[event]();

      expect(reports.map(({ state }) => state)).toEqual(['loading', 'away']);
    },
  );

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

  it('answers a starting room it already stands on once with its state for that seq', async () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));
    coordinator.ready();

    const starting = room({
      phase: 'starting',
      anchor: { positionMs: 0, atServerMs: 0 },
      seq: 4,
    });

    coordinator.update(starting);
    coordinator.update(starting);
    await settle();

    expect(reports.slice(2)).toEqual([{ state: 'watching', seq: 4 }]);
  });

  it('leaves a room frame that is not a start unanswered', async () => {
    const { coordinator, reports } = coordinated(pausedAt(0, 3));
    coordinator.ready();

    coordinator.update(pausedAt(0, 4));
    await settle();

    expect(reports).toHaveLength(2);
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

  it('plays this player again without asking anyone when the room already plays', async () => {
    const { coordinator, commands, player } = coordinated(playingFromZero());
    await settle();
    player.pause();

    coordinator.play();

    expect([player.playing, commands]).toEqual([true, []]);
  });

  it('holds the player while a command waits for its answer', async () => {
    const { coordinator, player } = coordinated(playingFromZero());
    await settle();

    coordinator.pause();
    await vi.advanceTimersByTimeAsync(2000);

    expect([player.playing, player.seeks]).toEqual([false, []]);
  });

  it('follows the room its command is answered with', async () => {
    const { coordinator, player, answer } = coordinated(pausedAt(0, 1));
    coordinator.play();

    answer({ ...playingFromZero(), seq: 2 });
    await settle();

    expect(player.playing).toBe(true);
  });

  it('follows an answer with the seq of the room it holds', async () => {
    const { coordinator, player, answer } = coordinated(pausedAt(0, 2));
    coordinator.play();

    answer({ ...playingFromZero(), seq: 2 });
    await settle();

    expect(player.playing).toBe(true);
  });

  it('keeps a frame that came in while waiting over an older answer', async () => {
    const { coordinator, player, answer } = coordinated(pausedAt(0, 5));
    coordinator.play();
    coordinator.update({ ...playingFromZero(), seq: 6 });

    answer(pausedAt(0, 5));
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

  it('follows the room again once the drop is answered', async () => {
    const { coordinator, player, answer } = coordinated(pausedAt(0, 2));
    coordinator.preview(10_000);
    coordinator.seek(10_000);

    answer({ ...playingFromZero(), seq: 3 });
    await settle();

    expect(player.playing).toBe(true);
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
