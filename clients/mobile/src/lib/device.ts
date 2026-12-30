import { APP_VERSION_HEADER, appVersionHeader, clientUserAgent } from '@kromatv/client';
import { createQueryClient, type QueryClient } from '@kromatv/client/query';
import { deviceLocale } from '@kromatv/core';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { buildInfo } from '#mobile/lib/build-info';

/** A human label for this device: the name its owner gave it when that says more
 * than the model does (iOS only hands over the real one to an entitled app, and
 * answers "iPhone" otherwise), else the model. */
export function deviceLabel(): string {
  const name = Device.deviceName?.trim();
  const model = Device.modelName ?? Platform.OS;
  return name && name !== model ? `${name} (${model})` : model;
}

/** This phone's hardware and what it runs. The model rather than `deviceLabel()` -
 * two phones on one account are told apart by their hardware, and the owner's
 * name for a device is theirs, not a server's. */
export function hardware() {
  return {
    model: Device.modelName?.trim() || Platform.OS,
    os: [Device.osName, Device.osVersion].filter(Boolean).join(' ') || Platform.OS,
  };
}

/** This app naming itself. */
export function userAgent(): string {
  return clientUserAgent({ version: buildInfo.version, ...hardware() });
}

const UA = userAgent();
const APP = { shell: Platform.OS, version: buildInfo.version };

/** What names this app on a request made in place of its client, in `locale`. */
export function requestHeaders(locale: string): Record<string, string> {
  const app = appVersionHeader(APP);
  return {
    'User-Agent': UA,
    'Accept-Language': locale,
    ...(app ? { [APP_VERSION_HEADER]: app } : {}),
  };
}

/** A client for `baseUrl` that identifies this phone on every request. */
export function makeClient(baseUrl: string, locale: string = deviceLocale()): QueryClient {
  return createQueryClient({
    baseUrl,
    userAgent: UA,
    app: APP,
    locale,
    directMedia: true,
    directArtwork: false,
  });
}
