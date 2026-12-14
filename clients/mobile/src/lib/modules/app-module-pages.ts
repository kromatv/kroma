import { modulePageTarget } from '@kromatv/admin';
import { type ModuleNav, resolveModuleIcon, useVisibleModuleNav } from '@kromatv/module-sdk';
import type { IconName } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { screenOf } from '#mobile/lib/admin-routes';
import { useSession } from '#mobile/lib/session';

/** A page a module adds outside the console, as the app's navigation lists it. */
export interface AppModulePage {
  key: string;
  label: string;
  icon: IconName;
  href: string;
}

const APP_PAGE = '/$';

function appScreenOf(entry: ModuleNav): string | null {
  const target = modulePageTarget(entry);
  return target.to === APP_PAGE ? screenOf(target) : null;
}

/** The entries of `nav` that stand outside the console, in their order, each
 *  with its glyph and the screen of the app it opens. */
export function appModulePages(nav: readonly ModuleNav[]): AppModulePage[] {
  return nav.flatMap((entry) => {
    const href = appScreenOf(entry);
    if (!href) {
      return [];
    }
    const key = `${entry.moduleId}:${entry.to}`;
    return [{ key, label: entry.label, icon: resolveModuleIcon(entry.icon), href }];
  });
}

/** The name `pages` give the page a module registered at `path`, or empty for
 *  a page they do not list. */
export function modulePageTitle(pages: readonly AppModulePage[], path: string): string {
  const href = screenOf({ to: APP_PAGE, params: { _splat: path } });
  return pages.find((page) => page.href === href)?.label ?? '';
}

/** The pages modules add outside the console that the signed-in account may
 *  open: an enabled module, and the right its entry requires. */
export function useAppModulePages(): AppModulePage[] {
  const nav = useVisibleModuleNav(useSession().user);
  return useMemo(() => appModulePages(nav), [nav]);
}
