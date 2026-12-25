import { defineRule } from '../define-rule.mjs';

const CONDITION = /^(?:@(?:md|lg|tv)|:(?:hover|focus|press|disabled)|group:(?:hover|focus|press))$/;

const isCondition = ({ key }) => CONDITION.test(key?.value ?? '');

const nameOf = ({ key }) => key.name ?? key.value;

function reordered({ sourceCode }, properties) {
  const [first] = properties;
  const last = properties.at(-1);
  const all = [
    ...properties.filter((item) => !isCondition(item)),
    ...properties.filter(isCondition),
  ];
  const text = all.map((item) => sourceCode.getText(item)).join(', ');
  return (fixer) => fixer.replaceTextRange([first.range[0], last.range[1]], text);
}

const hasComments = ({ sourceCode }, node) => /\/[/*]/.test(sourceCode.getText(node));

export default defineRule(
  'styles-before-conditions',
  {
    description: 'Write the styles of an entry first, then the blocks that change them.',
    why: "A style reads from top to bottom: what it is, then what changes it. A value written under a ':hover' or an '@md' block is easy to miss, and looks as if the block could not change it.",
    scope:
      "Any object with a condition key ('@md', '@lg', '@tv', ':hover', ':focus', ':press', ':disabled', 'group:hover', 'group:focus', 'group:press') followed by a named property that is not one.",
    repair:
      'Move the property above the first condition. bun run check:fix does it, except in an object that holds a comment.',
    exceptions: 'A spread keeps its place, because moving it would change what it covers.',
    verification: 'Run bun run lint and bun run --cwd packages/lint-rules test.',
    invalid: ["const s = styles({ card: { ':hover': { bg: 'surface2' }, p: 12 } });"],
    valid: ["const s = styles({ card: { p: 12, ':hover': { bg: 'surface2' } } });"],
  },
  {
    meta: {
      type: 'suggestion',
      fixable: 'code',
      messages: {
        late: "'{{name}}' comes after '{{condition}}': write the styles first, then the conditions that change them. Run bun run --cwd packages/lint-rules rules styles-before-conditions.",
      },
    },
    create(context) {
      return {
        ObjectExpression(node) {
          const { properties } = node;
          const at = properties.findIndex(isCondition);
          const late = properties.find(
            (item, index) => at !== -1 && index > at && item.key && !isCondition(item),
          );
          if (!late) {
            return;
          }
          const isKept = hasComments(context, node) || properties.some((item) => !item.key);
          context.report({
            node: late,
            messageId: 'late',
            data: { name: nameOf(late), condition: properties[at].key.value },
            fix: isKept ? null : reordered(context, properties),
          });
        },
      };
    },
  },
);
