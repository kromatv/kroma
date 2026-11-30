const VERSION_FIELD = /("version"\s*:\s*)"[^"]*"/;

/** `module.json` as written, with only its `version` changed, so a build at the
 *  published version packs the same bytes the release did. */
export function withVersion(manifest: string, version: string): string {
  return manifest.replace(VERSION_FIELD, (_field, key: string) => `${key}"${version}"`);
}
