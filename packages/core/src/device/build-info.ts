/** What an app says about the build it came from. Every field git answers is
 *  null when the build was made outside a checkout. */
export interface BuildInfo {
  version: string;
  commit: string | null;
  commitFull: string | null;
  branch: string | null;
  dirty: boolean;
  buildDate: string | null;
  repository: string | null;
}

const UNSTAMPED: Omit<BuildInfo, 'version'> = {
  commit: null,
  commitFull: null,
  branch: null,
  dirty: false,
  buildDate: null,
  repository: null,
};

/** The whole record from what the bundler `stamped`, with `version` where it
 *  stamped none. */
export function resolveBuildInfo(
  stamped: Partial<BuildInfo> | null | undefined,
  version: string,
): Readonly<BuildInfo> {
  return Object.freeze({ ...UNSTAMPED, version, ...stamped });
}
