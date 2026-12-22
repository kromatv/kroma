import { UserId } from '@kromatv/client/accounts';
import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { MyListProvider } from '#web/shared/lib/providers/mylist';
import {
  pendingAnswer,
  press,
  sessionOf,
  showOnStage,
} from '#web/shared/lib/providers/page-stage.fixture';
import { WatchedProvider } from '#web/shared/lib/providers/watched';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const ANA = {
  id: UserId.parse('ana'),
  email: 'ana@kroma.test',
  username: 'ana',
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
  libraries: null,
};

/** Shows `ui` on a real router to a signed-in person holding `permissions`.
 * Hands back the runtime behind it, for what its cache holds. */
export async function showPage(ui: ReactNode, permissions: string[] = []) {
  const runtime = createWebTestRuntime({ sessionToken: 'ana-access' });
  await showOnStage(ui, {
    runtime,
    session: sessionOf(runtime.client, { user: { ...ANA, permissions } }),
    around: (page) => (
      <WatchedProvider>
        <MyListProvider>{page}</MyListProvider>
      </WatchedProvider>
    ),
  });
  return runtime;
}

type Answer = object | (() => Response | Promise<Response>);

const respond = (answer: Answer) =>
  typeof answer === 'function' ? answer() : Response.json(answer);

/** Answers each `METHOD /api/path` as `answers` says, and everything else with
 * a 404. Hands back the requests made, each with the body it carried. */
export function serve(answers: Record<string, Answer>) {
  const asked = vi.fn<(request: string, body?: unknown) => void>();
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    const request = `${init?.method ?? 'GET'} ${new URL(url).pathname}`;
    asked(request, typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
    const answer = answers[request];
    return Promise.resolve(answer ? respond(answer) : new Response(null, { status: 404 }));
  });
  return asked;
}

export const refusal = () => new Response(null, { status: 500 });

/** An answer of `serve` that a test gives when it is ready to. */
export function pendingReply() {
  const { promise, answer } = pendingAnswer<Response>();
  return { promise: () => promise, answer: (value: object) => answer(Response.json(value)) };
}

/** Waits for the control named `name` to be on screen, then presses it. */
export async function pressWhenShown(name: string | RegExp, role = 'button') {
  await screen.findAllByRole(role, { name });
  await press(name, role);
}
