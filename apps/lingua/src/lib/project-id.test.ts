import { describe, expect, it } from 'vitest';
import { projectId, projectParams } from './project-id';

describe('project ids', () => {
  it('turns an owner/repo id into route params and back', () => {
    const params = projectParams('kromatv/kroma');

    expect(params).toEqual({ owner: 'kromatv', repo: 'kroma' });
    expect(projectId(params)).toBe('kromatv/kroma');
  });
});
