import { describe, expect, it } from 'vitest';
import { snippet } from './snippet';
import { type Story, story } from './story';

const make = (over: Partial<Story>): Story => ({
  ...story({ name: 'Button', group: 'Actions', render: () => null }),
  ...over,
});

describe('snippet', () => {
  it('writes booleans bare when on, drops them when off, quotes strings', () => {
    const s = make({
      controls: [
        { key: 'variant', control: { kind: 'select', options: ['primary'] }, variant: true },
        { key: 'block', control: { kind: 'boolean' }, variant: true },
        { key: 'label', control: { kind: 'text' }, variant: false },
        { key: 'pad', control: { kind: 'number', min: 0, max: 9, step: 1 }, variant: false },
      ],
    });
    expect(snippet(s, { variant: 'primary', block: true, label: 'Play', pad: 4 })).toBe(
      '<Button variant="primary" block label="Play" pad={4} />',
    );
    expect(snippet(s, { variant: 'primary', block: false, label: '' })).toBe(
      '<Button variant="primary" />',
    );
  });

  it('breaks one prop per line once the call stops fitting', () => {
    const s = make({
      controls: [
        { key: 'label', control: { kind: 'text' }, variant: false },
        { key: 'hint', control: { kind: 'text' }, variant: false },
      ],
    });
    const long = snippet(s, {
      label: 'A rather long label for a settings row',
      hint: 'And a hint that explains what the row does',
    });
    expect(long.startsWith('<Button\n  label=')).toBe(true);
    expect(long.endsWith('\n/>')).toBe(true);
  });

  it('keeps a call that just fits on one line', () => {
    const s = make({ controls: [{ key: 'label', control: { kind: 'text' }, variant: false }] });
    const fits = 'x'.repeat(72 - '<Button label="" />'.length);

    expect(snippet(s, { label: fits })).toBe(`<Button label="${fits}" />`);
    expect(snippet(s, { label: `${fits}x` })).toBe(`<Button\n  label="${fits}x"\n/>`);
  });

  it('writes a value with no literal as the text of its JSON', () => {
    const s = make({ controls: [{ key: 'rows', control: { kind: 'text' }, variant: false }] });

    expect(snippet(s, { rows: ['a', 1] })).toBe('<Button rows="[&quot;a&quot;,1]" />');
  });

  it('writes a zero, and leaves out what was never set', () => {
    const s = make({
      controls: [
        { key: 'pad', control: { kind: 'number', min: 0, max: 9, step: 1 }, variant: false },
        { key: 'label', control: { kind: 'text' }, variant: false },
      ],
    });

    expect(snippet(s, { pad: 0, label: null })).toBe('<Button pad={0} />');
    expect(snippet(s, { pad: undefined })).toBe('<Button />');
  });

  it('strips spaces from a story name to form the tag', () => {
    const s = make({ name: 'Progress Ring', controls: [] });
    expect(snippet(s, {})).toBe('<ProgressRing />');
  });

  // A JSX attribute is not a JS string literal: it does not process backslash
  // escapes, so `\"` ends the attribute and the paste is a syntax error.
  it('escapes a quote as an entity, not as a backslash', () => {
    const s = make({ controls: [{ key: 'label', control: { kind: 'text' }, variant: false }] });
    const out = snippet(s, { label: 'Say "hello"' });
    expect(out).toBe('<Button label="Say &quot;hello&quot;" />');
    expect(out).not.toContain('\\');
  });
});
