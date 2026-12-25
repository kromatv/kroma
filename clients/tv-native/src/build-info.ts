import { resolveBuildInfo } from '@kromatv/core';
import { clientBuildFor } from '@kromatv/tv/build-info';
import Constants from 'expo-constants';

const info = resolveBuildInfo(Constants.expoConfig?.extra?.buildInfo, 'dev');
export function buildInfo() {
  return info;
}
export const CLIENT_BUILD = clientBuildFor(info);
