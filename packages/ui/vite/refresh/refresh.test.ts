import { describe, expect, it } from 'vitest';
import { kromaStyleRefresh, refreshModule } from './refresh';

const KIT = `import { styles, sv, svFor } from '@kromatv/ui/kit';\n`;

const refreshed = (code: string, file = '/kit/card-styles.ts') =>
  refreshModule(KIT + code, file)?.code ?? null;

describe('a module that exports styles', () => {
  it('keeps every one it exports, whichever way it exports it', () => {
    const code = refreshed(
      [
        'export const set = styles({ row: { p: 1 } });',
        'const recipe = sv({ base: { p: 1 } });',
        'const slots = svFor<{ root: object }>()({ slots: { root: {} } });',
        'export { recipe, slots as faces };',
      ].join('\n'),
    );

    expect(code).toContain(`set = __kromaKeep(import.meta.hot, "set", styles({ row: { p: 1 } }));`);
    expect(code).toContain(`__kromaKeep(import.meta.hot, "recipe", sv({ base: { p: 1 } }));`);
    expect(code).toContain(`__kromaKeep(import.meta.hot, "slots", svFor<{ root: object }>()(`);
  });

  it('leaves the ones it keeps to itself, and what is no style', () => {
    const code = refreshed(
      'const own = styles({ a: {} });\nexport const GAP = 9;\nexport const card = sv({});',
    );

    expect(code).toContain('own = styles({ a: {} });');
    expect(code).toContain('GAP = 9;');
  });

  it('is left as written when it exports none', () => {
    expect(refreshed('const own = styles({ a: {} });\nexport const GAP = 9;')).toBeNull();
    expect(refreshModule('export const GAP = 9;', '/kit/gap.ts')).toBeNull();
    expect(refreshed(`export { card } from './card';`)).toBeNull();
  });

  it('takes its own save, unless it holds components, which React Refresh takes', () => {
    const code = 'export const card = sv({});';

    expect(refreshed(code)).toContain('import.meta.hot.accept(');
    expect(refreshed(code, '/kit/card.component.tsx')).not.toContain('import.meta.hot.accept(');
  });
});

describe('the plugin', () => {
  it('runs on a dev server, for the browser alone', () => {
    const plugin = kromaStyleRefresh();

    expect(plugin.apply).toBe('serve');
    expect(plugin.applyToEnvironment({ config: { consumer: 'client' } })).toBe(true);
    expect(plugin.applyToEnvironment({ config: { consumer: 'server' } })).toBe(false);
    expect(
      plugin.transform.handler(`${KIT}export const a = sv({});`, '/kit/a.ts?t=1')?.code,
    ).toContain('__kromaKeep(');
  });
});
