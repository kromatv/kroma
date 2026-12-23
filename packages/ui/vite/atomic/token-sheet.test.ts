import { describe, expect, it } from 'vitest';
import { RuleSheet } from './sheet.ts';
import { type BundleAsset, assetNames, landRules } from './token-sheet.ts';

const TOKENS = ':root{--kroma-bg:#000}';
const RULE = '.a{color:red}';

function rules(): RuleSheet {
  const sheet = new RuleSheet();
  sheet.add([{ group: 1, css: RULE }]);
  return sheet;
}

const file = (fileName: string, source: unknown, type = 'asset'): BundleAsset => ({
  fileName,
  source,
  type,
});

const land = (asset: BundleAsset) => ({ landed: landRules(rules(), { a: asset }), asset });

describe('landRules', () => {
  it('appends the rules to the token stylesheet, whether it came as text or as bytes', () => {
    const expected = `${TOKENS}\n${RULE}\n`;

    expect(land(file('a.css', TOKENS))).toMatchObject({
      landed: true,
      asset: { source: expected },
    });
    expect(land(file('a.css', new TextEncoder().encode(TOKENS)))).toMatchObject({
      landed: true,
      asset: { source: expected },
    });
  });

  it.each([
    ['a stylesheet with no token', file('a.css', '.b{}')],
    ['a script that quotes one', file('a.js', TOKENS)],
    ['a chunk', file('a.css', TOKENS, 'chunk')],
    ['an asset with no text', file('a.css', undefined)],
  ])('leaves %s as it was', (_what, asset) => {
    const { source } = asset;

    expect(land(asset).landed).toBe(false);
    expect(asset.source).toBe(source);
  });
});

describe('assetNames', () => {
  it('names the token stylesheet after the rules it will carry, and no other asset', () => {
    const name = assetNames(rules(), 'x/[name]-[hash][extname]');

    expect(name({ source: TOKENS })).toMatch(/^x\/\[name\]-[\w-]+-\[hash\]\[extname\]$/);
    expect(name({ source: '.b{}' })).toBe('x/[name]-[hash][extname]');
  });

  it('keeps the name the target chose when there is no rule to carry', () => {
    const name = assetNames(new RuleSheet(), () => 'own-[hash].css');

    expect(name({ source: TOKENS })).toBe('own-[hash].css');
  });
});
