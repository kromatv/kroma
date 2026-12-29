import { AppPlatformContext } from '@kromatv/app';
import { i18n } from '@kromatv/core';
import { createIconLibrary, IconLibraryProvider } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useBrowserPlatform } from '#web/app/use-browser-platform.hook';
import { NotificationBell } from '#web/features/notifications/panel.component';
import { ModuleHostProvider } from '#web/modules/module-host-provider.component';
import { CommandMenuProvider } from '#web/shared/lib/commands/command-menu';
import { DirectConnectionProvider } from '#web/shared/lib/connection/direct-connection';
import { AuthProvider } from '#web/shared/lib/providers/auth';
import type { WebRuntime } from '#web/shared/lib/providers/create-web-runtime';
import { LocaleProvider } from '#web/shared/lib/providers/locale.component';
import { MyListProvider } from '#web/shared/lib/providers/mylist';
import { ReactionsProvider } from '#web/shared/lib/providers/reactions';
import { BrowserClipsProvider } from '#web/shared/lib/providers/browser-clips.component';
import { WatchedProvider } from '#web/shared/lib/providers/watched';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { KidsLook } from '#web/shared/ui/accounts/kids-look.component';
import { CommandMenuButton } from '#web/shared/ui/commands/command-menu-button.component';
import { CompatGate } from '#web/shared/ui/connection/compat-gate.component';
import { NavActionsProvider } from '#web/shared/ui/navigation/nav-actions';
import { BootScreen } from '#web/shared/ui/page/boot-screen.component';
import { everyGlyph } from '#ui/lib/icons/every-glyph';

type Around = Readonly<{ children: ReactNode }>;

const NAV_ACTIONS = (
  <>
    <CommandMenuButton />
    <NotificationBell />
  </>
);

const ICONS = createIconLibrary({ loadGlyphs: everyGlyph });

const loadCommandMenu = i18n.withWords(
  async () => (await import('#web/command-menu.component')).CommandMenu,
);

function SessionProviders({ children }: Around) {
  return (
    <AuthProvider>
      <KidsLook />
      <DirectConnectionProvider>
        <LocaleProvider>
          <WatchedProvider>
            <MyListProvider>
              <ReactionsProvider>
                <BrowserClipsProvider>{children}</BrowserClipsProvider>
              </ReactionsProvider>
            </MyListProvider>
          </WatchedProvider>
        </LocaleProvider>
      </DirectConnectionProvider>
    </AuthProvider>
  );
}

function ShellProviders({ children }: Around) {
  return (
    <IconLibraryProvider library={ICONS}>
      <ModuleHostProvider>
        <CommandMenuProvider load={loadCommandMenu}>
          <NavActionsProvider actions={NAV_ACTIONS}>{children}</NavActionsProvider>
        </CommandMenuProvider>
      </ModuleHostProvider>
    </IconLibraryProvider>
  );
}

/** Everything the routes read from above them: the server, the session and what
 * it keeps, the language, the modules, the menus, and the shared app's view of
 * this browser. */
export function AppProviders({ runtime, children }: Around & Readonly<{ runtime: WebRuntime }>) {
  const platform = useBrowserPlatform(runtime.client);
  return (
    <WebRuntimeProvider value={runtime}>
      <SessionProviders>
        <ShellProviders>
          <BootScreen>
            <AppPlatformContext value={platform}>
              <CompatGate>{children}</CompatGate>
            </AppPlatformContext>
          </BootScreen>
        </ShellProviders>
      </SessionProviders>
    </WebRuntimeProvider>
  );
}
