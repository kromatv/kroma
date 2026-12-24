import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CORE_LOCALES, kromaCatalogs } from './index.ts';

const catalogs = vi.hoisted(() => vi.fn((options: { onSave: () => void }) => options));
const workspace = vi.hoisted(() => vi.fn<() => { name: string }[]>());
const syncSet = vi.hoisted(() => vi.fn());

vi.mock('@kromatv/i18n/vite', () => ({ catalogs }));
vi.mock('@kromatv/i18n-tools', () => ({ syncSet, workspace }));

function save() {
  kromaCatalogs();
  catalogs.mock.lastCall?.[0].onSave();
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('a core catalog saved under the dev server', () => {
  it('brings the languages of the core set in line, and of no other', () => {
    workspace.mockReturnValue([{ name: 'core' }, { name: 'a module' }]);

    save();

    expect(syncSet.mock.calls).toEqual([[{ name: 'core' }]]);
  });

  it('does nothing in a tree with no catalog', () => {
    workspace.mockReturnValue([]);

    save();

    expect(syncSet).not.toHaveBeenCalled();
  });

  it('leaves a catalog that does not parse yet to the next save', () => {
    workspace.mockImplementation(() => {
      throw new SyntaxError('Unexpected end of JSON input');
    });

    expect(save).not.toThrow();
  });
});

describe('the options of the catalog plugin', () => {
  it('writes a report where the environment asks for one, and none otherwise', () => {
    vi.stubEnv('KROMA_I18N_REPORT', '');
    kromaCatalogs({ boot: ['nav'] });
    vi.stubEnv('KROMA_I18N_REPORT', 'out/report.json');
    kromaCatalogs();

    expect(catalogs.mock.calls.map(([options]) => options)).toMatchObject([
      { dir: CORE_LOCALES, report: undefined, boot: ['nav'] },
      { dir: CORE_LOCALES, report: 'out/report.json' },
    ]);
  });
});
