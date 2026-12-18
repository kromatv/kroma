import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ConfigPlugin } from 'expo/config-plugins';
import { AndroidConfig, withAndroidManifest, withDangerousMod } from 'expo/config-plugins';
import type { Family, Gallery, TemplateBundle } from '../src/template/schema.ts';
import { compileTemplates, type WidgetsPluginOptions } from './compile.ts';

type Cells = { columns: number; rows: number };
type Receiver = NonNullable<AndroidConfig.Manifest.ManifestApplication['receiver']>[number];
type WidgetReceiver = Receiver & {
  $: Receiver['$'] & { 'android:label': string };
  'meta-data': AndroidConfig.Manifest.ManifestMetaData[];
};
type AndroidWidget = {
  kind: string;
  resource: string;
  receiver: string;
  cells: [Cells, ...Cells[]];
  gallery: Gallery;
};

const ANDROID_CELLS = new Map<Family, Cells>([
  ['small', { columns: 2, rows: 2 }],
  ['medium', { columns: 4, rows: 2 }],
  ['large', { columns: 4, rows: 4 }],
]);
const CELL_WIDTH_DP = 73;
const CELL_WIDTH_INSET_DP = 16;
const CELL_HEIGHT_DP = 66;
const CELL_HEIGHT_INSET_DP = 15;

const MAIN = join('app', 'src', 'main');
const ASSET = join(MAIN, 'assets', 'widget-templates.json');
const RESOURCE_PREFIX = 'kroma_widget_';
const PROVIDER_FILE = /^kroma_widget_[a-z0-9_]+\.xml$/;
const RECEIVER_FILE = /WidgetReceiver\.kt$/;
const STRINGS_FILE = 'kroma_widgets.xml';
const MARK_FILE = join('drawable-nodpi', 'kroma_widget_mark.png');
const XML_HEADER = '<?xml version="1.0" encoding="utf-8"?>\n';
const UPDATE_ACTION = 'android.appwidget.action.APPWIDGET_UPDATE';

