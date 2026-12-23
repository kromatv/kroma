import { afterEach, describe, expect, it } from 'vitest';
import { TempRoot } from '../temp-root.fixture';
import { declareDomains } from './client-domains';

const repo = new TempRoot();

const ENTRY = 'types/src/index.d.ts';

const declare = () => declareDomains(repo.at('client'), repo.at('types'));

afterEach(() => repo.empty());

describe('declareDomains', () => {
  it('imports every domain that extends the client, in front of what the entry says', () => {
    repo.write({
      [ENTRY]: "export * from './core';\n",
      'types/src/api/media/client.d.ts': '',
      'types/src/api/library/client.d.ts': '',
      'types/src/api/ui/index.d.ts': '',
    });

    declare();

    expect(repo.read(ENTRY)).toBe(
      "import './api/library/client';\nimport './api/media/client';\nexport * from './core';\n",
    );
  });

  it('fails the stage when no domain is where it is looked for', () => {
    repo.write({ [ENTRY]: '', 'types/src/api/discover.d.ts': '' });

    expect(declare).toThrow("the client's domains moved");
  });
});
