import { createRequire } from 'node:module';
import path from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { withKeychainGroup } from '@kromatv/widgets/plugin/keychain-group';
import { withAppExtension } from './app-extension.ts';

/** The app extension that opens a sealed notification and puts its picture on the
 * banner. */
export const SERVICE_TARGET = 'KromaNotificationService';

const KEYCHAIN_GROUP = 'tv.kroma.push';

/** Adds the Notification Service Extension that opens a sealed push, with the keys
 * the app left it in the keychain group they share, and attaches the picture its
 * `imageUrl` names, which is the only way iOS shows a remote one. */
export const withNotificationService: ConfigPlugin = (config) =>
  withAppExtension(withKeychainGroup(config, KEYCHAIN_GROUP), {
    target: SERVICE_TARGET,
    bundleSuffix: 'NotificationService',
    sources: [
      path.join(__dirname, 'notification-service', 'NotificationService.swift'),
      path.join(__dirname, 'notification-service', 'SealedPush.swift'),
      createRequire(__filename).resolve('@kromatv/widgets/ios/SharedKeychain.swift'),
    ],
    point: {
      identifier: 'com.apple.usernotifications.service',
      principalClass: '$(PRODUCT_MODULE_NAME).NotificationService',
    },
    keychainGroup: KEYCHAIN_GROUP,
  });

export default withNotificationService;
