import { describe, expect, it } from 'vitest';
import { addLauncherEntries, renamedActivity } from './launcher-entries.ts';

describe('renamedActivity', () => {
  it('refuses a file with no activity to rename', () => {
    expect(() => renamedActivity('class Other')).toThrow('declares no MainActivity');
  });
});

describe('addLauncherEntries', () => {
  const $ = { 'android:name': '.MainActivity' };
  const opensALink = { action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }] };

  it.each([
    { app: 'no activity', activity: undefined },
    { app: 'an activity that answers nothing', activity: [{ $ }] },
    {
      app: 'an activity that only opens links',
      activity: [{ $, 'intent-filter': [opensALink] }],
    },
  ])('refuses an app with $app', ({ activity }) => {
    const application = { $: { 'android:name': '.MainApplication' }, activity };

    expect(() => addLauncherEntries(application, [])).toThrow(
      'has no .MainActivity a launcher opens',
    );
  });
});
