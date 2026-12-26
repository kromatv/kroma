import { defineRule } from '../define-rule.mjs';
import { spelled, variableOf } from '../names.mjs';

const WHOLE = new Set(['ImportDefaultSpecifier', 'ImportNamespaceSpecifier']);

const isWholeReact = ({ node, parent }) =>
  parent?.source?.value === 'react' && WHOLE.has(node.type);

export default defineRule(
  'no-react-forward-ref',
  {
    description: 'Use a plain function component with ref as a prop instead of React forwardRef.',
    why: 'CODE_STYLE.md requires ref as a prop. React effect events inside forwardRef wrappers can keep the closure captured at mount in this project, leaving callbacks stale.',
    scope:
      'Named forwardRef imports and re-exports from react, plus forwardRef member access on default or namespace React imports, including aliases and computed string properties.',
    repair:
      'Accept ref in the component props and render a plain function component. Use React.Ref<T> or ComponentPropsWithRef for the ref type. When memoization requires a stable fresh callback, use useStableCallback from #ui/lib/parts/stable-callback. Update callers and verify ref attachment.',
    exceptions:
      'Unrelated functions named forwardRef and shadowed React bindings are allowed. CommonJS and indirect aliases are not inspected. No automatic fix: changing wrapper signatures and props requires typechecking callers.',
    verification:
      'Run bun run lint and the component workspace typecheck, then test ref attachment and callback freshness after a rerender. Source: CODE_STYLE.md, Beyond comments.',
    invalid: [
      "import { forwardRef as wrap } from 'react';",
      "import * as React from 'react'; React.forwardRef(render);",
    ],
    valid: [
      "import type { Ref } from 'react'; export function Input({ ref }: { ref?: Ref<HTMLInputElement> }) { return <input ref={ref} />; }",
    ],
  },
  {
    meta: {
      messages: {
        forwardRef:
          'React forwardRef violates the ref-as-prop contract and can retain stale effect-event closures. Use a plain function component accepting ref in props. Run bun run --cwd packages/lint-rules rules no-react-forward-ref for types and verification.',
      },
    },
    create(context) {
      function report(node) {
        context.report({ node, messageId: 'forwardRef' });
      }
      return {
        ImportDeclaration(node) {
          if (node.source.value !== 'react') {
            return;
          }
          for (const specifier of node.specifiers) {
            if (
              specifier.type === 'ImportSpecifier' &&
              spelled(specifier.imported) === 'forwardRef'
            ) {
              report(specifier);
            }
          }
        },
        ExportNamedDeclaration(node) {
          if (node.source?.value !== 'react') {
            return;
          }
          for (const specifier of node.specifiers) {
            if (spelled(specifier.local) === 'forwardRef') {
              report(specifier);
            }
          }
        },
        MemberExpression(node) {
          const property = node.computed ? node.property.value : node.property.name;
          if (property !== 'forwardRef' || node.object.type !== 'Identifier') {
            return;
          }
          const definitions = variableOf(context, node.object)?.defs ?? [];
          if (definitions.some(isWholeReact)) {
            report(node);
          }
        },
      };
    },
  },
);