function pascal(kind: string): string {
  return kind
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function androidWidgets(bundle: TemplateBundle): AndroidWidget[] {
  return bundle.widgets.flatMap(({ kind, gallery, families }) => {
    const offered = [...ANDROID_CELLS]
      .filter(([family]) => families[family])
      .map(([, cells]) => cells);
    const [smallest, ...larger] = offered;
    if (!smallest) {
      return [];
    }
    const resource = RESOURCE_PREFIX + kind.replaceAll('-', '_');
    return [
      {
        kind,
        resource,
        receiver: `${pascal(kind)}WidgetReceiver`,
        cells: [smallest, ...larger],
        gallery,
      },
    ];
  });
}

function receiverSource(pkg: string, widget: AndroidWidget): string {
  const declaration = `class ${widget.receiver} : KromaWidgetReceiver("${widget.kind}")`;
  return `package ${pkg}\n\nimport expo.modules.kromawidgets.KromaWidgetReceiver\n\n${declaration}\n`;
}

function providerXml(widget: AndroidWidget): string {
  const [smallest] = widget.cells;
  const width = `${CELL_WIDTH_DP * smallest.columns - CELL_WIDTH_INSET_DP}dp`;
  const height = `${CELL_HEIGHT_DP * smallest.rows - CELL_HEIGHT_INSET_DP}dp`;
  const attributes = {
    minWidth: width,
    minHeight: height,
    minResizeWidth: width,
    minResizeHeight: height,
    targetCellWidth: String(smallest.columns),
    targetCellHeight: String(smallest.rows),
    resizeMode: widget.cells.length > 1 ? 'horizontal|vertical' : 'none',
    widgetCategory: 'home_screen',
    updatePeriodMillis: '0',
    description: `@string/${widget.resource}_description`,
    initialLayout: '@layout/glance_default_loading_layout',
  };
  const lines = Object.entries(attributes).map(([name, value]) => `    android:${name}="${value}"`);
  return `${XML_HEADER}<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"\n${lines.join('\n')} />\n`;
}

function localeFolder(locale: string): string {
  const [language = '', ...rest] = locale.split(/[-_]/);
  const [region] = rest;
  if (region === undefined) {
    return language === 'en' ? 'values' : `values-${language.toLowerCase()}`;
  }
  if (rest.length === 1 && /^[A-Za-z]{2}$/.test(region)) {
    return `values-${language.toLowerCase()}-r${region.toUpperCase()}`;
  }
  return `values-b+${[language, ...rest].join('+')}`;
}

function folderOf(folders: Map<string, Map<string, string>>, folder: string): Map<string, string> {
  const known = folders.get(folder);
  if (known) {
    return known;
  }
  const created = new Map<string, string>();
  folders.set(folder, created);
  return created;
}

function addLocalized(
  folders: Map<string, Map<string, string>>,
  name: string,
  texts: Record<string, string>,
): void {
  folderOf(folders, 'values').set(name, texts.en ?? Object.values(texts)[0] ?? '');
  for (const [locale, text] of Object.entries(texts)) {
    if (locale !== 'en') {
      folderOf(folders, localeFolder(locale)).set(name, text);
    }
  }
}

function galleryStrings(widgets: AndroidWidget[]): Map<string, Map<string, string>> {
  const folders = new Map<string, Map<string, string>>();
  for (const { resource, gallery } of widgets) {
    addLocalized(folders, `${resource}_name`, gallery.name);
    addLocalized(folders, `${resource}_description`, gallery.description);
  }
  return folders;
}

function androidString(text: string): string {
  return text
    .replaceAll('\\', String.raw`\\`)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", String.raw`\'`)
    .replaceAll('"', String.raw`\"`)
    .replaceAll('\n', String.raw`\n`)
    .replace(/^([@?])/, String.raw`\$1`);
}

function stringsXml(strings: Map<string, string>): string {
  const lines = [...strings].map(
    ([name, text]) => `  <string name="${name}">${androidString(text)}</string>`,
  );
  return `${XML_HEADER}<resources>\n${lines.join('\n')}\n</resources>\n`;
}

function listing(folder: string): string[] {
  return existsSync(folder) ? readdirSync(folder) : [];
}

function removeMatching(folder: string, pattern: RegExp): void {
  for (const name of listing(folder).filter((entry) => pattern.test(entry))) {
    rmSync(join(folder, name), { force: true });
  }
}

function write(path: string, contents: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function writeMark(res: string, mark: string | undefined): void {
  rmSync(join(res, MARK_FILE), { force: true });
  if (mark) {
    mkdirSync(dirname(join(res, MARK_FILE)), { recursive: true });
    copyFileSync(mark, join(res, MARK_FILE));
  }
}

function writeAndroidFiles(platformRoot: string, pkg: string, widgets: AndroidWidget[]): void {
  const res = join(platformRoot, MAIN, 'res');
  const sources = join(platformRoot, MAIN, 'java', ...pkg.split('.'));
  removeMatching(sources, RECEIVER_FILE);
  removeMatching(join(res, 'xml'), PROVIDER_FILE);
  for (const folder of listing(res).filter((entry) => entry.startsWith('values'))) {
    rmSync(join(res, folder, STRINGS_FILE), { force: true });
  }
  for (const widget of widgets) {
    write(join(sources, `${widget.receiver}.kt`), receiverSource(pkg, widget));
    write(join(res, 'xml', `${widget.resource}.xml`), providerXml(widget));
  }
  for (const [folder, strings] of galleryStrings(widgets)) {
    write(join(res, folder, STRINGS_FILE), stringsXml(strings));
  }
}

function receiverEntry(pkg: string, widget: AndroidWidget): WidgetReceiver {
  return {
    $: {
      'android:name': `${pkg}.${widget.receiver}`,
      'android:exported': 'false',
      'android:label': `@string/${widget.resource}_name`,
    },
    'intent-filter': [{ action: [{ $: { 'android:name': UPDATE_ACTION } }] }],
    'meta-data': [
      {
        $: {
          'android:name': 'android.appwidget.provider',
          'android:resource': `@xml/${widget.resource}`,
        },
      },
    ],
  };
}

function registerReceivers(
  manifest: AndroidConfig.Manifest.AndroidManifest,
  pkg: string,
  widgets: AndroidWidget[],
): void {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const kept = (application.receiver ?? []).filter(
    (receiver) => !receiver.$['android:name'].startsWith(`${pkg}.`),
  );
  application.receiver = [...kept, ...widgets.map((widget) => receiverEntry(pkg, widget))];
}

function widgetsPackage(applicationId: string | undefined): string {
  if (!applicationId) {
    throw new Error(
      '@kromatv/widgets: the Expo config has no android.package to declare the widget receivers in.',
    );
  }
  return `${applicationId}.widgets`;
}

function compiler(
  options: WidgetsPluginOptions,
): (projectRoot: string, platformRoot: string) => AndroidWidget[] {
  const compiled = new Map<string, AndroidWidget[]>();
  return (projectRoot, platformRoot) => {
    const out = join(platformRoot, ASSET);
    const known = compiled.get(out);
    if (known) {
      return known;
    }
    mkdirSync(dirname(out), { recursive: true });
    const widgets = androidWidgets(compileTemplates(projectRoot, options, out));
    compiled.set(out, widgets);
    return widgets;
  };
}

/** Compiles the app's widgets into `assets/widget-templates.json` and registers one Glance receiver
 * per kind that offers a small, medium or large family, in `<android.package>.widgets`. */
export const withAndroidWidgets: ConfigPlugin<WidgetsPluginOptions> = (config, options) => {
  const widgetsOf = compiler(options);
  const withFiles = withDangerousMod(config, [
    'android',
    (cfg) => {
      const { projectRoot, platformProjectRoot } = cfg.modRequest;
      writeAndroidFiles(
        platformProjectRoot,
        widgetsPackage(cfg.android?.package),
        widgetsOf(projectRoot, platformProjectRoot),
      );
      writeMark(
        join(platformProjectRoot, MAIN, 'res'),
        options.mark && join(projectRoot, options.mark),
      );
      return cfg;
    },
  ]);
  return withAndroidManifest(withFiles, (cfg) => {
    const { projectRoot, platformProjectRoot } = cfg.modRequest;
    registerReceivers(
      cfg.modResults,
      widgetsPackage(cfg.android?.package),
      widgetsOf(projectRoot, platformProjectRoot),
    );
    return cfg;
  });
};
