// The only module that loads the icons, so it decides what ships: a build replaces it with the
// names the source mentions (packages/ui/bundler).

import * as Tabler from '@tabler/icons-react-native';

export const FALLBACK = Tabler.IconHelpCircle;

export * as EXPORTS from '@tabler/icons-react-native';
