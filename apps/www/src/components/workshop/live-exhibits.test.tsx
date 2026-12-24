// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { Box3, InstancedBufferGeometry, type Object3D, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { perform } from '#site/components/scene/theatre.fixture';
import { groomedBy, START } from '#site/lib/workshop/dials';
import { FurBall } from '#site/lib/workshop/fur-ball';
import { drawHairs } from '#site/lib/workshop/hairs.fixture';
import { FIRST } from '#site/lib/workshop/wardrobe';
import { CUSHION } from './armchair.component';
import { LiveDressingRoom } from './live-dressing-room.component';
import { LiveFamily } from './live-family.component';
import { LiveFarAway } from './live-far-away.component';
import { LiveFurBall } from './live-fur-ball.component';
import { LiveLayers } from './live-layers.component';

type View = (aspect: number, seconds: number) => { from: Vector3; at: Vector3 };

let view: View | undefined;

vi.mock('#site/components/scene/stage-canvas.component', () => ({
  StageCanvas: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('#site/components/scene/scene-canvas.component', () => ({
  SceneCanvas: ({ view: seen, children }: { view: View; children: ReactNode }) => {
    view = seen;
    return children;
  },
}));

vi.mock('@kromatv/kromies', () => {
  const parts = [
    'Halo',
    'Cap',
    'Beanie',
    'Crown',
    'Headphones',
    'Glasses',
    'Popcorn',
    'Laptop',
    'Lights',
  ];
  return {
    Kromie: {
      ...Object.fromEntries(parts.map((name) => [name, () => <group name={name} />])),
      Juggled: ({ children }: { children: ReactNode }) => <group name="juggled">{children}</group>,
      Set: ({ lamps = 1, children }: { lamps?: number; children: ReactNode }) => (
        <group name={`lamps at ${lamps}`}>{children}</group>
      ),
      Root: ({ who, children }: { who: string; children: ReactNode }) => (
        <group name={who}>
          <mesh name="hairs" geometry={new InstancedBufferGeometry()}>
            <group name="bone" userData={{ tip: [0, 0.1, 0] }} />
          </mesh>
          {children}
        </group>
      ),
    },
  };
});

const WIDE = { width: 800, height: 400 };

function find(scene: Object3D, name: string): Object3D {
  return scene.getObjectByName(name) ?? expect.unreachable(`there is no ${name}`);
}

function worn(scene: Object3D, who: string): string[] {
  return find(scene, who).children.map(({ name }) => name);
}

afterEach(() => {
  view = undefined;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LiveFamily', () => {
  it.each([
    ['wide', WIDE, [0, 0.56, 0, 0, 0.56, 0]],
    ['tall', { width: 300, height: 400 }, [0.84, 0.84, 0.84, 0, 0, 0]],
  ])('puts each of the six on a step of its own on a %s stage', async (_, size, heights) => {
    const { state } = await perform(<LiveFamily />, size);

    const six = ['coco', 'pop', 'kiwi', 'azu', 'indi', 'vio'].map((who) => find(state.scene, who));

    expect(six.map((kromie) => kromie.parent?.position.y)).toEqual(heights);
  });

  it('stands every step on one floor', async () => {
    const { state } = await perform(<LiveFamily />, WIDE);

    const feet = state.scene.children
      .flatMap(({ children }) => children)
      .map(({ position, children: [step] }) => position.y + (step?.children[1]?.position.y ?? 0));

    expect(feet.map((height) => height.toFixed(3))).toEqual(Array(6).fill('-0.055'));
  });
});

describe('LiveLayers', () => {
  it('takes the fur and then the lamps away, and brings them back', async () => {
    const { state, show } = await perform(<LiveLayers upTo="light" />);
    const seen = () => [
      find(state.scene, 'hairs').visible,
      state.scene.getObjectByName('lamps at 1') !== undefined,
      worn(state.scene, 'azu').includes('Halo'),
    ];
    expect(seen()).toEqual([true, true, true]);

    await show(<LiveLayers upTo="fur" />);
    expect(seen()).toEqual([true, false, false]);

    await show(<LiveLayers upTo="skin" />);
    expect(seen()).toEqual([false, false, false]);

    await show(<LiveLayers upTo="light" />);
    expect(seen()).toEqual([true, true, true]);
  });
});

describe('LiveLayers, down to the bones', () => {
  it('draws the bones, and takes them away with the next layer', async () => {
    const { state, show } = await perform(<LiveLayers upTo="bones" />);
    const shown = () => find(state.scene, 'bone').children.length;
    expect(shown()).toBe(1);

    await show(<LiveLayers upTo="mesh" />);

    expect(shown()).toBe(0);
  });
});

describe('LiveFurBall', () => {
  it('grooms one ball for as long as it is there, and then gives it back', async () => {
    const groom = vi.spyOn(FurBall.prototype, 'groom');
    const dispose = vi.spyOn(FurBall.prototype, 'dispose');
    const [first, next] = [START, { ...START, comb: 1 }].map(groomedBy);
    const { show, leave } = await perform(<LiveFurBall {...(first ?? groomedBy(START))} />);

    await show(<LiveFurBall {...(next ?? groomedBy(START))} />);

    expect(groom.mock.lastCall?.[0]).toEqual(next);
    expect(new Set(groom.mock.contexts).size).toBe(1);
    expect(dispose).not.toHaveBeenCalled();
    await leave();
    expect(dispose).toHaveBeenCalled();
  });
});

describe('LiveFarAway', () => {
  it('walks to where the reader sends it, and does not jump there', async () => {
    const onDrawn = vi.fn();
    const { show } = await perform(<LiveFarAway away={2} onDrawn={onDrawn} />);
    expect(view?.(1, 0)).toEqual({
      from: new Vector3(0, 0.33 + 0.16, 2),
      at: new Vector3(0, 0.33, 0),
    });

    await show(<LiveFarAway away={10} onDrawn={onDrawn} />);
    const [soon, later] = [view?.(1, 0.1).from.z, view?.(1, 60).from.z];

    expect(soon).toBeGreaterThan(2);
    expect(soon).toBeLessThan(10);
    expect(later).toBeCloseTo(10);
  });

  it('tells how many hairs were drawn', async () => {
    const onDrawn = vi.fn();
    const { state } = await perform(<LiveFarAway away={2} onDrawn={onDrawn} />);

    drawHairs(state.scene, 500, 3);

    expect(onDrawn).toHaveBeenCalledExactlyOnceWith({ hairs: 500, triangles: 500 });
  });
});

describe('LiveDressingRoom', () => {
  it('wears what the reader chose', async () => {
    const { state, show } = await perform(<LiveDressingRoom outfit={FIRST} />);
    expect(worn(state.scene, 'coco')).toEqual(['hairs', 'Halo', 'Cap', 'Popcorn']);

    await show(<LiveDressingRoom outfit={{ ...FIRST, who: 'vio', head: 'Crown', hand: '' }} />);

    expect(worn(state.scene, 'vio')).toEqual(['hairs', 'Halo', 'Crown']);
    expect(state.scene.getObjectByName('coco')).toBeUndefined();
  });

  it('throws three balls when it juggles, and holds nothing else', async () => {
    const { state } = await perform(<LiveDressingRoom outfit={{ ...FIRST, move: 'juggle' }} />);

    expect(worn(state.scene, 'coco')).toEqual(['hairs', 'Halo', 'Cap', 'juggled']);
    expect(find(state.scene, 'juggled').children).toHaveLength(3);
  });

  it('stands on a larger step when a laptop is beside it', async () => {
    const { state, show } = await perform(<LiveDressingRoom outfit={FIRST} />);
    const wide = () => new Box3().setFromObject(state.scene.children[0] ?? state.scene).max.x;
    const alone = wide();

    await show(<LiveDressingRoom outfit={{ ...FIRST, hand: 'Laptop' }} />);

    expect(wide()).toBeGreaterThan(alone);
  });

  it('sits on the cushion of an armchair for the moves of a seat', async () => {
    const { state, show } = await perform(<LiveDressingRoom outfit={FIRST} />);
    const highOf = (who: string) => find(state.scene, who).getWorldPosition(new Vector3()).y;
    expect(highOf('coco')).toBe(0);

    await show(<LiveDressingRoom outfit={{ ...FIRST, move: 'lounge' }} />);

    expect(highOf('coco')).toBe(CUSHION);
  });
});
