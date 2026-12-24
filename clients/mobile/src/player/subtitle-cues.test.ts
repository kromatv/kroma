import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ readAsStringAsync: vi.fn() }));
vi.mock('expo-file-system/legacy', () => device);

const { cueReader, readCues } = await import('./subtitle-cues');

const VTT = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello\n';
const LIMIT = 8 * 1024 * 1024;

const answer = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', answer);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('reading the cues of a subtitle', () => {
  it('fetches a streamed one', async () => {
    answer.mockResolvedValue(new Response(VTT));

    const cues = await readCues('https://kroma.test/1.vtt');

    expect(cues).toEqual([{ start: 1, end: 3, text: 'Hello' }]);
    expect(answer).toHaveBeenCalledExactlyOnceWith('https://kroma.test/1.vtt');
  });

  it('reads a downloaded one from the device', async () => {
    device.readAsStringAsync.mockResolvedValue(VTT);

    const cues = await readCues('file:///1.vtt');

    expect(cues).toHaveLength(1);
    expect(device.readAsStringAsync).toHaveBeenCalledExactlyOnceWith('file:///1.vtt');
    expect(answer).not.toHaveBeenCalled();
  });

  it('reads one of 8 MiB, and refuses a longer one', async () => {
    answer.mockResolvedValueOnce(new Response(VTT.padEnd(LIMIT)));
    answer.mockResolvedValueOnce(new Response(VTT.padEnd(LIMIT + 1)));

    await expect(readCues('https://kroma.test/1.vtt')).resolves.toHaveLength(1);
    await expect(readCues('https://kroma.test/2.vtt')).rejects.toThrow('no cue');
  });

  it('refuses one without a cue, and says the status of one refused', async () => {
    answer.mockResolvedValueOnce(new Response('WEBVTT\n\n'));
    answer.mockResolvedValueOnce(new Response(VTT, { status: 404 }));

    await expect(readCues('https://kroma.test/1.vtt')).rejects.toThrow('no cue');
    await expect(readCues('https://kroma.test/2.vtt')).rejects.toThrow('404');
  });
});

describe('following the cues', () => {
  const CUES = [
    { start: 1, end: 3, text: 'One' },
    { start: 5, end: 7, text: 'Two' },
  ];

  it('gives the line of each moment, ahead and back, and none between two', () => {
    const lineAt = cueReader(CUES);

    expect([0, 2, 4, 6, 2, 9].map(lineAt)).toEqual(['', 'One', '', 'Two', 'One', '']);
  });

  it('says nothing before the cues arrive', () => {
    expect(cueReader(null)(2)).toBe('');
  });
});
