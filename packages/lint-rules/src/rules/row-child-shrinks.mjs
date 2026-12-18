import { defineRule } from '../define-rule.mjs';

const PASS_THROUGH = new Set([
  'JSXExpressionContainer',
  'ConditionalExpression',
  'LogicalExpression',
  'ParenthesizedExpression',
]);
const SHRINKS = new Set(['shrink', 'flex']);

function nameOf(node) {
  if (node.type === 'JSXIdentifier') {
    return node.name;
  }
  return node.type === 'JSXMemberExpression' ? `${nameOf(node.object)}.${node.property.name}` : '';
}

function attribute(opening, name) {
  return opening.attributes.find((item) => item.type === 'JSXAttribute' && item.name.name === name);
}

function isZero(item) {
  const value = item?.value;
  return value?.type === 'JSXExpressionContainer' && value.expression.type === 'Literal'
    ? value.expression.value === 0
    : false;
}

function isOn(item) {
  if (!item) {
    return false;
  }
  const value = item.value;
  return (
    value === null || (value.type === 'JSXExpressionContainer' && value.expression.value === true)
  );
}

function parentElement(element) {
  let node = element.parent;
  while (node && PASS_THROUGH.has(node.type)) {
    node = node.parent;
  }
  return node?.type === 'JSXElement' ? node : null;
}

function laysOutARow(element) {
  const opening = element?.openingElement;
  return opening ? nameOf(opening.name) === 'Row' || isOn(attribute(opening, 'row')) : false;
}

function mayShrink(opening) {
  return opening.attributes.some(
    (item) => item.type === 'JSXSpreadAttribute' || SHRINKS.has(item.name.name),
  );
}

export default defineRule(
  'row-child-shrinks',
  {
    description:
      'A child of a row that sets minW={0} also says it may shrink: shrink={1}, or flex when it should take the room left.',
    why: 'A React Native view never shrinks unless told: flexShrink is 0 on Yoga and on react-native-web, where CSS would have made it 1. minW={0} is the CSS half of the idiom and does nothing alone, so the long label it was written for keeps its full width and pushes the switch, the button or the value beside it off the screen on a phone, while the text it should have truncated is the one thing that never shrinks.',
    scope:
      'Files under packages/ui/src/components, packages/tv/src, packages/admin/src, packages/app/src, packages/module-sdk/src, packages/workbench/src, the clients, apps/kit/src and the module frontends (configured in .oxlintrc.json): a JSX element with minW={0} and no shrink, flex or spread props whose parent element is a <Row> or a box with the row prop, reached directly or through a condition.',
    repair:
      'Add shrink={1} where the child keeps its own width until the row runs out of room, or write flex where it takes whatever the row leaves (the label before a switch). Keep minW={0} only on the web side of a text that must truncate inside it.',
    exceptions:
      'A child given its props by a spread is skipped, since the spread may carry shrink. A row built by a component other than <Row> or the row prop (a ListRow, a table row) is not recognised. Tests and declaration files are not checked.',
    verification:
      'Run bun run lint, then render the screen at 390 px wide with the longest strings in its catalog: every control on the row stays on the screen.',
    invalid: [
      'const node = <Row between><Box minW={0}><Text>{label}</Text></Box><Switch /></Row>;',
      'const node = <Box row><Text lines={1} minW={0}>{name}</Text><Badge /></Box>;',
    ],
    valid: [
      'const node = <Row between><Box flex minW={0}><Text>{label}</Text></Box><Switch /></Row>;',
      'const node = <Box row><Text lines={1} shrink={1} minW={0}>{name}</Text><Badge /></Box>;',
    ],
  },
  {
    meta: {
      messages: {
        stuck:
          'minW={0} alone lets nothing shrink: a view is flexShrink 0 in React Native, so this child keeps its full width and pushes its siblings off a phone screen. Add shrink={1}, or flex to take the room left. Run bun run --cwd packages/lint-rules rules row-child-shrinks.',
      },
    },
    create(context) {
      return {
        JSXOpeningElement(node) {
          if (!isZero(attribute(node, 'minW')) || mayShrink(node)) {
            return;
          }
          if (laysOutARow(parentElement(node.parent))) {
            context.report({ node, messageId: 'stuck' });
          }
        },
      };
    },
  },
);
