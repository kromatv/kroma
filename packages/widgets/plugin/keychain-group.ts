import type { ConfigPlugin } from 'expo/config-plugins';
import { withEntitlementsPlist } from 'expo/config-plugins';
import { z } from 'zod';
import { plistFile } from './extension-info-plist.ts';

const GROUPS = 'keychain-access-groups';
const APP_GROUP = '$(AppIdentifierPrefix)$(PRODUCT_BUNDLE_IDENTIFIER)';

const entitled = (name: string) => `$(AppIdentifierPrefix)${name}`;

/** The app's `keychain-access-groups` with the group called `name` added last. The
 * first entry is where an item saved without a group lands, so the app's own group
 * stays first and its tokens never reach an extension. */
export function appKeychainGroups(groups: unknown, name: string): string[] {
  const held = z.array(z.string()).safeParse(groups).data ?? [];
  const others = held.filter((group) => group !== entitled(name));
  return [...new Set([...(others.length > 0 ? others : [APP_GROUP]), entitled(name)])];
}

/** Entitles the app to the keychain group called `name`, which
 * `SharedKeychain.swift` writes to on its side and reads on the extension's. */
export const withKeychainGroup: ConfigPlugin<string> = (config, name) =>
  withEntitlementsPlist(config, (cfg) => {
    cfg.modResults[GROUPS] = appKeychainGroups(cfg.modResults[GROUPS], name);
    return cfg;
  });

/** An extension's entitlements: the keychain group called `name` that it shares
 * with the app, and nothing else. */
export function extensionEntitlements(name: string): string {
  const shared = `<array><string>${entitled(name)}</string></array>`;
  return plistFile(`<dict>\n  <key>${GROUPS}</key>\n  ${shared}\n</dict>`);
}
