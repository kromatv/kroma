const url = 'https://kroma.tv';
const repo = 'https://github.com/kromatv/kroma';

/**
 * The facts every KROMA web property repeats. Language-invariant only:
 * translated copy stays in each site's own catalogue.
 */
export const site = {
  name: 'KROMA',
  domain: 'kroma.tv',
  url,
  repo,
  modulesRepo: 'https://github.com/kromatv/modules',
  demoUrl: 'https://demo.kroma.tv',
  uiUrl: 'https://ui.kroma.tv',
  modulesUrl: 'https://modules.kroma.tv',
  packagesUrl: 'https://packages.kroma.tv',
  statsUrl: 'https://stats.kroma.tv',
  statusUrl: 'https://status.kroma.tv',
  linguaUrl: 'https://lingua.kroma.tv',
  openUrl: 'https://open.kroma.tv',
  plusUrl: 'https://plus.kroma.tv',
  license: 'AGPL-3.0',
  funding: {
    github: 'https://github.com/sponsors/kromatv',
    kofi: 'https://ko-fi.com/kromatv',
  },
  email: {
    support: 'support@kroma.tv',
    privacy: 'privacy@kroma.tv',
  },
  links: {
    download: `${url}/download`,
    blog: `${url}/blog`,
    privacy: `${url}/privacy`,
    stats: `${url}/stats`,
    support: `${url}/support`,
    sponsor: `${url}/sponsor`,
    releases: `${repo}/releases`,
    issues: `${repo}/issues`,
    license: `${repo}/blob/main/LICENSE`,
    installGuide: `${url}/docs`,
    contributing: `${repo}/blob/main/CONTRIBUTING.md`,
  },
} as const;
