import { vi } from 'vitest';
import type * as Loaders from '#site/lib/loaders';
import type {
  ContributionsView,
  HomeView,
  IndexedProject,
  LocaleView,
  MessageHit,
  NamespaceView,
  ProjectView,
  SetupView,
  SiteView,
} from '#site/lib/views';
import { ada, siteOf } from '#site/lib/views.fixture';

export const getSite = vi.fn<() => Promise<SiteView>>();
export const getHome = vi.fn<() => Promise<HomeView>>();
export const getSetup = vi.fn<() => Promise<SetupView>>();
export const getContributions = vi.fn<() => Promise<ContributionsView>>();
export const getProject = vi.fn<(typeof Loaders)['getProject']>();
export const getLocale = vi.fn<(typeof Loaders)['getLocale']>();
export const getNamespace = vi.fn<(typeof Loaders)['getNamespace']>();
export const getProjectIndex = vi.fn<() => Promise<IndexedProject[]>>();
export const findMessages = vi.fn<(typeof Loaders)['findMessages']>();

/** What the server holds for each page; a page left out is one it does not know. */
export interface Served {
  site?: SiteView;
  home?: HomeView;
  setup?: SetupView;
  contributions?: ContributionsView;
  project?: ProjectView;
  locale?: LocaleView;
  namespace?: NamespaceView;
  index?: IndexedProject[];
  hits?: MessageHit[];
}

function serveOwnPages({ home, setup, contributions }: Served): void {
  getHome.mockResolvedValue(home ?? { viewer: ada, projects: [] });
  getSetup.mockResolvedValue(
    setup ?? { viewer: ada, origin: 'https://lingua.test', signIn: true, repositories: [] },
  );
  getContributions.mockResolvedValue(contributions ?? { viewer: ada, contributions: [] });
}

/** Has the page loaders answer with `served`. */
export function serve(served: Served): void {
  getSite.mockResolvedValue(served.site ?? siteOf());
  serveOwnPages(served);
  getProject.mockResolvedValue(served.project ?? null);
  getLocale.mockResolvedValue(served.locale ?? null);
  getNamespace.mockResolvedValue(served.namespace ?? null);
  getProjectIndex.mockResolvedValue(served.index ?? []);
  findMessages.mockResolvedValue(served.hits ?? []);
}
