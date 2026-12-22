import type {
  Contribution,
  Language,
  LocaleSummary,
  LocaleView,
  NamespaceSummary,
  NamespaceView,
  ProjectSummary,
  ProjectView,
  RowView,
  SiteView,
  Viewer,
} from '#site/lib/views';

export const ada: Viewer = { login: 'ada', name: 'Ada Lovelace', avatarUrl: null };

export const french: Language = { tag: 'fr', name: 'French', nativeName: 'français' };

export const siteOf = (over: Partial<SiteView> = {}): SiteView => ({
  origin: 'https://lingua.test',
  signIn: true,
  viewer: ada,
  ...over,
});

export const projectOf = (over: Partial<ProjectSummary> = {}): ProjectSummary => ({
  id: 'acme/app',
  branch: 'main',
  source: { tag: 'en', name: 'English', nativeName: 'English' },
  locales: 2,
  syncedAt: null,
  error: null,
  sync: { kind: 'current' },
  ...over,
});

const NONE = { missing: 0, translated: 0, outdated: 0, unreviewed: 0 };

export const localeOf = (over: Partial<LocaleSummary> = {}): LocaleSummary => ({
  language: french,
  stage: 'beta',
  progress: { done: 1, total: 4 },
  states: { ...NONE, missing: 3, translated: 1 },
  isSource: false,
  started: false,
  ...over,
});

export const sectionOf = (
  file: string,
  over: Partial<NamespaceSummary> = {},
): NamespaceSummary => ({
  file,
  progress: { done: 4, total: 4 },
  states: { ...NONE, translated: 4 },
  drafts: 0,
  ...over,
});

export const projectViewOf = (over: Partial<ProjectView> = {}): ProjectView => ({
  viewer: ada,
  project: projectOf(),
  repoUrl: 'https://github.com/acme/app',
  locales: [localeOf()],
  ...over,
});

export const localeViewOf = (over: Partial<LocaleView> = {}): LocaleView => ({
  viewer: ada,
  project: projectOf(),
  locale: localeOf(),
  namespaces: [sectionOf('nav')],
  drafts: 0,
  proposed: 0,
  proposal: null,
  ...over,
});

export const rowOf = (key: string, over: Partial<RowView> = {}): RowView => ({
  key,
  source: 'Save',
  references: [],
  current: null,
  draft: null,
  proposed: false,
  plural: null,
  issues: [],
  state: 'missing',
  notes: [],
  confirmed: false,
  ...over,
});

export const namespaceViewOf = (over: Partial<NamespaceView> = {}): NamespaceView => ({
  viewer: ada,
  project: projectOf(),
  locale: localeOf(),
  file: 'nav',
  rows: [rowOf('nav.save')],
  drafts: 0,
  proposed: 0,
  proposal: null,
  ...over,
});

export const contributionOf = (over: Partial<Contribution> = {}): Contribution => ({
  project: 'acme/app',
  language: french,
  started: false,
  drafts: 0,
  proposed: 0,
  proposal: null,
  files: [],
  ...over,
});
