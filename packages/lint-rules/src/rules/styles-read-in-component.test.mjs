import { describe, it } from 'node:test';
import { RuleTester } from 'oxlint/plugins-dev';
import rule from './styles-read-in-component.mjs';

RuleTester.describe = describe;
RuleTester.it = (name, fn) => it(name, fn);
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const SET = "import { styles } from '@kromatv/ui/kit'; const s = styles({ row: { p: 4 } });";
const RECIPE = "import { sv } from '#ui/core'; export const v = sv({ base: { p: 4 } });";
const unbound = (name) => [{ messageId: 'unbound', data: { name } }];
tester.run('styles-read-in-component', rule, {
  valid: [
    `${SET} const Row = () => <Box style={s.row} />;`,
    `${SET} export function Row() { return list.map((at) => <Box key={at} style={s.row} />); }`,
    `${SET} const Row = memo(() => <Box style={s.row} />);`,
    `${SET} const Row = React.forwardRef(function (props, ref) { return <Box style={s.row} />; });`,
    `${SET} const Row = createCallable<Props>(() => <Box style={s.row} />, 400);`,
    `${SET} const useRow = (() => s.row) as Hook;`,
    `${SET} const rowOf = (scope) => resolveStyles(s, scope).row;`,
    `${SET} type Names = keyof typeof s; export { s };`,
    `${SET} const rowOf = (s) => s.row;`,
    `${RECIPE} const Go = () => <Box style={v().root} />;`,
    `${RECIPE} export const kinds = v.options.kind; export const all = { v };`,
    `${RECIPE} const bound = (go) => useSv(v)(go);`,
    `${RECIPE} register(v);`,
    "import { styles } from './mine'; const s = styles({}); export const row = s.row;",
    'const s = styles({}); export const row = s.row;',
    "import { styles } from '#ui/core'; const rowOf = () => { const s = styles({}); return s.row; };",
  ],
  invalid: [
    { code: `${SET} const rowOf = (on) => [s.row, on];`, errors: unbound('s') },
    { code: `${SET} export const ROW = s.row;`, errors: unbound('s') },
    { code: `${SET} function Row({ look = s.row }) { return look; }`, errors: unbound('s') },
    { code: `${SET} export const Story = { render: () => s.row };`, errors: unbound('s') },
    { code: `${SET} const rows = list(() => s.row);`, errors: unbound('s') },
    { code: `${RECIPE} const paint = (go) => v(go).root;`, errors: unbound('v') },
    {
      code: "import { svFor } from '#ui/core'; const v = svFor<Slots>()({}); const paint = () => v();",
      errors: unbound('v'),
    },
  ],
});
