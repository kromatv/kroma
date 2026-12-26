import { createLogger, runnerImport } from 'vite';
import { expect, it, vi } from 'vitest';
import { siteDataPlugin } from './site-data.ts';

const plugin = (name: string, read: () => Promise<string>) =>
  siteDataPlugin({
    name,
    read,
    empty: 'nothing',
    render: (data) => `export default ${JSON.stringify(data)};`,
    words: { missing: `No ${name}`, without: 'going on' },
  });

it('answers for its own module only, and says what went wrong whatever was thrown', async () => {
  const other = vi.fn(() => Promise.resolve('other'));
  const warn = vi.fn();

  const { module } = await runnerImport<{ default: string }>('virtual:mine', {
    configFile: false,
    customLogger: { ...createLogger('silent'), warn: (message) => warn(message) },
    // oxlint-disable-next-line prefer-promise-reject-errors -- a dependency may reject with anything
    plugins: [plugin('other', other), plugin('mine', () => Promise.reject('offline'))],
  });

  expect(module.default).toBe('nothing');
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('No mine, going on: offline'));
  expect(other).not.toHaveBeenCalled();
});
