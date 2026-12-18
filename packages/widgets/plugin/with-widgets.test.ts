import type { ExportedConfig } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import { withWidgets } from './with-widgets.ts';

function app(): ExportedConfig {
  return {
    name: 'KROMA',
    slug: 'kroma',
    ios: { bundleIdentifier: 'tv.kroma.app' },
    android: { package: 'tv.kroma.app' },
  };
}

describe('withWidgets', () => {
  it('adds widgets to both platforms by default', () => {
    const config: ExportedConfig = withWidgets(app(), { entry: 'widgets.ts' });

    expect(Object.keys(config.mods ?? {}).sort()).toEqual(['android', 'ios']);
  });

  it('leaves out a platform the app does not name', () => {
    const config: ExportedConfig = withWidgets(app(), {
      entry: 'widgets.ts',
      platforms: ['android'],
    });

    expect(Object.keys(config.mods ?? {})).toEqual(['android']);
  });
});
