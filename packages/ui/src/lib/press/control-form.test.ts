import { describe, expect, it } from 'vitest';
import { controlForm } from './control-form';

describe('the form a control takes in a browser', () => {
  it.each([
    ['navigator', 'inside a focus scope', { controlled: false, scoped: true, asChild: false }],
    ['navigator', 'inside one, on a host', { controlled: false, scoped: true, asChild: true }],
    ['link', 'on a host, outside any', { controlled: false, scoped: false, asChild: true }],
    ['link', 'on a host, held', { controlled: true, scoped: true, asChild: true }],
    ['touch', 'outside any', { controlled: false, scoped: false, asChild: false }],
    ['touch', 'inside one, held', { controlled: true, scoped: true, asChild: false }],
  ])('is the %s one %s', (form, _where, asked) => {
    const taken = controlForm(asked);

    expect(taken).toBe(form);
  });
});
