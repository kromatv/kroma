import { faceBitrate } from './face-bitrate';

const PICTURE = /^a=rtpmap:(\d+) (?:AV1|H26[45]|VP[89])\/90000$/gm;
const START_KBPS = faceBitrate(1) / 1000;

/** The listener's `offer`, asking this device's encoder for the best picture
 * from the first frame, where WebRTC begins at half of it and climbs for two
 * seconds. An engine that does not know the setting passes over it. */
export function sharpFromTheStart(offer: string): string {
  return offer.replace(PICTURE, `$&\r\na=fmtp:$1 x-google-start-bitrate=${START_KBPS}`);
}
