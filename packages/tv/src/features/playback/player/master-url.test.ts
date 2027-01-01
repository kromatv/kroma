import { fakeClient } from '@kromatv/client/test';
import { beforeEach, expect, it, vi } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { pageMasterUrl } from './master-url';

beforeEach(() => {
  vi.stubGlobal('AudioContext', function AudioContextStub() {
    return { destination: { maxChannelCount: 6 }, close: () => Promise.resolve() };
  });
});

it.each([
  ['made again', true],
  ['kept', false],
])('tells of the six speakers of this machine for a sound that is %s: %s', (_, isAac) => {
  const hlsMasterUrl = vi.fn(() => '');
  const client = fakeClient({ media: { hlsMasterUrl } });

  pageMasterUrl({ client, item: movie('vid1'), startSec: 0, rendition: 0, isAac });

  expect(hlsMasterUrl).toHaveBeenCalledWith(
    'vid1',
    isAac,
    0,
    0,
    expect.objectContaining({ sixSpeakers: isAac }),
  );
});
