import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { firstIssue } from './first-issue';

const Request = z.object({ notification: z.object({ title: z.string().max(256) }) });

describe('firstIssue', () => {
  it('names the offending field and repeats nothing the caller sent', () => {
    const result = Request.safeParse({ notification: { title: 'x'.repeat(500) } });

    const message = firstIssue(result.error ?? { issues: [] });

    expect(message).toContain('notification.title');
    expect(message).not.toContain('xxxx');
  });

  it('reports a root-level rejection without an empty field prefix', () => {
    const result = Request.safeParse('not an object');

    const message = firstIssue(result.error ?? { issues: [] });

    expect(message).toBe('Invalid input: expected object, received string');
  });

  it('has something to say even about an error carrying no issue', () => {
    expect(firstIssue({ issues: [] })).toBe('invalid request');
  });
});
