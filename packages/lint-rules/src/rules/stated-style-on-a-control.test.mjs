import { describe, it } from 'node:test';
import { RuleTester } from 'oxlint/plugins-dev';
import rule from './stated-style-on-a-control.mjs';

RuleTester.describe = describe;
RuleTester.it = (name, fn) => it(name, fn);
const tester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });
const SET = `import { styles } from '@kromatv/ui/kit';
const s = styles({
  still: { p: 4, '@md': { p: 8 } },
  card: { p: 4, bg: 'surface1', ':hover': { bg: 'surface2' } },
  tile: { ':focus': { bg: 'tint/8' } },
  row: { p: 4, '@md': { ':press': { opacity: 0.8 } } },
  title: { color: 'text', 'group:hover': { color: 'accent' } },
});`;
const unseen = (entry, state, element) => [
  { messageId: 'unseen', data: { entry, state, element } },
];
const unfollowed = (element) => [
  { messageId: 'unfollowed', data: { entry: 's.title', state: 'group:hover', element } },
];
tester.run('stated-style-on-a-control', rule, {
  valid: [
    `${SET} const Card = () => <Focusable style={s.row} />;`,
    `${SET} const Card = () => <Row style={s.title} />;`,
    `${SET} const Card = () => <Icon name="play" style={s.title} />;`,
    `${SET} const Card = () => <Focusable style={s.card} />;`,
    `${SET} const Card = () => <Focusable style={[s.still, s.tile]} />;`,
    `${SET} const Card = () => <Box style={s.still} />;`,
    `${SET} const Card = () => <Box style={[s.still, on && s.still]} />;`,
    `${SET} const Card = () => <Box style={s.missing} />;`,
    `${SET} const Card = () => <Box card={s.card} style={flat} />;`,
    `${SET} const Card = ({ s }) => <Box style={s.card} />;`,
    "import { s } from './mine'; const Card = () => <Box style={s.card} />;",
    "const s = styles({ card: { ':hover': { p: 4 } } }); const Card = () => <Box style={s.card} />;",
  ],
  invalid: [
    {
      code: `${SET} const Card = () => <Column style={s.row} />;`,
      errors: unseen('s.row', ':press', 'Column'),
    },
    {
      code: `${SET} const Card = () => <Focusable style={s.title} />;`,
      errors: unfollowed('Focusable'),
    },
    {
      code: `${SET} const Card = () => <View style={s.title} />;`,
      errors: unfollowed('View'),
    },
    {
      code: `${SET} const Card = () => <Box style={s.card} />;`,
      errors: unseen('s.card', ':hover', 'Box'),
    },
    {
      code: `${SET} const Card = () => <Text style={[s.still, s.tile]} />;`,
      errors: unseen('s.tile', ':focus', 'Text'),
    },
    {
      code: `${SET} const Card = () => <Row style={on && s.tile} />;`,
      errors: unseen('s.tile', ':focus', 'Row'),
    },
  ],
});
