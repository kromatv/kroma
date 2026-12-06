import { describe, expect, it } from 'vitest';
import { subtitleRights } from './subtitle-rights';

describe('subtitleRights', () => {
  it('grants nothing before the server has answered', () => {
    expect(subtitleRights(null)).toEqual({ canCreate: false, canDelete: false });
  });

  it('lets an account create a track when either kind of generation is on', () => {
    const rights = subtitleRights({ transcribe: false, translate: true, delete: false });

    expect(rights).toEqual({ canCreate: true, canDelete: false });
  });

  it('lets an account delete a track only when the server says it may', () => {
    const rights = subtitleRights({ transcribe: true, translate: false, delete: true });

    expect(rights).toEqual({ canCreate: true, canDelete: true });
  });
});
