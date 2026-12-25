// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pace } from '#site/lib/pace';
import { TIME } from '#site/lib/scene/time';
import { watchByHand } from '#site/lib/watcher.fixture';
import { SceneCanvas, type SceneCanvasProps } from './scene-canvas.component';
import { SceneRoomContext } from './scene-room.context';

type OnFrame = (state: unknown, seconds: number) => void;

const { hall, frames, ticks, pace, compiled } = vi.hoisted(() => ({
  compiled: { current: () => {} },
  hall: {
    state: {},
    readers: new Set<() => void>(),
    subscribe(this: void, onChange: () => void) {
      hall.readers.add(onChange);
      return () => hall.readers.delete(onChange);
    },
  },
  frames: new Map<object, OnFrame>(),
  ticks: new Set<(elapsed: number) => void>(),
  pace: { scale: 1, isTooSlow: false },
}));

vi.mock('@react-three/fiber', async () => {
  const { useRef, useSyncExternalStore } = await import('react');
  return {
    Canvas: ({ frameloop, dpr, children }: Record<string, ReactNode>) => (
      <div>
        <p>
          draws {frameloop} at {dpr}
        </p>
        {children}
      </div>
    ),
    useThree: (select: (of: object) => unknown) =>
      useSyncExternalStore(hall.subscribe, () => select(hall.state)),
    useFrame: (onFrame: OnFrame) => {
      const { current: key } = useRef({});
      frames.set(key, onFrame);
    },
  };
});

vi.mock('#site/lib/every-frame', () => ({
  everyFrame: (onFrame: (elapsed: number) => void) => {
    ticks.add(onFrame);
    return () => ticks.delete(onFrame);
  },
}));

vi.mock('#site/lib/scene/when-compiled', () => ({
  whenCompiled: (_: unknown, onDone: () => void) => {
    compiled.current = onDone;
    return () => undefined;
  },
}));

vi.mock('#site/lib/pace', () => ({
  Pace: class implements Pick<Pace, 'scale' | 'isTooSlow' | 'tick'> {
    get scale() {
      return pace.scale;
    }
    get isTooSlow() {
      return pace.isTooSlow;
    }
    tick() {}
  },
}));

const camera = new PerspectiveCamera(20, 1.5);
const clock = { elapsedTime: 0 };
const domElement = document.createElement('canvas');

const advance = vi.fn((until: number) => {
  const elapsed = until - clock.elapsedTime;
  clock.elapsedTime = until;
  for (const onFrame of frames.values()) {
    onFrame(hall.state, elapsed);
  }
});

const room = { open: vi.fn(), close: vi.fn(), lose: vi.fn(), giveUp: vi.fn() };

const from = new Vector3(0, 1, 5);
const at = new Vector3(0, 1, 0);

function scene(held: Pick<SceneCanvasProps, 'isHeld'> = {}) {
  return (
    <SceneRoomContext value={room}>
      <SceneCanvas fieldOfView={20} view={() => ({ from, at })} {...held}>
        <p>all there</p>
      </SceneCanvas>
    </SceneRoomContext>
  );
}

const tick = (elapsed = 16) =>
  act(() => {
    for (const onFrame of ticks) {
      onFrame(elapsed);
    }
  });

const compile = () => act(() => compiled.current());

const becomes = (next: object) =>
  act(() => {
    hall.state = { ...hall.state, ...next };
    for (const onChange of hall.readers) {
      onChange();
    }
  });

function opened() {
  const watcher = watchByHand();
  const { container, rerender } = render(scene());
  act(() => watcher.enter());
  compile();
  tick();
  tick();
  tick();
  return { ...watcher, container, rerender };
}

const isShown = (container: HTMLElement) => container.querySelector('.scene-live-open') !== null;

beforeEach(() => {
  vi.stubGlobal('devicePixelRatio', 2);
  clock.elapsedTime = 0;
  Object.assign(pace, { scale: 1, isTooSlow: false });
  hall.state = {
    camera,
    clock,
    advance,
    viewport: { dpr: 1 },
    size: { width: 600, height: 400 },
    gl: { domElement },
    scene: {},
  };
});

