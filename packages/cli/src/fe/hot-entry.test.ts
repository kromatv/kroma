import type { Plugin } from 'vite';
import { describe, expect, it } from 'vitest';
import { hotEntry } from './hot-entry';

type Transform = (code: string, id: string) => { code: string } | null;

function transformOf(plugin: Plugin): Transform {
  const hook = plugin.transform;
  if (typeof hook !== 'function') {
    throw new Error('the plugin has no transform');
  }
  return (code, id) => Reflect.apply(hook, {}, [code, id]);
}

describe('hotEntry', () => {
  const transform = transformOf(hotEntry('/m/ui/src/module.tsx'));

  it('makes the entry accept its newer copy and announce it to the host', () => {
    const out = transform('export default defineModule({});', '/m/ui/src/module.tsx?t=1');

    expect(out?.code).toContain('import.meta.hot.accept((next) =>');
    expect(out?.code).toContain('"kroma:module-hot"');
    expect(out?.code.startsWith('export default defineModule({});')).toBe(true);
  });

  it('leaves every other file to bubble up to the entry', () => {
    expect(transform('export const Page = () => null;', '/m/ui/src/page.tsx')).toBeNull();
  });

  it('runs on the dev server only', () => {
    expect(hotEntry('/m/ui/src/module.tsx').apply).toBe('serve');
  });
});
