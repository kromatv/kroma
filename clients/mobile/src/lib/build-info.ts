import { resolveBuildInfo } from '@kromatv/core';
import Constants from 'expo-constants';

export const buildInfo = resolveBuildInfo(
  Constants.expoConfig?.extra?.buildInfo,
  Constants.expoConfig?.version ?? '',
);