afterEach(() => {
  cleanup();
  frames.clear();
  ticks.clear();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('SceneCanvas', () => {
  it('stays hidden until the scene has been drawn three times', () => {
    watchByHand();
    const { container } = render(scene());
    expect(ticks.size).toBe(0);
    compile();
    tick();
    tick();
    expect(isShown(container)).toBe(false);
    expect(room.open).not.toHaveBeenCalled();

    tick();

    expect(isShown(container)).toBe(true);
    expect(room.open).toHaveBeenCalledTimes(1);
  });

  it('is as sharp as the screen before it is shown', () => {
    const { enter } = watchByHand();
    render(scene());

    act(() => enter());

    expect(screen.getByText('draws never at 2')).toBeDefined();
  });

  it('draws as sharply as the screen, and next to nothing off the screen', () => {
    const { leave } = opened();
    expect(screen.getByText('draws never at 2')).toBeDefined();
    expect(ticks.size).toBe(1);

    act(() => leave());

    expect(screen.getByText('draws never at 0.02')).toBeDefined();
    expect(ticks.size).toBe(0);
  });

  it('is drawn once more as it falls asleep, for what it draws into to become small', () => {
    const { leave } = opened();
    advance.mockClear();

    act(() => leave());
    expect(advance).not.toHaveBeenCalled();
    becomes({ viewport: { dpr: 0.02 } });

    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('is never empty after it got another size, even while the reader holds it', () => {
    const { rerender } = opened();
    rerender(scene({ isHeld: true }));
    advance.mockClear();

    becomes({ size: { width: 600, height: 460 } });

    expect(advance).toHaveBeenCalledTimes(1);
  });

  it('is not drawn for its size before it is ready', () => {
    watchByHand();
    render(scene());

    expect(advance).not.toHaveBeenCalled();
  });

  it('tells apart what is a millimetre behind a screen, from however far it looks', () => {
    opened();

    expect(camera.near).toBeCloseTo(0.5);
    expect(camera.projectionMatrix.elements[14]).toBeCloseTo((-2 * 2000 * 0.5) / (2000 - 0.5), 4);
  });

  it('is drawn sharply again as soon as the reader is back', () => {
    const { enter, leave } = opened();
    act(() => leave());
    becomes({ viewport: { dpr: 0.02 } });
    advance.mockClear();

    act(() => enter());
    becomes({ viewport: { dpr: 2 } });

    expect(advance).toHaveBeenCalledTimes(1);
    expect(screen.getByText('draws never at 2')).toBeDefined();
  });

  it('draws only what changes once the reader stopped it', () => {
    const { rerender } = opened();

    rerender(scene({ isHeld: true }));

    expect(screen.getByText('draws demand at 2')).toBeDefined();
    expect(ticks.size).toBe(0);
  });

  it('has a time of its own, which does not jump after a long frame', () => {
    opened();
    expect(TIME.value).toBeCloseTo(0.048);

    tick(4000);

    expect(TIME.value).toBeCloseTo(0.148);
    expect(camera.position).toEqual(from);
    expect(camera.getWorldDirection(new Vector3()).z).toBeCloseTo(-1);
  });

  it('draws less sharply on a slow device', () => {
    opened();

    pace.scale = 0.5;
    tick();

    expect(screen.getByText('draws never at 1')).toBeDefined();
    expect(room.giveUp).not.toHaveBeenCalled();
  });

  it('gives up on a device that is hopeless', () => {
    opened();

    pace.isTooSlow = true;
    tick();

    expect(room.giveUp).toHaveBeenCalled();
  });

  it('says when the browser took the canvas away', () => {
    opened();

    domElement.dispatchEvent(new Event('webglcontextlost'));

    expect(room.lose).toHaveBeenCalledTimes(1);
  });
});
