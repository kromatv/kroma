import { describe, expect, it } from 'vitest';
import { appKeychainGroups, extensionEntitlements } from './keychain-group.ts';

const SHARED = 'tv.kroma.push';

describe('appKeychainGroups', () => {
  it('adds the shared group after the groups the app has', () => {
    expect(appKeychainGroups(['$(AppIdentifierPrefix)tv.kroma.app'], SHARED)).toEqual([
      '$(AppIdentifierPrefix)tv.kroma.app',
      '$(AppIdentifierPrefix)tv.kroma.push',
    ]);
  });

  it('starts with the app group when the app holds none', () => {
    expect(appKeychainGroups(undefined, SHARED)).toEqual([
      '$(AppIdentifierPrefix)$(PRODUCT_BUNDLE_IDENTIFIER)',
      '$(AppIdentifierPrefix)tv.kroma.push',
    ]);
  });

  it('never leaves the shared group first', () => {
    expect(appKeychainGroups(['$(AppIdentifierPrefix)tv.kroma.push'], SHARED)).toEqual([
      '$(AppIdentifierPrefix)$(PRODUCT_BUNDLE_IDENTIFIER)',
      '$(AppIdentifierPrefix)tv.kroma.push',
    ]);
  });
});

describe('extensionEntitlements', () => {
  it('entitles the extension to the keychain group the app writes to', () => {
    expect(extensionEntitlements(SHARED)).toContain(
      '<array><string>$(AppIdentifierPrefix)tv.kroma.push</string></array>',
    );
  });
});
