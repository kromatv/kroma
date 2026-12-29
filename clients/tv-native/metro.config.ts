// Metro for the native TV client. Everything shared with the mobile client lives
// in the workspace factory; what is local is the `#tv/*` subpath alias that
// @kromatv/tv uses internally (it mirrors tsconfig.base paths).

import path from 'node:path';
import { expoWorkspaceConfig } from '../expo-build/metro-workspace.ts';
import { CONSOLE_WORDS } from './src/lib/console-words.ts';

const config = expoWorkspaceConfig(
  import.meta.dirname,
  {
    '#tv/shared/playback/vlc-plane': path.resolve(import.meta.dirname, 'src/lib/vlc-plane.ts'),
    '#tv/shared/device/client-hardware': path.resolve(import.meta.dirname, 'src/hardware.ts'),
    '#tv/shared/device/client-build': path.resolve(import.meta.dirname, 'src/build-info.ts'),
    '#tv': path.resolve(import.meta.dirname, '../../packages/tv/src'),
  },
  { directImports: true },
);

config.resolver.blockList = [config.resolver.blockList ?? [], CONSOLE_WORDS].flat();

config.transformer.getTransformOptions = () =>
  Promise.resolve({
    transform: {
      experimentalImportSupport: true,
      inlineRequires: true,
      unstable_memoizeInlineRequires: true,
    },
  });

export default config;
