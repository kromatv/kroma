import type { Plugin } from 'vite';

const ANIMATED = /\/react-native-web\/dist\/vendor\/react-native\/Animated\/Animated\.js$/;
const LIST_IMPORT = /^import (FlatList|SectionList) from ('[^']+');$/gm;

/** Loads `Animated.FlatList` and `Animated.SectionList` when a screen first draws one. As
 *  react-native-web writes it, anything that animates brings the whole of its virtual lists.
 *  Build only. */
export function animatedLists(): Plugin {
  return {
    name: 'kroma:animated-lists',
    apply: 'build',
    transform: {
      filter: { id: ANIMATED },
      handler(code) {
        if (code.match(LIST_IMPORT)?.length !== 2) {
          this.error("react-native-web's Animated no longer imports its two lists: look again.");
        }
        const lazy = code.replace(LIST_IMPORT, 'const $1 = lazy(() => import($2));');
        return { code: `import { lazy } from 'react';\n${lazy}`, map: null };
      },
    },
  };
}
