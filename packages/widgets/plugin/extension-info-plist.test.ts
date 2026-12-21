import { describe, expect, it } from 'vitest';
import { extensionInfoPlist } from './extension-info-plist.ts';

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
