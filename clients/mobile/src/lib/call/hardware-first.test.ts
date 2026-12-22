import { describe, expect, it } from 'vitest';
import { hardwareFirst } from '#mobile/lib/call/hardware-first';

const offer = (...lines: string[]) => lines.map((line) => `${line}\r\n`).join('');

describe('hardwareFirst', () => {
  it('names each H.264 first, in the order they came, and the others after', () => {
    const sdp = offer(
      'm=audio 9 UDP/TLS/RTP/SAVPF 111',
      'a=rtpmap:111 opus/48000/2',
      'm=video 9 UDP/TLS/RTP/SAVPF 96 97 102 103 104',
      'a=rtpmap:96 VP8/90000',
      'a=rtpmap:97 rtx/90000',
      'a=rtpmap:102 H264/90000',
      'a=rtpmap:103 rtx/90000',
      'a=rtpmap:104 H264/90000',
    );

    expect(hardwareFirst(sdp).split('\r\n').at(2)).toBe(
      'm=video 9 UDP/TLS/RTP/SAVPF 102 104 96 97 103',
    );
    expect(hardwareFirst(sdp).split('\r\n').at(0)).toBe('m=audio 9 UDP/TLS/RTP/SAVPF 111');
  });

  it('leaves an offer without H.264, or without a picture, as it is', () => {
    const other = offer('m=video 9 UDP/TLS/RTP/SAVPF 96', 'a=rtpmap:96 VP8/90000');
    const voice = offer('m=audio 9 UDP/TLS/RTP/SAVPF 111', 'a=rtpmap:111 opus/48000/2');

    expect(hardwareFirst(other)).toBe(other);
    expect(hardwareFirst(voice)).toBe(voice);
  });
});
