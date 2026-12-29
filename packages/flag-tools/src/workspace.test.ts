import { REPO, workspace } from '@kromatv/i18n-tools';
import { expect, it } from 'vitest';
import { readFlags } from './list.ts';
import { problems } from './problems.ts';

const [app] = workspace();

it('every flag of this repository is known to the server, has its words and does something', () => {
  const found = app ? problems({ root: REPO, set: app }, readFlags(REPO)) : ['no messages'];

  expect(found).toEqual([]);
});
