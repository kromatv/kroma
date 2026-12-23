// @vitest-environment jsdom
import { onScreen } from '@kromatv/ui/testing';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Connection, ConnectionProvider } from '#tv/shared/providers/connection';
import { connectionWith } from '#tv/shared/providers/connection.fixture';
import { AUTH_BACKDROP } from '#tv/shared/ui/auth-screen.component';

const Backdrop = AUTH_BACKDROP.render;

const NAS = 'http://nas/api/splash';
const ATTIC = 'http://attic/api/splash';

const cover = (title: string, over: object = {}) => ({
  kind: 'movie',
  title,
  year: 2010,
  backdropUrl: `/api/images/${title}`,
  ...over,
});

const saved = (url: string) => ({ url, name: null, lastUsedAt: 0 });

const settle = () =>
  act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  });

type Answers = Record<string, unknown>;

function serve(answers: Answers) {
  const answer = vi.fn(async (url: string) =>
    url in answers ? Response.json(await answers[url]) : new Response(null, { status: 404 }),
  );
  vi.stubGlobal('fetch', answer);
  return () => answer.mock.calls.map(([url]) => url);
}

async function open(answers: Answers, connection: Partial<Connection> = {}) {
  const asked = serve(answers);
  const { unmount } = render(
    onScreen(
      <ConnectionProvider value={connectionWith(connection)}>
        <Backdrop />
      </ConnectionProvider>,
    ),
  );
  await settle();
  return { asked, unmount };
}

afterEach(cleanup);

describe('the artwork behind the sign-in screens', () => {
  it('names the title it shows, and what it is', async () => {
    await open({ [NAS]: [cover('Sintel')] }, { activeServerUrl: 'http://nas' });

    expect(screen.getByText('Sintel · 2010')).toBeTruthy();
    expect(screen.getByText('Movie')).toBeTruthy();
  });

  it('comes from the first known server that has some', async () => {
    const { asked } = await open(
      { [NAS]: [], [ATTIC]: [cover('Silo', { kind: 'show', year: null })] },
      {
        activeServerUrl: 'http://nas',
        servers: [saved('http://nas'), saved('http://old')],
        discovered: ['http://attic', 'http://shed'],
      },
    );

    expect(screen.getByText('Silo')).toBeTruthy();
    expect(asked()).toEqual([NAS, 'http://old/api/splash', ATTIC]);
  });

  it('is none before any server is known', async () => {
    const { asked } = await open({});

    expect(asked()).toEqual([]);
  });

  it('is none outside the app', async () => {
    const asked = serve({});

    render(onScreen(<Backdrop />));
    await settle();

    expect(asked()).toEqual([]);
  });

  it('asks no other server once the sign-in is over', async () => {
    const answers: ((covers: unknown) => void)[] = [];
    const late = new Promise((resolve) => answers.push(resolve));
    const discovered = ['http://nas', 'http://attic'];
    const { asked, unmount } = await open({ [NAS]: late }, { discovered });

    unmount();
    answers.forEach((answer) => answer([]));
    await settle();

    expect(asked()).toEqual([NAS]);
  });

  it('says nothing about a cover without a caption', async () => {
    const untitled = cover('', { year: null, backdropUrl: '' });

    await open({ [NAS]: [untitled] }, { activeServerUrl: 'http://nas' });

    expect(screen.queryByText('Movie')).toBeNull();
  });
});
