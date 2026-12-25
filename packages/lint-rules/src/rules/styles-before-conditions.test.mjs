import { describe, it } from 'node:test';
import { RuleTester } from 'oxlint/plugins-dev';
import rule from './styles-before-conditions.mjs';

RuleTester.describe = describe;
RuleTester.it = (name, fn) => it(name, fn);
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const late = (name, condition) => [{ messageId: 'late', data: { name, condition } }];
tester.run('styles-before-conditions', rule, {
  valid: [
    "styles({ card: { p: 12, '@md': { p: 16 }, ':hover': { bg: 'accent' } } });",
    "styles({ card: { ':hover': { bg: 'accent' }, '@md': { p: 16 }, 'group:hover': { p: 4 } } });",
    "styles({ card: { ':hover': { bg: 'accent' }, ...shared } });",
    "const media = { '@media print': 1, color: 2 };",
    'const plain = { hover: 1, p: 2 };',
  ],
  invalid: [
    {
      code: "styles({ card: { ':hover': { bg: 'accent' }, p: 12, '@md': { p: 16 }, m: 4 } });",
      output: "styles({ card: { p: 12, m: 4, ':hover': { bg: 'accent' }, '@md': { p: 16 } } });",
      errors: late('p', ':hover'),
    },
    {
      code: "styles({ card: { '@md': { ':hover': { p: 1 }, gap: 2 } } });",
      output: "styles({ card: { '@md': { gap: 2, ':hover': { p: 1 } } } });",
      errors: late('gap', ':hover'),
    },
    {
      code: "styles({ card: { ...shared, 'group:hover': { p: 1 }, gap: 2 } });",
      errors: late('gap', 'group:hover'),
    },
    {
      code: "styles({ card: { ':hover': { p: 1 }, /* half */ gap: 2 } });",
      errors: late('gap', ':hover'),
    },
  ],
});
