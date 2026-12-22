import { describe, expect, it, vi } from 'vitest';
import type { CallRefusal } from './call-media';
import { OwnDevice } from './own-device';

const recording = () => ({ stop: vi.fn() });

function device(answer: { stop: () => void } | CallRefusal) {
  const lost: (() => void)[] = [];
  const states: string[] = [];
  const open = vi.fn((taken: () => void) => {
    lost.push(taken);
    return Promise.resolve(answer);
  });
  const own: OwnDevice<{ stop: () => void }> = new OwnDevice({
    open,
    onChange: () => states.push(own.state),
  });
  return { own, open, lost, states };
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
