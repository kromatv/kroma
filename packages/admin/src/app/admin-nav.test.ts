import type { Permission } from '@kromatv/client/accounts';
import type { ModuleNav } from '@kromatv/module-sdk';
import { describe, expect, it } from 'vitest';
import { ADMIN_HOME, adminNavSections, NAV_GROUPS } from '#admin/app/admin-nav';

const modulePage = (to: string, section?: string): ModuleNav => ({
  moduleId: 'tv.kroma.torrents',
  to,
  label: to,
  ...(section === undefined ? {} : { section }),
});

const anyAdmin = () => true;
const readOnly = (cap: Permission | null) => cap === null;

const labels = (moduleNav: readonly ModuleNav[], allowed: (cap: Permission | null) => boolean) =>
  adminNavSections(moduleNav, allowed).sections.map((section) => section.labelKey);

describe('the console navigation', () => {
  it('names a section for every group that has something in it', () => {
    expect(labels([], anyAdmin)).toEqual([
      'admin.groupManagement',
      'admin.groupMedia',
      'admin.groupSystem',
      'admin.groupMaintenance',
    ]);
  });

  it('drops a page this viewer has no capability for', () => {
    const { sections } = adminNavSections([], readOnly);
    const maintenance = sections.find((section) => section.labelKey === 'admin.groupMaintenance');
    expect(maintenance?.items.map((item) => item.to)).toEqual([
      '/admin/storage',
      '/admin/performance',
      '/admin/logs',
    ]);
  });

  it('drops a group left with nothing at all', () => {
    expect(labels([], readOnly)).toEqual(['admin.groupMaintenance']);
  });

  it('renders a module page inside the group its section names', () => {
    const page = modulePage('/admin/downloads', 'acquisition');
    const { sections } = adminNavSections([page], anyAdmin);
    const acquisition = sections.find((section) => section.labelKey === 'admin.groupAcquisition');
    expect(acquisition?.modules).toEqual([page]);
    expect(acquisition?.items).toEqual([]);
  });

  it('keeps a section anchor out of the way until a module targets it', () => {
    expect(labels([], anyAdmin)).not.toContain('admin.groupAcquisition');
  });

  it('sets aside a module page whose section names no group', () => {
    const custom = modulePage('/admin/nowhere', 'somewhere-else');
    const known = modulePage('/admin/downloads', 'acquisition');
    const { orphans } = adminNavSections([custom, known], anyAdmin);
    expect(orphans).toEqual([custom]);
  });

  it('sets aside a module page that names no section at all', () => {
    const unplaced = modulePage('/admin/plain');
    const { sections, orphans } = adminNavSections([unplaced], anyAdmin);
    expect(orphans).toEqual([unplaced]);
    expect(sections.flatMap((section) => section.modules)).toEqual([]);
  });
});

const moderator = (cap: Permission | null) => cap === 'requests.manage';

describe('the console pages', () => {
  it('lead somewhere different from one another, under one section each', () => {
    const paths = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.to));
    expect(new Set(paths).size).toBe(paths.length);
    const sections = NAV_GROUPS.map((group) => group.section);
    expect(new Set(sections).size).toBe(sections.length);
  });

  it('opens the library to whoever can manage titles or requests', () => {
    const items = adminNavSections([], moderator).sections.flatMap((section) => section.items);

    expect(items.map((item) => item.to)).toEqual(['/admin/monitoring']);
  });

  it('keeps the watch history beside the accounts, behind the users permission', () => {
    const beside = NAV_GROUPS.find((group) =>
      group.items.some((item) => item.to === '/admin/users'),
    );

    expect(beside?.items.find((item) => item.to === '/admin/history')).toMatchObject({
      labelKey: 'admin.historyScreen',
      cap: 'users.manage',
    });
  });

  it('reads the dashboard as current only on its own path', () => {
    expect(ADMIN_HOME).toMatchObject({ to: '/admin', exact: true, cap: null });
  });

  it('keeps the dashboard out of every group, above them all', () => {
    const paths = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.to));

    expect(paths).not.toContain('/admin');
  });
});
