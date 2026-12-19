import { z } from 'zod';
import { Family, type TemplateBundle, type WidgetTemplate } from '../src/template/schema.ts';
import { widgetTypeName } from './widget-type-name.ts';

/** The keychain group the app writes widget data to and the extension reads it from. */
export const KEYCHAIN_GROUP = '$(AppIdentifierPrefix)tv.kroma.widgets';

const APP_KEYCHAIN_GROUP = '$(AppIdentifierPrefix)$(PRODUCT_BUNDLE_IDENTIFIER)';

/** The app's `keychain-access-groups` with the widget group added last. The first
 * entry is where an item saved without a group lands, so the app's own group stays
 * first and its tokens never reach the extension. */
export function appKeychainGroups(groups: unknown): string[] {
  const held = z.array(z.string()).safeParse(groups).data ?? [];
  const own = held.filter((group) => group !== KEYCHAIN_GROUP);
  return [...new Set([...(own.length > 0 ? own : [APP_KEYCHAIN_GROUP]), KEYCHAIN_GROUP])];
}

const SOURCE_LOCALE = 'en';
const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})*$/;

const plistHeader = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">`;

function widgetDeclaration(widget: WidgetTemplate): string {
  const families = Family.options
    .filter((family) => widget.families[family])
    .map((family) => `.${family}`);
  return `struct ${widgetTypeName(widget.kind)}: Widget {
  var body: some WidgetConfiguration {
    KromaWidget(
      kind: "${widget.kind}",
      families: [${families.join(', ')}],
      name: "widget.${widget.kind}.name",
      description: "widget.${widget.kind}.description"
    ).configuration
  }
}
`;
}

/** `KromaWidgetsBundle.swift`, the extension's entry point: one widget per kind. */
export function widgetBundleSwift(bundle: TemplateBundle): string {
  if (!bundle.widgets.length) {
    throw new Error(
      'ios widgets: the bundle has no widget, and a widget extension must declare one',
    );
  }
  const members = bundle.widgets.map((widget) => `    ${widgetTypeName(widget.kind)}()`);
  return [
    'import SwiftUI\nimport WidgetKit\n',
    ...bundle.widgets.map(widgetDeclaration),
    `@main\nstruct KromaWidgetsBundle: WidgetBundle {\n  var body: some Widget {\n${members.join('\n')}\n  }\n}\n`,
  ].join('\n');
}

function galleryLocales(bundle: TemplateBundle): string[] {
  const locales = new Set(
    bundle.widgets.flatMap(({ gallery }) => [
      ...Object.keys(gallery.name),
      ...Object.keys(gallery.description),
    ]),
  );
  const invalid = [...locales].filter((locale) => !LANGUAGE_TAG.test(locale));
  if (invalid.length) {
    throw new Error(`ios widgets: gallery locales are not language tags: ${invalid.join(', ')}`);
  }
  return [...locales].sort((a, b) => a.localeCompare(b));
}

function inLocale(texts: Record<string, string>, locale: string): string {
  return texts[locale] ?? texts[SOURCE_LOCALE] ?? Object.values(texts)[0] ?? '';
}

function stringsLiteral(text: string): string {
  const escaped = text
    .replaceAll('\\', String.raw`\\`)
    .replaceAll('"', String.raw`\"`)
    .replaceAll('\n', String.raw`\n`);
  return `"${escaped}"`;
}

function stringsEntry(key: string, text: string): string {
  return `${stringsLiteral(key)} = ${stringsLiteral(text)};`;
}

function stringsFile(bundle: TemplateBundle, locale: string): string {
  const entries = bundle.widgets.flatMap(({ kind, gallery }) => [
    stringsEntry(`widget.${kind}.name`, inLocale(gallery.name, locale)),
    stringsEntry(`widget.${kind}.description`, inLocale(gallery.description, locale)),
  ]);
  return `${entries.join('\n')}\n`;
}

/** One `Localizable.strings` per locale the galleries are written in, by
 * locale. A locale missing a widget's text takes the English one, because iOS
 * shows a missing key as the key itself. */
export function localizableStrings(bundle: TemplateBundle): Record<string, string> {
  return Object.fromEntries(
    galleryLocales(bundle).map((locale) => [locale, stringsFile(bundle, locale)]),
  );
}

function xml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/** What the extension's Info.plist carries from the app's config. */
export type ExtensionIdentity = { version: string; build: string; displayName: string };

/** The extension's Info.plist. It repeats the app's version pair, which App
 * Store validation requires, and its ATS exception, because the artwork comes
 * from a plain-http server on the local network. */
export function extensionInfoPlist({ version, build, displayName }: ExtensionIdentity): string {
  return `${plistHeader}
<dict>
  <key>CFBundleDevelopmentRegion</key><string>${SOURCE_LOCALE}</string>
  <key>CFBundleDisplayName</key><string>${xml(displayName)}</string>
  <key>CFBundleExecutable</key><string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key><string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key><string>XPC!</string>
  <key>CFBundleShortVersionString</key><string>${xml(version)}</string>
  <key>CFBundleVersion</key><string>${xml(build)}</string>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key><true/>
    <key>NSAllowsLocalNetworking</key><true/>
  </dict>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>
`;
}

/** The extension's entitlements: the keychain group it shares with the app, and
 * nothing else. */
export function extensionEntitlements(): string {
  return `${plistHeader}
<dict>
  <key>keychain-access-groups</key>
  <array><string>${KEYCHAIN_GROUP}</string></array>
</dict>
</plist>
`;
}

const XCODE_INFO = { author: 'xcode', version: 1 };

/** The `Contents.json` at the root of an asset catalog. */
export function assetCatalogJson(): string {
  return `${JSON.stringify({ info: XCODE_INFO }, null, 2)}\n`;
}

/** The `Contents.json` of an image set holding one picture for every scale. */
export function imageSetJson(file: string): string {
  const images = [{ filename: file, idiom: 'universal' }];
  return `${JSON.stringify({ images, info: XCODE_INFO }, null, 2)}\n`;
}
