import { z } from 'zod';

/** The account every visitor uses: the owner of their own copy, and a viewer on the shared
 * server. Public on purpose: there is nothing behind either that is not on show. */
export const DEMO_ACCOUNT = { email: 'KROMA Demo', password: 'KROMA Demo' };

const SignedIn = z.object({ accessToken: z.string().nonempty(), user: z.looseObject({}) });
export type SignedIn = z.infer<typeof SignedIn>;

/** Signs in to the server that `ask` reaches. */
export async function signIn(ask: (request: Request) => Promise<Response>): Promise<SignedIn> {
  const answer = await ask(
    new Request('https://server/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(DEMO_ACCOUNT),
    }),
  );
  return SignedIn.parse(await answer.json());
}
