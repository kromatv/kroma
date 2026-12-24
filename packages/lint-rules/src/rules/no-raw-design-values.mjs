import { defineRule } from '../define-rule.mjs';

const COLOURS = new Set([
  'bg',
  'background',
  'backgroundColor',
  'color',
  'borderColor',
  'borderTopColor',
  'borderBottomColor',
  'borderLeftColor',
  'borderRightColor',
  'outlineColor',
  'shadowColor',
  'tintColor',
  'fill',
  'stroke',
]);
const RADII = new Set([
  'radius',
  'borderRadius',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
]);
const MEASURE = /^-?\d+(?:\.\d+)?(?:px|rem|em|%)?$/;

const LITERALS = {
  Literal: (node) => node.value,
  TemplateLiteral: (node) => (node.expressions.length ? undefined : node.quasis[0].value.cooked),
  UnaryExpression: ({ operator, argument }) =>
    operator === '-' && argument.type === 'Literal' && typeof argument.value === 'number'
      ? -argument.value
      : undefined,
};

function literalOf(node) {
  const value = node?.type === 'JSXExpressionContainer' ? node.expression : node;
  return LITERALS[value?.type]?.(value);
}

function isColour(value) {
  if (value.startsWith('#')) {
    return [4, 5, 7, 9].includes(value.length) && /^#[0-9a-f]+$/i.test(value);
  }
  return /^(?:rgba?|hsla?)\(/i.test(value) && value.endsWith(')');
}

function isRawColour(name, literal) {
  return COLOURS.has(name) && typeof literal === 'string' && isColour(literal.trim());
}

function isMeasure(literal) {
  return typeof literal === 'number' || (typeof literal === 'string' && MEASURE.test(literal));
}

function isRawMetric(name, literal) {
  if (RADII.has(name)) {
    return isMeasure(literal) && Number.parseFloat(String(literal)) !== 0;
  }
  return name === 'fontSize' && isMeasure(literal);
}

export default defineRule(
  'no-raw-design-values',
  {
    description: 'Use design tokens for component colours, radii, and font sizes.',
    why: 'CONVENTIONS.md prohibits raw design values because they bypass theme changes and quietly create a second palette or type scale. Add a missing token instead of copying its current numeric or colour value.',
    scope:
      'Configured UI consumer source files: literal hex/rgb/rgba/hsl/hsla colours in known colour props/properties, plus literal fontSize, radius, and border-radius values. JSX attributes and object properties are inspected, including static template literals and unary negative numbers.',
    repair:
      "Use a palette token such as surface2 or textDim, a named radius token, and a text variant/type role. Where the kit does not resolve a name (a DOM element's style or attribute, an SVG primitive, a canvas), write the token through color(): color('surface2'), never the bare name, which paints nothing there. Add new design decisions to core/tokens before consuming them. Keep token definitions in the excluded token layer.",
    exceptions:
      'Token/core implementation, icon asset data, tests, and fixture files are excluded by config. Zero is allowed as an explicit radius reset. Names like transparent/currentColor and CSS variables are allowed. Computed values, spreads, CSS text, gradients, named CSS colours, and nonliteral expressions are not inspected. No automatic nearest-token guess.',
    verification:
      'Run bun run lint, UI typecheck, and focused component/theme tests. Review both theme palettes and relevant TV sizes. Source: CONVENTIONS.md, A design value is never written raw.',
    invalid: ["const style = { color: '#ffffff', borderRadius: 8 };"],
    valid: ["const style = { color: 'textDim', radius: 'md' };"],
  },
  {
    meta: {
      messages: {
        violation:
          "This raw colour, radius, or font size bypasses the design system. Use the named palette/radius/type token, through color('name') where the kit does not resolve names (a DOM style, an SVG attribute), or add the missing token at its source. Run bun run --cwd packages/lint-rules rules no-raw-design-values for the repair guide.",
      },
    },
    create(context) {
      function check(node, name, value) {
        const literal = literalOf(value);
        if (isRawColour(name, literal) || isRawMetric(name, literal)) {
          context.report({ node, messageId: 'violation' });
        }
      }
      return {
        Property(node) {
          if (node.parent.type !== 'ObjectExpression') {
            return;
          }
          const name = node.computed ? node.key.value : (node.key.name ?? node.key.value);
          check(node.value, name, node.value);
        },
        JSXAttribute(node) {
          if (node.name.type === 'JSXIdentifier') {
            check(node, node.name.name, node.value);
          }
        },
      };
    },
  },
);
