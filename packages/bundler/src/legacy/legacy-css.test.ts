import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { kromaLegacyCss } from './legacy-css';

async function shim(css: string): Promise<string> {
  return (await postcss([kromaLegacyCss()]).process(css, { from: undefined })).css;
}

const squeezed = async (css: string): Promise<string> =>
  (await shim(css)).replace(/\s*([{};:])\s*/g, '$1');

const INSETS =
  '.abs{position:absolute}.l0{left:0px}.r0{right:0}.t0{top:0px}.b0{bottom:0%}.l8{left:8px}';

describe('kromaLegacyCss', () => {
  it('stretches a button pinned by both horizontal insets to the full width', async () => {
    const out = await shim(INSETS);

    expect(out).toContain('button.abs.l0.r0');
    expect(out).toMatch(/button\.abs\.l0\.r0\s*\{\s*width:\s*100%/);
  });

  it('stretches a button pinned by both vertical insets to the full height', async () => {
    const out = await shim(INSETS);

    expect(out).toMatch(/button\.abs\.t0\.b0\s*\{\s*height:\s*100%/);
  });

  it('leaves a non-zero inset out of the stretch', async () => {
    const out = await shim(INSETS);

    expect(out).not.toContain('.l8.r0');
  });

  it('adds nothing to a sheet without absolute positioning', async () => {
    const out = await shim('.l0{left:0}.r0{right:0}');

    expect(out).not.toContain('button');
  });

  it('keeps a one-class gap and marks its class for the runtime shim', async () => {
    const out = await shim('.row{gap:16px 24px}');

    expect(out).toContain('.row{gap:16px 24px}');
    expect(out).toContain('.row[data-kroma-gap-static="16px|24px"]');
  });

  it('marks a row gap and a column gap on their own axis', async () => {
    const out = await shim('.a{row-gap:8px}.b{column-gap:12px}');

    expect(out).toContain('.a[data-kroma-gap-static="8px|"]');
    expect(out).toContain('.b[data-kroma-gap-static="|12px"]');
  });

  it('spaces a gap on a compound selector with margins, as before', async () => {
    const out = await shim('.list > .row{gap:10px}');

    expect(out).toContain('.list > .row > *');
    expect(out).not.toContain('data-kroma-gap-static');
  });

  it('gives each axis of a compound gap its half, a calc() unwrapped first', async () => {
    const out = await squeezed('.a > .b{gap:calc(1px + var(--s, 2px)) 6px}');

    expect(out).toContain('margin-top:calc((1px + var(--s, 2px)) * -.5)');
    expect(out).toContain('margin-left:calc((6px) * -.5)');
    expect(out).toMatch(/> \*\{[^}]*margin-bottom:calc\(\(1px \+ var\(--s, 2px\)\) \* \.5\)/);
  });

  it('leaves the other axis alone for a gap that names one', async () => {
    const rows = await squeezed('.a .b{row-gap:4px}');
    const columns = await squeezed('.a .b{column-gap:4px}');

    expect(rows).not.toMatch(/margin-(left|right)/);
    expect(rows).toContain('margin-top:calc((4px) * .5)');
    expect(columns).not.toMatch(/margin-(top|bottom)/);
    expect(columns).toContain('margin-right:calc((4px) * .5)');
  });

  it('leaves alone a gap no rule holds', async () => {
    expect(await squeezed('@page{gap:4px}')).toBe('@page{gap:4px}');
  });

  it.each([
    ['16 / 9', '56.25%'],
    ['4/3', '75%'],
    ['2', '50%'],
    ['var(--aspect-poster)', '150%'],
  ])('holds a box of %s open with a strut of %s', async (ratio, padding) => {
    const css = `:root{--aspect-poster:2 / 3}.a,.b{color:red;aspect-ratio:${ratio}}`;

    const out = await squeezed(css);

    expect(out).toContain('.a,.b{color:red}');
    expect(out).toContain(
      `.a::before,.b::before{content:"";display:block;padding-bottom:${padding}}`,
    );
  });

  it('drops a rule that only held the ratio', async () => {
    expect(await squeezed('.a{aspect-ratio:1/1}')).toBe(
      '.a::before{content:"";display:block;padding-bottom:100%}',
    );
  });

  it.each(['auto', 'var(--nowhere)'])(
    'leaves a ratio of %s for the compat check',
    async (ratio) => {
      const css = `.a{aspect-ratio:${ratio}}`;

      expect(await squeezed(css)).toBe(css);
    },
  );

  it('leaves alone a ratio no rule holds', async () => {
    expect(await squeezed('@page{aspect-ratio:1/1}')).toBe('@page{aspect-ratio:1/1}');
  });

  it('drops a bare grid display, and the rule when it held nothing else', async () => {
    const out = await squeezed(
      '.a{display:grid}.b{display: inline-grid ;color:red}.c{display:flex}',
    );

    expect(out).toBe('.b{color:red}.c{display:flex}');
  });
});
