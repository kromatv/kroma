import { recordingClient } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { type ReactNode, Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ModuleScope } from '../scope';
import { AdminHostProvider } from './context';
import {
  type MutationRoute,
  type QueryRoute,
  routePath,
  useModuleMutation,
  useModuleQuery,
} from './module-route';

const Note = z.object({ body: z.string() });
const Notes = z.array(Note);

const LIST: QueryRoute<z.infer<typeof Notes>> = { path: '/notes/{item}', answer: Notes };

const ADD: MutationRoute<z.infer<typeof Note>> = {
  method: 'POST',
  path: '/notes/{item}',
  params: ['item'],
  body: 'fields',
  answer: Note,
  touches: ['/notes/{item}'],
};

const TAG: MutationRoute<undefined> = {
  method: 'PUT',
  path: '/tags/{item}',
  params: ['item'],
  body: 'value',
  answer: null,
  touches: [],
};

const REMOVE: MutationRoute<z.infer<typeof Note>> = {
  method: 'DELETE',
  path: '/notes/{item}',
  params: ['item'],
  body: null,
  answer: Note,
  touches: [],
};

type Reply = Parameters<typeof recordingClient>[0];

function host(reply: Reply) {
  const recording = recordingClient(reply);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <I18nProvider locale="en">
      <QueryClientProvider client={queryClient}>
        <AdminHostProvider value={{ client: recording.client, user: null, apiBase: '' }}>
          <ModuleScope id="tv.kroma.notes">
            <Suspense fallback={<span>waiting</span>}>{children}</Suspense>
          </ModuleScope>
        </AdminHostProvider>
      </QueryClientProvider>
    </I18nProvider>
  );
  return { wrapper, calls: recording.calls };
}

function NoteList({ item }: Readonly<{ item: string }>) {
  const notes = useModuleQuery(LIST, { item });
  return <span>{notes.map((note) => note.body).join(', ')}</span>;
}

describe('routePath', () => {
  it('encodes each parameter into its segment', () => {
    const path = routePath('/notes/{item}/{id}', { item: 'a b/c', id: 7 });

    expect(path).toBe('/notes/a%20b%2Fc/7');
  });

  it('keeps the slashes a wildcard parameter holds', () => {
    const path = routePath('/files/{*rest}', { rest: 'a b/c' });

    expect(path).toBe('/files/a%20b/c');
  });
});

describe('useModuleQuery', () => {
  it('reads the route of the module the host is rendering, with its parameters filled in', async () => {
    const { wrapper, calls } = host(() => ({ json: [{ body: 'rewatch' }] }));

    render(<NoteList item="movie 1" />, { wrapper });

    expect(await screen.findByText('rewatch')).toBeTruthy();
    expect(calls[0]?.path).toBe('/admin/m/tv.kroma.notes/notes/movie%201');
  });
});

describe('useModuleMutation', () => {
  it('sends the path parameters in the path and the other fields as the body', async () => {
    const { wrapper, calls } = host(() => ({ json: { body: 'rewatch' } }));
    const { result } = renderHook(() => useModuleMutation(ADD), { wrapper });

    const answer = await act(() => result.current.run({ item: 'movie-1', body: 'rewatch' }));

    expect(answer).toEqual({ body: 'rewatch' });
    expect(calls[0]?.path).toBe('/admin/m/tv.kroma.notes/notes/movie-1');
    expect(calls[0]?.body).toEqual({ body: 'rewatch' });
  });

  it('leaves the place of a parameter its input does not hold empty', async () => {
    const { wrapper, calls } = host(() => ({ json: { body: 'rewatch' } }));
    const { result } = renderHook(() => useModuleMutation(ADD), { wrapper });

    await act(() => result.current.run({ body: 'rewatch' }));

    expect(calls[0]?.path).toBe('/admin/m/tv.kroma.notes/notes/');
  });

  it('posts without reading an answer the route does not declare', async () => {
    const { wrapper, calls } = host(() => ({ json: { ignored: true } }));
    const { result } = renderHook(() => useModuleMutation({ ...ADD, answer: null }), { wrapper });

    const answer = await act(() => result.current.run({ item: 'movie-1', body: 'rewatch' }));

    expect(answer).toBeUndefined();
    expect(calls[0]?.method).toBe('POST');
  });

  it('puts the value under body as the whole body', async () => {
    const { wrapper, calls } = host(() => ({}));
    const { result } = renderHook(() => useModuleMutation(TAG), { wrapper });

    const answer = await act(() => result.current.run({ item: 'movie-1', body: ['seen'] }));

    expect(answer).toBeUndefined();
    expect(calls[0]?.method).toBe('PUT');
    expect(calls[0]?.path).toBe('/admin/m/tv.kroma.notes/tags/movie-1');
    expect(calls[0]?.body).toEqual(['seen']);
  });

  it('reads what a put answers when the route declares it', async () => {
    const { wrapper } = host(() => ({ json: { body: 'seen' } }));
    const { result } = renderHook(() => useModuleMutation({ ...TAG, answer: Note }), { wrapper });

    const answer = await act(() => result.current.run({ item: 'movie-1', body: ['seen'] }));

    expect(answer).toEqual({ body: 'seen' });
  });

  it('deletes with no body and reads the answer the route declares', async () => {
    const { wrapper, calls } = host(() => ({ json: { body: 'gone' } }));
    const { result } = renderHook(() => useModuleMutation(REMOVE), { wrapper });

    const answer = await act(() => result.current.run({ item: 'movie-1' }));

    expect(answer).toEqual({ body: 'gone' });
    expect(calls[0]?.method).toBe('DELETE');
    expect(calls[0]?.body).toBeUndefined();
  });

  it('deletes without reading an answer the route does not declare', async () => {
    const { wrapper } = host(() => ({}));
    const { result } = renderHook(() => useModuleMutation({ ...REMOVE, answer: null }), {
      wrapper,
    });

    const answer = await act(() => result.current.run({ item: 'movie-1' }));

    expect(answer).toBeUndefined();
  });

  it('refreshes the list it touches once it answers', async () => {
    const { wrapper, calls } = host((_url, init) => ({
      json: init?.method === 'POST' ? { body: 'second' } : [{ body: 'first' }],
    }));
    const { result } = renderHook(() => useModuleMutation(ADD), { wrapper });
    render(<NoteList item="movie-1" />, { wrapper });
    await screen.findByText('first');

    await act(() => result.current.run({ item: 'movie-1', body: 'second' }));

    await waitFor(() => expect(calls.filter((call) => call.method === 'GET')).toHaveLength(2));
  });

  it('reports what the server said when the call fails, and never throws', async () => {
    const { wrapper } = host(() => ({ ok: false, status: 400, json: { error: 'too long' } }));
    const { result } = renderHook(() => useModuleMutation(ADD), { wrapper });

    const answer = await act(() => result.current.run({ item: 'movie-1', body: 'x' }));

    expect(answer).toBeUndefined();
    await waitFor(() => expect(result.current.error).toBe('too long'));
  });
});
