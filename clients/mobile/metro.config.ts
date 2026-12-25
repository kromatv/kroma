// Metro for the mobile client. Everything is shared with the native TV client:
// see clients/expo-build/metro-workspace.ts for what it does and why.

import path from 'node:path';
import { withKromies } from '../expo-build/kromies-metro.ts';
import { expoWorkspaceConfig } from '../expo-build/metro-workspace.ts';

const config = expoWorkspaceConfig(import.meta.dirname);

export default withKromies(config, path.resolve(import.meta.dirname, '../..'));
