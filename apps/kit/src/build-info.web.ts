// vite.config.ts replaces `__KROMA_BUILD__`. Metro's half is build-info.ts.

import { type BuildInfo, resolveBuildInfo } from '@kromatv/core';

declare const __KROMA_BUILD__: BuildInfo | undefined;

// By `typeof`: a build without the define would throw on an undeclared name.
export const BUILD = resolveBuildInfo(
  typeof __KROMA_BUILD__ === 'object' ? __KROMA_BUILD__ : null,
  '',
);
