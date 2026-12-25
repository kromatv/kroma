import type { BuildInfo } from '@kromatv/core';

/** What a television says of itself to the server it talks to. */
export function clientBuildFor({ version }: Pick<BuildInfo, 'version'>) {
  return Object.freeze({ version, minServerVersion: '0.1.0' });
}
