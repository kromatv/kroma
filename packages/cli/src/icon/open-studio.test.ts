import { expect, it, vi } from 'vitest';
import { manifestOf } from '../module-files.fixture';
import { openStudio } from './open-studio';

const files = vi.hoisted(() => ({ tabler: vi.fn(), page: vi.fn(), close: vi.fn() }));

vi.mock('./studio-files', () => ({ studioFiles: () => files }));

const project = { dir: '/modules/notes', manifest: manifestOf(), server: null, ui: null };

it('opens on its usual port, for this machine alone', async () => {
  const stop = vi.fn();
  const serve = vi.fn(({ port }: { port: number }) => ({ port, stop }));
  vi.stubGlobal('Bun', { serve });

  const studio = openStudio(project, null);
  await studio.close();

  expect(studio.url).toBe('http://localhost:4141');
  expect(serve).toHaveBeenCalledWith(expect.objectContaining({ hostname: '127.0.0.1' }));
  expect(stop).toHaveBeenCalledWith(true);
  expect(files.close).toHaveBeenCalled();
});

it('takes a free port when another studio has the usual one', () => {
  const serve = vi.fn(({ port }: { port: number }) => {
    if (port !== 0) {
      throw new Error('EADDRINUSE');
    }
    return { port: 50123, stop: vi.fn() };
  });
  vi.stubGlobal('Bun', { serve });

  expect(openStudio(project, null).url).toBe('http://localhost:50123');
});
