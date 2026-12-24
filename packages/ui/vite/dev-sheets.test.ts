import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadSheets } from './dev-sheets';
import { claim } from './stylesheet-id';

const SERVED = claim('@kromatv/ui/css/tokens') ?? '';
const WRITTEN = '/app/src/app.css';

const send = vi.fn();
const invalidateModule = vi.fn();
const reloadModule = vi.fn();

const environment = {
  moduleGraph: {
    getModuleById: (id: string) => (id === '/gone.css' ? undefined : { id, type: 'css' }),
    invalidateModule,
  },
  reloadModule,
  hot: { send },
};

beforeEach(() => {
  vi.useFakeTimers({ now: 1000 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('reloadSheets', () => {
  it('sends the page the address it loaded a sheet of ours from', async () => {
    await reloadSheets(environment, [SERVED], '/app/');

    const path = '/app/@id/__x00__kroma-css:tokens.css';
    expect(invalidateModule).toHaveBeenCalledWith({ id: SERVED, type: 'css' });
    expect(send).toHaveBeenCalledExactlyOnceWith({
      type: 'update',
      updates: [{ type: 'css-update', path, acceptedPath: path, timestamp: 1000 }],
    });
    expect(reloadModule).not.toHaveBeenCalled();
  });

  it('leaves a sheet with an address of its own to Vite', async () => {
    await reloadSheets(environment, [WRITTEN], '/');

    expect(reloadModule).toHaveBeenCalledExactlyOnceWith({ id: WRITTEN, type: 'css' });
    expect(send).not.toHaveBeenCalled();
  });

  it('passes over a sheet no page holds any more', async () => {
    await reloadSheets(environment, ['/gone.css'], '/');

    expect(reloadModule).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing outside a dev server', async () => {
    await expect(reloadSheets(undefined, [SERVED], '/')).resolves.toBeUndefined();
  });
});
