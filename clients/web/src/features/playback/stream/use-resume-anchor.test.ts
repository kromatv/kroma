import { UserId } from '@kromatv/client/accounts';
import { describe, expect, it } from 'vitest';
import { resumeFrom } from '#web/features/playback/stream/use-resume-anchor.hook';

const ANA = UserId.parse('u-ana');

describe('resumeFrom', () => {
  it('resumes the progress of the viewer from the start of the title', () => {
    expect(resumeFrom(undefined, { id: ANA })).toEqual({ viewer: ANA, startSec: 0 });
  });

  it('opens a held viewing where it is held, whoever watches', () => {
    expect(resumeFrom({ atSec: 30 }, { id: ANA })).toEqual({ viewer: null, startSec: 30 });
  });

  it('opens at the start for nobody signed in', () => {
    expect(resumeFrom(undefined, null)).toEqual({ viewer: null, startSec: 0 });
  });
});
