const HARDWARE = 'H264/90000';

const VIDEO = /^(m=video \S+ \S+)((?: \d+)+)/m;

/** The offer `sdp` with H.264 named first among the ways it takes a picture.
 * An answer sends the first one it can, and an iPhone makes H.264 in a chip of
 * its own, so it stays cool with several people watching. An offer without
 * H.264 stays as it is. */
export function hardwareFirst(sdp: string): string {
  const inHardware = new Set(
    [...sdp.matchAll(/^a=rtpmap:(\d+) (\S+)/gm)]
      .filter(([, , codec]) => codec === HARDWARE)
      .map(([, payload]) => payload),
  );
  return sdp.replace(VIDEO, (_line, media: string, payloads: string) => {
    const all = payloads.trim().split(' ');
    const first = all.filter((payload) => inHardware.has(payload));
    const rest = all.filter((payload) => !inHardware.has(payload));
    return [media, ...first, ...rest].join(' ');
  });
}
