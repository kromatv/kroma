import { Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Kromie } from '../kromie';
import { modelsFromDisk, perform } from '../stage/theatre.fixture';

/** The longest one that a body plays whole. */
const FRAME = 0.1;

const NAMES = ['vpn', 'lights', 'trailers', 'torrents', 'whisper'];

type Juggled = Parameters<typeof Kromie.Juggled>[0];

const juggler = (count: number, props: Omit<Juggled, 'children'> = {}) => (
  <Kromie.Set>
    <Kromie.Root move="juggle">
      <Kromie.Juggled {...props}>
        {NAMES.slice(0, count).map((name) => (
          <group key={name} name={name} />
        ))}
      </Kromie.Juggled>
    </Kromie.Root>
  </Kromie.Set>
);

async function watch(count: number, props?: Omit<Juggled, 'children'>) {
  const theatre = await perform(juggler(count, props));
  const placeOf = (name: string) => {
    theatre.state.scene.updateMatrixWorld(true);
    const thing = theatre.state.scene.getObjectByName(name);
    return new Vector3().setFromMatrixPosition(
      thing?.matrixWorld ?? theatre.state.scene.matrixWorld,
    );
  };
  let frames = 0;
  const wait = async (seconds: number): Promise<void> => {
    frames += 1;
    await theatre.wait(frames * FRAME);
    return seconds > 1.5 * FRAME ? wait(seconds - FRAME) : undefined;
  };
  return { placeOf, wait };
}

beforeEach(() => modelsFromDisk());

describe('Kromie.Juggled', () => {
  it('throws three things from one hand to the other', async () => {
    const { placeOf, wait } = await watch(3);

    await wait(0.1);
    const from = placeOf('vpn');
    await wait(0.5);
    const above = placeOf('vpn');
    await wait(0.7);

    expect(from.x).toBeGreaterThan(0.2);
    expect(above.y).toBeGreaterThan(0.95);
    expect(placeOf('vpn').x).toBeLessThan(-0.2);
  });

  it('lets the others wait where it is told', async () => {
    const { placeOf, wait } = await watch(5, { waits: (item) => [item, 2, -1] });

    await wait(0.1);

    expect(placeOf('lights')).toEqual(new Vector3(1, 2, -1));
  });

  it('starts, out of sight, where nobody juggles', async () => {
    const onTurn = vi.fn();
    const { state, wait } = await perform(
      <Kromie.Set>
        <Kromie.Juggled onTurn={onTurn}>
          <group name="vpn" />
        </Kromie.Juggled>
        <group name="lights" />
      </Kromie.Set>,
    );

    await wait(0.1);

    expect(state.scene.getObjectByName('lights')).toBeDefined();
    expect(state.scene.getObjectByName('vpn')).toBeUndefined();
    expect(onTurn).toHaveBeenCalledExactlyOnceWith([0]);
  });

  it('says which ones are juggled, each time that changes', async () => {
    const onTurn = vi.fn();
    const { wait } = await watch(5, { onTurn });

    await wait(3);

    const told = onTurn.mock.calls.map(([juggled]) => juggled.join());
    expect(told.length).toBeGreaterThan(1);
    expect(told).toEqual([...new Set(told)]);
  });
});
