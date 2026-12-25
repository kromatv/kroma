import {
  KNOWN_ACTION_VERBS,
  type KnownActionVerb,
  type PushBlocker,
  type PushCapability,
  type SubscribeBody,
} from '@kromatv/client/notifications';
import { createTranslator, DEFAULT_LOCALE } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import * as Device from 'expo-device';
// Type only, so it never loads the native module.
import type * as ExpoNotifications from 'expo-notifications';
import { Platform } from 'react-native';
import { deviceLabel } from '#mobile/lib/device';

import { pushSealing } from '../../../modules/push-seal';
import { push as loadPush } from './native';
import { forgetGrant, grantFor, storedGrant } from './relay';

const DEFAULT_TRANSLATE: Translate = createTranslator(DEFAULT_LOCALE);

interface BannerButton {
  identifier: string;
  titleKey: MessageKey;
  opensApp: boolean;
  destructive?: boolean;
}

// The systems only show actions registered up front: a new one goes in kroma-domain's
// `PushCategory` too.
const CATEGORIES: Record<string, BannerButton[]> = {
  request_review: [
    { identifier: 'approve', titleKey: 'notifications.action.approve', opensApp: false },
    { identifier: 'deny', titleKey: 'notifications.action.deny', opensApp: false },
  ],
  media_available: [
    { identifier: 'watch', titleKey: 'notifications.action.watch', opensApp: true },
  ],
};

const OPENS_APP: ReadonlySet<string> = new Set<KnownActionVerb>(['open', 'watch', 'join']);
const DESTRUCTIVE: ReadonlySet<string> = new Set<KnownActionVerb>(['decline', 'deny']);

function verbButton(verb: KnownActionVerb): BannerButton {
  return {
    identifier: verb,
    titleKey: `notifications.action.${verb}`,
    opensApp: OPENS_APP.has(verb),
    destructive: DESTRUCTIVE.has(verb),
  };
}

/** Every banner set a server may name for a notification whose first buttons
 *  say verbs: `kroma.<verb>` for one, `kroma.<first>.<second>` for two, each
 *  button identified by its verb, which the server presses by. */
export function bannerSets(): Record<string, BannerButton[]> {
  const sets: Record<string, BannerButton[]> = {};
  for (const first of KNOWN_ACTION_VERBS) {
    sets[`kroma.${first}`] = [verbButton(first)];
    for (const second of KNOWN_ACTION_VERBS.filter((verb) => verb !== first)) {
      sets[`kroma.${first}.${second}`] = [verbButton(first), verbButton(second)];
    }
  }
  return sets;
}

function transportFor(type: string): 'apns' | 'fcm' | null {
  if (type === 'ios') {
    return 'apns';
  }
  if (type === 'android') {
    return 'fcm';
  }
  return null;
}

/** Register the categories whose buttons the server may ask for, labelled in the
 * language supplied by its owning app. */
export async function registerCategories(translate: Translate = DEFAULT_TRANSLATE): Promise<void> {
  const Notifications = loadPush();
  if (!Notifications) {
    return;
  }
  await Promise.all(
    Object.entries({ ...CATEGORIES, ...bannerSets() }).map(([name, actions]) =>
      Notifications.setNotificationCategoryAsync(
        name,
        actions.map((a) => ({
          identifier: a.identifier,
          buttonTitle: translate(a.titleKey),
          options: { opensAppToForeground: a.opensApp, isDestructive: a.destructive ?? false },
        })),
      ),
    ),
  );
}

/** Android requires every notification to name a channel, which (not the
 * payload) owns importance and sound; one per category so a user can silence
 * one kind of alert while keeping another loud. */
export async function registerAndroidChannels(
  translate: Translate = DEFAULT_TRANSLATE,
): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  const Notifications = loadPush();
  if (!Notifications) {
    return;
  }
  const channels: [string, string, ExpoNotifications.AndroidImportance][] = [
    ['default', 'KROMA', Notifications.AndroidImportance.DEFAULT],
    [
      'request_review',
      translate('push.channel.requestReview'),
      Notifications.AndroidImportance.HIGH,
    ],
    [
      'media_available',
      translate('push.channel.mediaAvailable'),
      Notifications.AndroidImportance.HIGH,
    ],
  ];
  await Promise.all(
    channels.map(([id, name, importance]) =>
      Notifications.setNotificationChannelAsync(id, {
        name,
        importance,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      }),
    ),
  );
}

export function createNativePush(translate: Translate): PushCapability {
  return {
    // A simulator shows the dialog, and can often register: only minting a token may fail.
    async blocker(): Promise<PushBlocker | null> {
      if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
        return 'unsupported';
      }
      const Notifications = loadPush();
      // This build predates the dependency: it needs `expo prebuild`.
      if (!Notifications) {
        return 'needs-rebuild';
      }
      const { status } = await Notifications.getPermissionsAsync();
      // iOS asks once; `denied` is undone in Settings only.
      return String(status) === 'denied' ? 'denied' : null;
    },

    async subscribe(): Promise<SubscribeBody> {
      const Notifications = loadPush();
      if (!Notifications) {
        throw new Error('needs-rebuild');
      }

      const { status } = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      });
      if (String(status) !== 'granted') {
        throw new Error('denied');
      }

      await registerCategories(translate);
      await registerAndroidChannels(translate);

      // Only now can a simulator fail: it has shown the dialog, but may have no
      // APNs/FCM registration behind it.
      let token: Awaited<ReturnType<typeof Notifications.getDevicePushTokenAsync>>;
      try {
        token = await Notifications.getDevicePushTokenAsync();
      } catch (e) {
        throw new Error(Device.isDevice ? 'unsupported' : 'simulator', { cause: e });
      }
      const transport = transportFor(token.type);
      if (!transport) {
        throw new Error('unsupported');
      }

      // A server has no Apple or Google credential to spend the raw token, so it gets a grant.
      return {
        transport: 'relay',
        endpoint: await grantFor(transport, String(token.data)),
        device: deviceLabel(),
      };
    },

    // `disablePush` names this exact string to the server, so it must not mint a new one.
    async endpoint() {
      return storedGrant();
    },

    // `disablePush` reads `endpoint()` first, so the grant is still on file.
    async unsubscribe() {
      await forgetGrant();
    },

    sealing: pushSealing,
  };
}

export const nativePush = createNativePush(DEFAULT_TRANSLATE);
