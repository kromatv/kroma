import { expect, it, vi } from 'vitest';
import { playsToSixSpeakers } from './speakers';

function stubSpeakers(maxChannelCount: number) {
  const close = vi.fn(() => Promise.reject(new Error('closed')));
  const opened = vi.fn(function AudioContextStub() {
    return { destination: { maxChannelCount }, close };
  });
  vi.stubGlobal('AudioContext', opened);
  return { opened, close };
}

it.each([
  [2, false],
  [4, false],
  [6, true],
  [8, true],
])('a machine with %i speakers is one of six or more: %s', (speakers, isRoom) => {
  stubSpeakers(speakers);

  expect(playsToSixSpeakers()).toBe(isRoom);
});

it('opens the sound of the machine once and lets go of it', () => {
  const { opened, close } = stubSpeakers(6);

  playsToSixSpeakers();
  playsToSixSpeakers();

  expect(opened).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it('is said of no machine whose sound cannot be opened or is not there', () => {
  vi.stubGlobal('AudioContext', undefined);

  expect(playsToSixSpeakers()).toBe(false);

  vi.stubGlobal('AudioContext', function AudioContextStub() {
    throw new Error('no sound here');
  });

  expect(playsToSixSpeakers()).toBe(false);
});
