// Metro has no `define`, so this travels in Expo's `extra`. Vite's half is build-info.web.ts.

import { resolveBuildInfo } from '@kromatv/core';
import Constants from 'expo-constants';

export const BUILD = resolveBuildInfo(
  Constants.expoConfig?.extra?.buildInfo,
  Constants.expoConfig?.version ?? '',
);
