import { Family, type TemplateBundle, type WidgetTemplate } from '../src/template/schema.ts';
import { widgetTypeName } from './widget-type-name.ts';

const SOURCE_LOCALE = 'en';
const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:[-_][A-Za-z0-9]{2,8})*$/;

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

/** `KromaWidgetsBundle.swift`, the extension's entry point: one widget per kind,
 * then the Live Activities. */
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
    `@main\nstruct KromaWidgetsBundle: WidgetBundle {\n  var body: some Widget {\n${members.join('\n')}\n    KromaActivityWidget()\n  }\n}\n`,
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
