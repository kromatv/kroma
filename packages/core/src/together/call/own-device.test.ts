import { describe, expect, it, vi } from 'vitest';
import type { CallRefusal } from './call-media';
import { OwnDevice } from './own-device';

const recording = () => ({ stop: vi.fn() });
const yes = () => Promise.resolve(true);

function device(
  answer: { stop: () => void } | CallRefusal,
  allowed = () => Promise.resolve(false),
) {
  const lost: (() => void)[] = [];
  const states: string[] = [];
  const open = vi.fn((taken: () => void) => {
    lost.push(taken);
    return new Promise<typeof answer>((resolve) => setTimeout(resolve, 0, answer));
  });
  const coming: boolean[] = [];
  const own: OwnDevice<{ stop: () => void }> = new OwnDevice({
    allowed,
    open,
    onChange: () => {
      states.push(own.state);
      coming.push(own.coming);
    },
  });
  return { own, open, lost, states, coming };
}

describe('OwnDevice', () => {
  it('opens once however often it is turned on', async () => {
    const { own, open, states } = device(recording());

    await Promise.all([own.turnOn(), own.turnOn()]);
    await own.turnOn();

    expect(open).toHaveBeenCalledOnce();
    expect(states).toEqual(['opening', 'on']);
  });

  it('says why it did not open, and records nothing', async () => {
    const { own } = device('busy');

    await own.turnOn();

    expect(own.state).toBe('busy');
    expect(own.recorded).toBeNull();
  });

  it('stops recording at once when turned off', async () => {
    const taken = recording();
    const { own } = device(taken);
    await own.turnOn();

    own.turnOff();

    expect(taken.stop).toHaveBeenCalledOnce();
    expect(own.recorded).toBeNull();
    expect(own.state).toBe('off');
  });

  it('closes what opened after it was turned off', async () => {
    const taken = recording();
    const { own } = device(taken);

    const opening = own.turnOn();
    own.turnOff();
    await opening;

    expect(taken.stop).toHaveBeenCalledOnce();
    expect(own.state).toBe('off');
  });

  it('stays off when it is refused after it was turned off', async () => {
    const { own, states } = device('busy');

    const opening = own.turnOn();
    own.turnOff();
    await opening;

    expect(states).toEqual(['opening', 'off']);
  });

  it('goes off once the system takes the device back', async () => {
    const { own, lost } = device(recording());
    await own.turnOn();

    lost[0]?.();

    expect(own.state).toBe('off');
  });

  it('keeps what it records now when an earlier recording ends', async () => {
    const { own, lost } = device(recording());
    await own.turnOn();
    own.turnOff();
    await own.turnOn();

    lost[0]?.();

    expect(own.state).toBe('on');
  });
});

describe('coming', () => {
  it('is said while it still opens, when the person has nothing to answer', async () => {
    const { own, states, coming } = device(recording(), yes);

    await own.turnOn();

    expect(states).toEqual(['opening', 'opening', 'on']);
    expect(coming).toEqual([false, true, true]);
  });

  it('waits for the device when the person may be asked, or nobody can tell', async () => {
    const asks = device(recording());
    const unknown = device(recording(), () => Promise.reject(new Error('no such name')));

    await Promise.all([asks.own.turnOn(), unknown.own.turnOn()]);

    expect(asks.coming).toEqual([false, true]);
    expect(unknown.coming).toEqual([false, true]);
  });

  it('is taken back when the device does not open after all', async () => {
    const { own } = device('busy', yes);

    await own.turnOn();

    expect(own.coming).toBe(false);
  });

  it('is never said once the person turned it off again', async () => {
    const { own, coming } = device(recording(), yes);

    const opening = own.turnOn();
    own.turnOff();
    await opening;

    expect(coming).toEqual([false, false]);
    expect(own.coming).toBe(false);
  });
});
