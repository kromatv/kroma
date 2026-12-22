import { describe, expect, it } from 'vitest';
import { sharpFromTheStart } from './sharp-start';

const lines = (...all: string[]) => all.map((line) => `${line}\r\n`).join('');

describe('sharpFromTheStart', () => {
  it('asks each way to encode a picture for the best one at once', () => {
    const offer = lines('a=rtpmap:96 VP8/90000', 'a=rtpmap:102 H264/90000', 'a=fmtp:102 mode=1');

    expect(sharpFromTheStart(offer)).toBe(
      lines(
        'a=rtpmap:96 VP8/90000',
        'a=fmtp:96 x-google-start-bitrate=600',
        'a=rtpmap:102 H264/90000',
        'a=fmtp:102 x-google-start-bitrate=600',
        'a=fmtp:102 mode=1',
      ),
    );
  });

  it('leaves the voice and the repairs as they are', () => {
    const offer = lines('a=rtpmap:111 opus/48000/2', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96');

    expect(sharpFromTheStart(offer)).toBe(offer);
  });
});
