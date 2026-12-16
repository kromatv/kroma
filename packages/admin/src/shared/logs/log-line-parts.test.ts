import { describe, expect, it } from 'vitest';
import { lineParts } from '#admin/shared/logs/log-line-parts';

describe('a log line in parts', () => {
  it('keeps the target the core gave the line', () => {
    expect(lineParts({ target: 'kroma_engine::jobs', message: 'done: 3 files' })).toEqual({
      target: 'kroma_engine::jobs',
      message: 'done: 3 files',
    });
  });

  it('takes a module line target from the head of its message', () => {
    expect(lineParts({ target: '', message: 'kroma_vpn::tunnel: up on wg0' })).toEqual({
      target: 'kroma_vpn::tunnel',
      message: 'up on wg0',
    });
  });

  it('keeps a message whole when it opens on words rather than a code path', () => {
    const message = 'could not reach a::b: refused';

    expect(lineParts({ target: '', message })).toEqual({ target: '', message });
  });

  it('keeps a message whole when nothing in it ends a code path', () => {
    expect(lineParts({ target: '', message: 'ready' })).toEqual({ target: '', message: 'ready' });
  });

  it('keeps a message whole when its head names no module path', () => {
    const message = 'error: disk full';

    expect(lineParts({ target: '', message })).toEqual({ target: '', message });
  });
});
