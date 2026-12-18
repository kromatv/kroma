import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AndroidConfig, ExportedConfig } from 'expo/config-plugins';
import { afterEach, describe, expect, it } from 'vitest';
import { TemplateBundle } from '../src/template/schema.ts';
import { withAndroidWidgets } from './android.ts';
import type { WidgetsPluginOptions } from './compile.ts';

type Manifest = AndroidConfig.Manifest.AndroidManifest;
type Receiver = NonNullable<AndroidConfig.Manifest.ManifestApplication['receiver']>[number];

const PACKAGE = fileURLToPath(new URL('..', import.meta.url));
const MAIN = join('android', 'app', 'src', 'main');
const RECEIVERS = join(MAIN, 'java', 'tv', 'kroma', 'app', 'widgets');
const roots: string[] = [];

function manifestWith(receiver: Receiver[] = []): Manifest {
  return {
    manifest: {
      $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
      queries: [],
      application: [{ $: { 'android:name': '.MainApplication' }, receiver }],
    },
  };
}

function receivers(manifest: Manifest): Receiver[] {
  return manifest.manifest.application?.[0]?.receiver ?? [];
}

function widget(
  kind: string,
  families: string,
  name = `{ en: 'Next up', fr: 'A suivre' }`,
): string {
  const parts = families
    .split(',')
    .map((family) => `${family}: { render: () => Widget.Mark({ size: 20 }) }`);
  return `defineWidget({ kind: '${kind}', gallery: { name: ${name}, description: ${name} }, families: { ${parts.join(', ')} } })`;
}

function entry(root: string, widgets: string[]): void {
  const source = `import { defineWidget, Widget } from '@kromatv/widgets';\nexport const widgets = [${widgets.join(',\n')}];\n`;
  writeFileSync(join(root, 'widgets.ts'), source);
}

function app(widgets: string[]): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-widgets-'));
  roots.push(root);
  writeFileSync(join(root, 'package.json'), '{ "name": "app", "private": true }');
  mkdirSync(join(root, 'node_modules', '@kromatv'), { recursive: true });
  symlinkSync(PACKAGE, join(root, 'node_modules', '@kromatv', 'widgets'));
  entry(root, widgets);
  return root;
}

function androidMods(config: ExportedConfig) {
  const dangerous = config.mods?.android?.dangerous;
  const withManifest = config.mods?.android?.manifest;
  if (!dangerous || !withManifest) {
    throw new Error('the Android mods were not registered');
  }
  return { dangerous, withManifest };
}

async function prebuild(
  root: string,
  manifest = manifestWith(),
  options: WidgetsPluginOptions = { entry: 'widgets.ts' },
): Promise<Manifest> {
  const config: ExportedConfig = withAndroidWidgets(
    { name: 'KROMA', slug: 'kroma', android: { package: 'tv.kroma.app' } },
    options,
  );
  const modRequest = {
    projectRoot: root,
    platformProjectRoot: join(root, 'android'),
    platform: 'android' as const,
    modName: 'manifest',
    introspect: false,
    ignoreExistingNativeFiles: false,
  };
  const { dangerous, withManifest } = androidMods(config);
  await dangerous({ ...config, modRawConfig: config, modRequest, modResults: null });
  const result = await withManifest({
    ...config,
    modRawConfig: config,
    modRequest,
    modResults: manifest,
  });
  return result.modResults;
}

