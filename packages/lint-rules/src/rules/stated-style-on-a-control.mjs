import { defineRule } from '../define-rule.mjs';
import { makerOf, nameOf, variableOf } from '../kit-styles.mjs';

const OWN = new Set([':hover', ':focus', ':press', ':disabled']);
const FOLLOWERS = new Set(['Box', 'Row', 'Column', 'Text', 'Icon']);
const HOSTS = new Set(['View', 'Image', 'ScrollView', 'Pressable']);

const keyOf = (property) => property.key?.name ?? property.key?.value ?? '';
const propertiesOf = (node) =>
  node?.type === 'ObjectExpression' ? node.properties.filter((item) => item.key) : [];

const conditionsOf = (entry) =>
  propertiesOf(entry).flatMap((property) =>
    keyOf(property).startsWith('@') ? conditionsOf(property.value) : keyOf(property),
  );

function unseenIn(entry, element) {
  const conditions = conditionsOf(entry);
  const own = conditions.find((key) => OWN.has(key));
  if (own && (FOLLOWERS.has(element) || HOSTS.has(element))) {
    return { messageId: 'unseen', state: own };
  }
  const group = conditions.find((key) => key.startsWith('group:'));
  return group && !FOLLOWERS.has(element) ? { messageId: 'unfollowed', state: group } : null;
}

function entryOf(context, { object, property }) {
  const declarator = variableOf(context, object)?.defs[0]?.node;
  if (declarator?.type !== 'VariableDeclarator') {
    return null;
  }
  return makerOf(context, declarator.init) === 'styles'
    ? propertiesOf(declarator.init.arguments[0]).find((item) => keyOf(item) === property.name)
    : null;
}

const readsIn = (node) =>
  node?.type === 'ArrayExpression'
    ? node.elements.flatMap(readsIn)
    : [node?.type === 'LogicalExpression' ? node.right : node].filter(
        (read) => read?.type === 'MemberExpression' && read.object.type === 'Identifier',
      );

export default defineRule(
  'stated-style-on-a-control',
  {
    description:
      "An entry of styles() that changes in ':hover', ':focus', ':press' or ':disabled' is worn by a control; one that changes in 'group:hover' is worn by a part inside of one.",
    why: 'Only a control knows that it is hovered, focused, pressed or disabled. A box and a text have none of these states, so what the entry says of them never shows, with no error.',
    scope:
      'The style of an element that reads an entry of a styles() set of the same file, alone, in an array or after &&: an own state on a <Box>, <Row>, <Column>, <Text>, <Icon> or a React Native view, a group state anywhere but on one of the first five.',
    repair:
      "Wear the entry on the control, <Focusable style={s.card}>. For a part that changes with the control around it, write 'group:hover' in place of ':hover' and wear it on a <Box>, a <Text> or an <Icon>.",
    exceptions:
      'A recipe of sv(), an entry imported from another file and an entry chosen by a conditional expression are not checked.',
    verification: 'Run bun run lint and bun run --cwd packages/lint-rules test.',
    invalid: [
      "import { styles } from '@kromatv/ui/kit'; const s = styles({ card: { ':hover': { bg: 'tint/8' } } }); const Card = () => <Box style={s.card} />;",
      "import { styles } from '@kromatv/ui/kit'; const s = styles({ card: { 'group:hover': { bg: 'tint/8' } } }); const Card = () => <Focusable style={s.card} />;",
    ],
    valid: [
      "import { styles } from '@kromatv/ui/kit'; const s = styles({ card: { ':hover': { bg: 'tint/8' } } }); const Card = () => <Focusable style={s.card} />;",
      "import { styles } from '@kromatv/ui/kit'; const s = styles({ title: { 'group:hover': { color: 'accent' } } }); const Title = () => <Text style={s.title} />;",
    ],
  },
  {
    meta: {
      messages: {
        unseen:
          "'{{entry}}' changes in '{{state}}', and a <{{element}}> has no state of its own: it never shows. Wear it on the control, <Focusable style={...}>, or write 'group:hover', 'group:focus' or 'group:press' to follow the control around. Run bun run --cwd packages/lint-rules rules stated-style-on-a-control.",
        unfollowed:
          "'{{entry}}' changes in '{{state}}', and a <{{element}}> does not follow the control around: it never shows. Wear it on a <Box>, a <Text> or an <Icon> inside the control. Run bun run --cwd packages/lint-rules rules stated-style-on-a-control.",
      },
    },
    create(context) {
      return {
        "JSXAttribute[name.name='style']"({ parent, value }) {
          const element = parent.name.name;
          for (const read of readsIn(value?.expression)) {
            const unseen = unseenIn(entryOf(context, read)?.value, element);
            if (unseen) {
              const { messageId, state } = unseen;
              const data = { entry: `${read.object.name}.${nameOf(read)}`, state, element };
              context.report({ node: read, messageId, data });
            }
          }
        },
      };
    },
  },
);
