// @vitest-environment jsdom
import { saveSession } from '@kromatv/client/accounts';
import { SHAPED_LAYOUTS } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { person } from '#web/shared/lib/providers/page-stage.fixture';
import { layoutsAhead } from './layouts-ahead';

describe('the layouts the home is asked for ahead of the page', () => {
  it('are the usual ones with nobody signed in', () => {
    expect(layoutsAhead()).not.toContain('shelf');
  });

  it('are the new ones too for an account that has them', () => {
    saveSession({ accessToken: 'ana', user: { ...person('ana'), flags: { newLayouts: true } } });

    expect(layoutsAhead()).toEqual(expect.arrayContaining([...SHAPED_LAYOUTS]));
  });
});
