import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { Play } from './play-client';

const Live = z.object({
  releases: z
    .array(
      z.object({ activeArtifacts: z.array(z.object({ versionCode: z.number() })).default([]) }),
    )
    .default([]),
});
const Signed = z.object({
  generatedApks: z.array(z.object({ certificateSha256Hash: z.string().nonempty() })).nonempty(),
});
const AssetLinks = z.array(
  z.object({ target: z.object({ sha256_cert_fingerprints: z.array(z.string()) }) }),
);

const spelled = (hash: string) =>
  hash.replaceAll(':', '').toUpperCase().match(/../g)?.join(':') ?? hash;

/** The fingerprint of every key Google Play signed the newest release of `track` with. */
export async function signedWith(play: Play, track: string): Promise<string[]> {
  const { releases } = await play.get(`tracks/${encodeURIComponent(track)}/releases`, Live);
  const codes = releases.flatMap((r) => r.activeArtifacts.map((a) => a.versionCode));
  if (codes.length === 0) {
    throw new Error(`Google Play has no release on ${track}, so it signed nothing there.`);
  }
  const { generatedApks } = await play.get(`generatedApks/${Math.max(...codes)}`, Signed);
  return [...new Set(generatedApks.map((apks) => spelled(apks.certificateSha256Hash)))];
}

/** The keys of `signed` that the asset links file at `path` leaves out. Android
 *  opens a link in an app only when the file names the key that signed it. */
export function unnamedKeys(path: string, signed: readonly string[]): string[] {
  const links = AssetLinks.parse(JSON.parse(readFileSync(path, 'utf8')));
  const named = new Set(links.flatMap((link) => link.target.sha256_cert_fingerprints));
  return signed.filter((key) => !named.has(key));
}
