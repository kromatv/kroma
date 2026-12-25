// One bar for all of browse, drawn by the outlet, so the lens travels between sections.

import type { TvChrome } from '#tv/shared/navigation/router';
import { useNav } from '#tv/shared/navigation/router';
import { type NavKey, TvTopNav } from '#tv/features/catalog/home/top-nav.component';

// These routes share one focus scope: only screens with the same chrome.
const ROUTES = ['home', 'grid', 'genres', 'genre', 'person', 'movie', 'show', 'discover'] as const;

// A title, a person or a genre lights nothing: it is not a section.
function activeSection(route: ReturnType<typeof useNav>['route']): NavKey | undefined {
  if (route.name === 'home') {
    return 'home';
  }
  if (route.name === 'genres') {
    return 'genres';
  }
  if (route.name === 'grid') {
    return route.params.kind;
  }
  return undefined;
}

const OWN_GROUND: ReadonlySet<string> = new Set(['grid', 'genre', 'genres', 'person']);

function BrowseChrome() {
  const { route } = useNav();
  return <TvTopNav active={activeSection(route)} scrim={!OWN_GROUND.has(route.name)} />;
}

export const BROWSE_CHROME: TvChrome = { routes: ROUTES, render: BrowseChrome };
