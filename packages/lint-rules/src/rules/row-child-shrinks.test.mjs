import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RuleTester } from 'oxlint/plugins-dev';
import rule from './row-child-shrinks.mjs';

RuleTester.describe = describe;
RuleTester.it = (name, fn) => it(name, fn);
const filename = fileURLToPath(
  new URL('../../../../packages/admin/src/features/fixture.tsx', import.meta.url),
);
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const stuck = [{ messageId: 'stuck' }];
tester.run('row-child-shrinks', rule, {
  valid: [
    { filename, code: 'const n = <Row><Box flex minW={0} /><Switch /></Row>;' },
    { filename, code: 'const n = <Row><Box shrink={1} minW={0} /></Row>;' },
    { filename, code: 'const n = <Box row><Text lines={1} shrink={1} minW={0} /></Box>;' },
    { filename, code: 'const n = <Row><Box {...cell} minW={0} /></Row>;' },
    { filename, code: 'const n = <Box><Box minW={0} /></Box>;' },
    { filename, code: 'const n = <Box row={false}><Box minW={0} /></Box>;' },
    { filename, code: 'const n = <Row><Box minW={8} /></Row>;' },
    { filename, code: 'const n = <Table.Row><Table.Cell minW={0} /></Table.Row>;' },
    { filename, code: 'const n = <Box minW={0} />;' },
    { filename, code: 'const n = <svg:Row><Box minW={0} /></svg:Row>;' },
  ],
  invalid: [
    { filename, code: 'const n = <Row between><Box minW={0} /><Switch /></Row>;', errors: stuck },
    { filename, code: 'const n = <Box row><Text lines={1} minW={0} /></Box>;', errors: stuck },
    { filename, code: 'const n = <Box row={true}><Box grow={1} minW={0} /></Box>;', errors: stuck },
    { filename, code: 'const n = <Row>{open ? <Row minW={0} /> : null}</Row>;', errors: stuck },
    { filename, code: 'const n = <Row>{open && <Box minW={0} />}</Row>;', errors: stuck },
  ],
});