function read(root: string, ...path: string[]): string {
  return readFileSync(join(root, MAIN, ...path), 'utf8');
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('the Android widgets Expo plugin', () => {
  it('writes the compiled templates where the widget reads them', async () => {
    const root = app([widget('next-up', 'small')]);

    await prebuild(root);

    const bundle = TemplateBundle.parse(JSON.parse(read(root, 'assets', 'widget-templates.json')));
    expect(bundle.widgets.map((compiled) => compiled.kind)).toEqual(['next-up']);
  });

  it('copies the mark into the drawable the widget draws it from', async () => {
    const root = app([widget('next-up', 'small')]);
    writeFileSync(join(root, 'mark.png'), 'png bytes');

    await prebuild(root, manifestWith(), { entry: 'widgets.ts', mark: 'mark.png' });

    expect(read(root, 'res', 'drawable-nodpi', 'kroma_widget_mark.png')).toBe('png bytes');
  });

  it('declares one receiver subclass per kind in the app package', async () => {
    const root = app([widget('next-up', 'small')]);

    await prebuild(root);

    expect(readFileSync(join(root, RECEIVERS, 'NextUpWidgetReceiver.kt'), 'utf8')).toBe(
      'package tv.kroma.app.widgets\n\nimport expo.modules.kromawidgets.KromaWidgetReceiver\n\nclass NextUpWidgetReceiver : KromaWidgetReceiver("next-up")\n',
    );
  });

  it('registers each receiver with its update action and provider', async () => {
    const root = app([widget('next-up', 'small')]);

    const manifest = await prebuild(root);

    expect(receivers(manifest)).toEqual([
      {
        $: {
          'android:name': 'tv.kroma.app.widgets.NextUpWidgetReceiver',
          'android:exported': 'false',
          'android:label': '@string/kroma_widget_next_up_name',
        },
        'intent-filter': [
          { action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] },
        ],
        'meta-data': [
          {
            $: {
              'android:name': 'android.appwidget.provider',
              'android:resource': '@xml/kroma_widget_next_up',
            },
          },
        ],
      },
    ]);
  });

  it('sizes a provider from the smallest family it offers and lets it grow to the others', async () => {
    const root = app([widget('next-up', 'medium,large')]);

    await prebuild(root);

    const provider = read(root, 'res', 'xml', 'kroma_widget_next_up.xml');
    expect(provider).toContain('android:minWidth="276dp"');
    expect(provider).toContain('android:minHeight="117dp"');
    expect(provider).toContain('android:targetCellWidth="4"');
    expect(provider).toContain('android:targetCellHeight="2"');
    expect(provider).toContain('android:resizeMode="horizontal|vertical"');
    expect(provider).toContain('android:initialLayout="@layout/glance_default_loading_layout"');
  });

  it('does not resize a provider that offers one family', async () => {
    const root = app([widget('next-up', 'large')]);

    await prebuild(root);

    expect(read(root, 'res', 'xml', 'kroma_widget_next_up.xml')).toContain(
      'android:resizeMode="none"',
    );
  });

  it('writes the gallery strings per locale with English as the default', async () => {
    const root = app([
      widget('next-up', 'small', `{ en: "Tom's & Jerry's", fr: 'A suivre', 'pt-BR': 'Proximo' }`),
    ]);

    await prebuild(root);

    expect(read(root, 'res', 'values', 'kroma_widgets.xml')).toContain(
      '<string name="kroma_widget_next_up_name">Tom\\\'s &amp; Jerry\\\'s</string>',
    );
    expect(read(root, 'res', 'values-fr', 'kroma_widgets.xml')).toContain(
      '<string name="kroma_widget_next_up_description">A suivre</string>',
    );
    expect(read(root, 'res', 'values-pt-rBR', 'kroma_widgets.xml')).toContain('>Proximo</string>');
  });

  it('skips a widget that offers no Android family', async () => {
    const root = app([widget('lock', 'inline')]);

    const manifest = await prebuild(root);

    expect(receivers(manifest)).toEqual([]);
    expect(existsSync(join(root, MAIN, 'res', 'xml', 'kroma_widget_lock.xml'))).toBe(false);
  });

  it('replaces what an earlier prebuild generated instead of adding to it', async () => {
    const root = app([widget('next-up', 'small'), widget('recent', 'medium')]);
    const first = await prebuild(root);
    entry(root, [widget('recent', 'medium')]);

    const manifest = await prebuild(root, first);

    expect(receivers(manifest).map((receiver) => receiver.$['android:name'])).toEqual([
      'tv.kroma.app.widgets.RecentWidgetReceiver',
    ]);
    expect(readdirSync(join(root, RECEIVERS))).toEqual(['RecentWidgetReceiver.kt']);
    expect(readdirSync(join(root, MAIN, 'res', 'xml'))).toEqual(['kroma_widget_recent.xml']);
  });

  it('keeps the receivers the app declared itself', async () => {
    const root = app([widget('next-up', 'small')]);
    const own = { $: { 'android:name': 'tv.kroma.app.PushReceiver' } };

    const manifest = await prebuild(root, manifestWith([own]));

    expect(receivers(manifest)[0]).toBe(own);
  });
});
