import { z } from 'zod';

const PLIST_HEADER = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">`;

/** The property list file whose root is `dict`. */
export const plistFile = (dict: string) => [PLIST_HEADER, dict, '</plist>', ''].join('\n');

const Identity = z.object({
  version: z.string().default('1.0.0'),
  build: z.string().default('1'),
  displayName: z.string(),
});

/** What an app extension's Info.plist carries from the app's config. */
export type ExtensionIdentity = z.infer<typeof Identity>;

/** The part of an Expo config an extension's identity is read from. */
export type IdentitySource = { name: string; version?: string; ios?: { buildNumber?: string } };

/** The app's display name and version pair, a first version where the config
 * names none, as the Info.plist of each of its extensions must repeat them. */
export function extensionIdentity(config: IdentitySource): ExtensionIdentity {
  return Identity.parse({
    version: config.version,
    build: config.ios?.buildNumber,
    displayName: config.name,
  });
}

/** The extension point an app extension plugs into, the class iOS loads for one
 * that names it in the plist rather than in a storyboard, and what the point asks
 * the extension to say of itself (`NSExtensionAttributes`). */
export type ExtensionPoint = {
  identifier: string;
  principalClass?: string;
  attributes?: Readonly<Record<string, readonly string[] | number>>;
};

function xml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const text = (value: string) => `<string>${xml(value)}</string>`;

function attribute([key, value]: [string, readonly string[] | number]): string {
  const said =
    typeof value === 'number'
      ? `<integer>${value}</integer>`
      : `<array>${value.map(text).join('')}</array>`;
  return `<key>${key}</key>${said}`;
}

const optional = (key: string, said?: string) => (said ? `\n    <key>${key}</key>${said}` : '');

function details({ principalClass, attributes }: ExtensionPoint): string {
  const listed = attributes && Object.entries(attributes).map(attribute).join('');
  return [
    optional('NSExtensionPrincipalClass', principalClass && text(principalClass)),
    optional('NSExtensionAttributes', listed && `<dict>${listed}</dict>`),
  ].join('');
}

/** An app extension's Info.plist. It repeats the app's version pair, which App
 * Store validation requires, and its ATS exception, because the artwork comes
 * from a plain-http server on the local network. */
export function extensionInfoPlist(identity: ExtensionIdentity, point: ExtensionPoint): string {
  return plistFile(`<dict>
  <key>CFBundleDevelopmentRegion</key><string>en</string>
  <key>CFBundleDisplayName</key><string>${xml(identity.displayName)}</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>XPC!</string>
  <key>CFBundleShortVersionString</key><string>${xml(identity.version)}</string>
  <key>CFBundleVersion</key><string>${xml(identity.build)}</string>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key><true/>
    <key>NSAllowsLocalNetworking</key><true/>
  </dict>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key><string>${xml(point.identifier)}</string>${details(point)}
  </dict>
</dict>`);
}
