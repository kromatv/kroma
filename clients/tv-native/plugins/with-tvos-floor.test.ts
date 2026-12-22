import type { ExportedConfig } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import { withTvosFloor } from './with-tvos-floor';

const app = (plugins: ExportedConfig['plugins']): ExportedConfig => ({
  name: 'KROMA',
  slug: 'kroma-tv',
  plugins,
});

async function podfileProperties(config: ExportedConfig) {
  const withFloor: ExportedConfig = withTvosFloor(config);
  const set = withFloor.mods?.ios?.podfileProperties;
  const prebuilt = await set?.({
    ...withFloor,
    modRawConfig: withFloor,
    modRequest: {
      projectRoot: '/',
      platformProjectRoot: '/ios',
      platform: 'ios',
      modName: 'podfileProperties',
      introspect: false,
      ignoreExistingNativeFiles: false,
    },
    modResults: { newArchEnabled: 'true' },
  });
  return prebuilt?.modResults;
}

describe('withTvosFloor', () => {
  it('gives the pods the tvOS the television plugin gives the project', async () => {
    const config = app([
      'expo-video',
      ['@kromatv/react-native-tv', { tvos: { tvosDeploymentTarget: '17.0' } }],
    ]);

    const properties = await podfileProperties(config);

    expect(properties).toEqual({ newArchEnabled: 'true', 'ios.deploymentTarget': '17.0' });
  });

  it('stops a prebuild that names none', () => {
    expect(() => withTvosFloor(app(['@kromatv/react-native-tv']))).toThrow(/tvosDeploymentTarget/);
  });
});
