import { supportsType } from './type-support';

const AV1_4K60_10BIT = 'video/mp4; codecs="av01.0.13M.10"';

const MAKERS_LISTING_AV1 = [
  { release: /tizen (\d+)/i, since: 6 },
  { release: /web[0o]s.*chrome\/(\d+)/i, since: 68 },
] as const;

function listedByItsMaker(ua: string): boolean {
  return MAKERS_LISTING_AV1.some(({ release, since }) => {
    const found = release.exec(ua)?.[1];
    return found !== undefined && Number(found) >= since;
  });
}

/**
 * Whether the Samsung or LG set behind this user agent opens AV1 files: its
 * maker lists AV1 for the release it runs (Tizen 6.0, webOS 5.0), and the set
 * itself says yes to 4K at 60 frames in 10 bits. A set's own yes is not enough,
 * because Tizen 5.5 gives it on sets with no AV1 decoder
 * (`docs/reference/av1-decoding.md`).
 */
export function tvBrowserPlaysAv1(ua: string): boolean {
  return listedByItsMaker(ua) && supportsType(AV1_4K60_10BIT);
}
