import { describe, expect, it } from 'vitest';
import { answered, stayingOpen } from './staying-open';

const ANSWER = 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=sendonly\r\n';

describe('an answer', () => {
  it('says it stays open in a line of its own, and comes out as it was', () => {
    const sent = stayingOpen(ANSWER);

    expect(sent.split('\r\n').at(-2)).toBe('a=x-kroma-stays-open');
    expect(answered(sent)).toEqual({ sdp: ANSWER, stays: true });
  });

  it('from an older device says nothing of it', () => {
    expect(answered(ANSWER)).toEqual({ sdp: ANSWER, stays: false });
  });
});
