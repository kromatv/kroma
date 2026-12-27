import type { AvatarCatalogue } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { layout } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import { type ReactNode, useMemo } from 'react';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';

const drawn = (id: string) => ({ id, url: `/api/avatars/${id}.webp` });

/** The avatars of a small server, as `GET /api/avatars` lists them. */
export const AVATARS: AvatarCatalogue = {
  rows: [
    { id: 'hello', avatars: [drawn('wave'), drawn('wink')] },
    { id: 'party', avatars: [drawn('disco')] },
  ],
};

type Answer = (request: Request) => Response | Promise<Response>;

const listed: Answer = () => Response.json(AVATARS);

/** Draws `children` in a shell whose server lists its avatars with `answer`. */
export function AvatarServer({
  answer = listed,
  children,
}: Readonly<{ answer?: Answer; children?: ReactNode }>) {
  const cache = useMemo(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    [],
  );
  const platform = useMemo(() => {
    const fetch = async (input: RequestInfo | URL, init?: RequestInit) =>
      answer(new Request(input, init));
    return testPlatform({ client: createQueryClient({ baseUrl: 'http://kroma.test', fetch }) });
  }, [answer]);
  return (
    <AppPlatformContext value={platform}>
      <QueryClientProvider client={cache}>{children}</QueryClientProvider>
    </AppPlatformContext>
  );
}

/** Gives the rows of avatars on screen the width of a dialog, without which
 *  they draw none. */
export async function layAvatarsOut(): Promise<void> {
  const { children } = await screen.findByRole('radiogroup');
  for (const { lastElementChild: grid } of children) {
    if (grid) {
      layout(grid, { width: 520 });
    }
  }
}
