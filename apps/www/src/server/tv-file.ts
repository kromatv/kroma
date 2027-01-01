import { canary, stable } from '#site/lib/baked-releases';
import { canaryRelease, type DownloadChannel, offerFor } from '#site/lib/download-channel';
import { TV_FILES } from '#site/lib/tv-files';

const CHANNELS: readonly DownloadChannel[] = ['stable', 'canary'];

/** Sends a television that asks for a short address to its file. Null for any other address. */
export function tvFile(pathname: string): Response | null {
  const channel = CHANNELS.find((name) => TV_FILES[name] === pathname);
  const channels = { stable, canary: canaryRelease(canary) };
  const offer = channel && offerFor('androidtv', channels, channel);
  return offer ? Response.redirect(offer.file.url, 302) : null;
}
