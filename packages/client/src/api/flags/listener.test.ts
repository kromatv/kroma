import { describe, expect, it, vi } from 'vitest';
import type { ServerEvent } from '../events';
import { flagsListener } from './listener';
import type { FlagValues } from './values';

const HELD = { watchTogether: true };

function heard(event: ServerEvent, held: () => FlagValues | undefined = () => HELD): number {
  const refresh = vi.fn();
  flagsListener({ held, refresh })(event);
  return refresh.mock.calls.length;
}

const hello = (flags?: FlagValues): ServerEvent => ({ type: 'hello', version: '9', flags });

describe('the features an app holds', () => {
  it('are asked for again when one changed hands', () => {
    expect(heard({ type: 'flags.updated' })).toBe(1);
  });

  it('are left as they are by any other event', () => {
    expect(heard({ type: 'settings.updated' })).toBe(0);
  });

  it('are asked for again when the server opens on others', () => {
    const off = heard(hello({ watchTogether: false }));
    const added = heard(hello({ watchTogether: true, previewClips: false }));
    const gone = heard(hello({}));
    const first = heard(hello({ watchTogether: true }), () => undefined);

    expect([off, added, gone, first]).toEqual([1, 1, 1, 1]);
  });

  it('are left as they are when the server opens on the same', () => {
    expect(heard(hello({ watchTogether: true }))).toBe(0);
  });

  it('are left as they are by a server from before features had a switch', () => {
    expect(heard(hello())).toBe(0);
  });
});
