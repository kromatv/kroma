import { describe, expect, it } from 'vitest';
import { extensionIdentity, extensionInfoPlist } from './extension-info-plist.ts';

const KROMA = { version: '0.1.3', build: '42', displayName: 'KROMA' };
const WIDGETS = { identifier: 'com.apple.widgetkit-extension' };

describe('extensionInfoPlist', () => {
  it('declares the extension point with the app version pair', () => {
    const plist = extensionInfoPlist(KROMA, WIDGETS);

    expect(plist).toContain(
      '<key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string>',
    );
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>0.1.3</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>42</string>');
  });

  it('names no principal class when the point needs none', () => {
    expect(extensionInfoPlist(KROMA, WIDGETS)).not.toContain('NSExtensionPrincipalClass');
  });

  it('names the class iOS loads for a point that asks for one', () => {
    const plist = extensionInfoPlist(KROMA, {
      identifier: 'com.apple.usernotifications.service',
      principalClass: '$(PRODUCT_MODULE_NAME).NotificationService',
    });

    expect(plist).toContain(
      '<key>NSExtensionPrincipalClass</key><string>$(PRODUCT_MODULE_NAME).NotificationService</string>',
    );
  });

  it('says what a point asks the extension to say of itself', () => {
    const plist = extensionInfoPlist(KROMA, {
      identifier: 'com.apple.quicklook.thumbnail',
      attributes: { QLSupportedContentTypes: ['tv.kroma.kmov'], QLThumbnailMinimumDimension: 0 },
    });

    expect(plist).toContain(
      '<key>NSExtensionAttributes</key><dict><key>QLSupportedContentTypes</key><array><string>tv.kroma.kmov</string></array><key>QLThumbnailMinimumDimension</key><integer>0</integer></dict>',
    );
  });

  it('says nothing of itself to a point that asks nothing', () => {
    expect(extensionInfoPlist(KROMA, WIDGETS)).not.toContain('NSExtensionAttributes');
  });

  it('lets the extension load images from a plain-http server', () => {
    expect(extensionInfoPlist(KROMA, WIDGETS)).toContain(
      '<key>NSAllowsArbitraryLoads</key><true/>',
    );
  });

  it('escapes a display name for XML', () => {
    const plist = extensionInfoPlist({ ...KROMA, displayName: 'A & <B>' }, WIDGETS);

    expect(plist).toContain('<string>A &amp; &lt;B&gt;</string>');
  });
});

describe('extensionIdentity', () => {
  it('repeats the app name and version pair', () => {
    const identity = extensionIdentity({
      name: 'KROMA',
      version: '1.2.3',
      ios: { buildNumber: '42' },
    });

    expect(identity).toEqual({ version: '1.2.3', build: '42', displayName: 'KROMA' });
  });

  it('starts at a first version when the config names none', () => {
    expect(extensionIdentity({ name: 'KROMA' })).toEqual({
      version: '1.0.0',
      build: '1',
      displayName: 'KROMA',
    });
  });
});
