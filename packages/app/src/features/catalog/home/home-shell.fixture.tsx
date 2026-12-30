import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider, Sidebar } from '@kromatv/ui/kit';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { type AppPlatform, AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';

const client = createQueryClient({ baseUrl: 'https://nas.test' });

/** A shell signed in to `nas.test`. */
export const homeShell = (over: Partial<AppPlatform> = {}) => testPlatform({ client, ...over });

/** Draws a part of the home in English, on a dark page, beside a sidebar, in {@link homeShell}. */
export function drawInShell(ui: ReactElement, over: Partial<AppPlatform> = {}) {
  const shell = homeShell(over);
  return render(
    <KitProvider config={{ ground: 'dark' }}>
      <I18nProvider locale="en">
        <Sidebar.Root>
          <AppPlatformContext value={shell}>{ui}</AppPlatformContext>
        </Sidebar.Root>
      </I18nProvider>
    </KitProvider>,
  );
}
