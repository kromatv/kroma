import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RuleTester } from 'oxlint/plugins-dev';
import rule from './worklet-reads-above.mjs';

RuleTester.describe = describe;
RuleTester.it = (name, fn) => it(name, fn);
const filename = fileURLToPath(
  new URL('../../../../clients/mobile/src/lib/fixture.ts', import.meta.url),
);
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'ts' } } });
const below = (name) => [{ messageId: 'below', data: { name } }];
const HALF = "export function half(n: number) { 'worklet'; return n / 2; }";
const READS_HALF = "export function shown(n: number) { 'worklet'; return half(n); }";

tester.run('worklet-reads-above', rule, {
  valid: [
    { filename, code: `${HALF}\n${READS_HALF}` },
    { filename, code: `${READS_HALF}\nfunction half(n: number) { return n / 2; }` },
    { filename, code: `function shown(n: number) { return half(n); }\n${HALF}` },
    { filename, code: "function a(half: number) { 'worklet'; return half; }\nconst half = 2;" },
    { filename, code: "function a(o: Sizes) { 'worklet'; return o.half; }\nconst half = 2;" },
    { filename, code: "function a() { 'worklet'; const half = 1; return half; }\nconst half = 2;" },
    { filename, code: "function again(n: number) { 'worklet'; return n ? again(n - 1) : 0; }" },
    { filename, code: `const plain = () => STEP;\n${HALF}\nconst STEP = 4;` },
    { filename, code: `${HALF}\nconst plain = () => STEP;\nconst STEP = 4;` },
    { filename, code: `${HALF}\nexport { half as again };\nexport * from './sizes';` },
    { filename, code: 'let last;\nexport default function a() { return last; }' },
  ],
  invalid: [
    { filename, code: `${READS_HALF}\n${HALF}`, errors: below('half') },
    { filename, code: `${READS_HALF}\nconst half = (n: number) => n / 2;`, errors: below('half') },
    { filename, code: `${READS_HALF}\nclass half {}`, errors: below('half') },
    {
      filename,
      code: "const a = () => { 'worklet'; return STEP; };\nconst STEP = 4;",
      errors: below('STEP'),
    },
    {
      filename,
      code: "export default function a() { 'worklet'; return STEP; }\nconst STEP = 4;",
      errors: below('STEP'),
    },
  ],
});
