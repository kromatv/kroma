import { Parser } from 'acorn';
import jsx from 'acorn-jsx';
import { dedent } from './dedent.mjs';
import { arrow } from './estree.mjs';

const parser = Parser.extend(jsx());

/** Whether a child of a scene is its take rather than its prose. */
export const isTake = (child) =>
  child.type === 'mdxJsxFlowElement' || child.type === 'mdxFlowExpression';

/**
 * One take: which prop it becomes, the expression behind it, and its source.
 *
 * A JSX child is re-read as an expression, because at this stage it is still
 * markdown AST: the estree the injected export needs does not exist yet.
 */
export function takeOf(child, doc, fail) {
  return child.type === 'mdxJsxFlowElement'
    ? fixedTake(child, doc, fail)
    : liveTake(child, doc, fail);
}

function fixedTake({ position }, doc, fail) {
  const code = dedent(doc.slice(position.start.offset, position.end.offset));
  try {
    const parsed = parser.parseExpressionAt(code, 0, { ecmaVersion: 'latest' });
    return { name: 'example', expression: arrow(parsed), code };
  } catch {
    return fail(
      'a fixed take is one JSX element (markdown inside it has no meaning on the canvas)',
    );
  }
}

const expressionIn = ({ data }) => data?.estree?.body[0]?.expression;

function liveTake(child, doc, fail) {
  const written = expressionIn(child);
  if (written?.type === 'ArrowFunctionExpression') {
    return fail('wrap a live take in `story.take(...)`, which types its args');
  }
  const expression = isTypedTake(written) ? written.arguments[0] : undefined;
  if (expression?.type !== 'ArrowFunctionExpression' || expression.params.length === 0) {
    return fail('a live take is an arrow reading the args: {story.take((args) => ...)}');
  }
  const code = dedent(doc.slice(expression.start, expression.end).trim());
  return { name: 'render', expression, code };
}

function isTypedTake(expression) {
  return (
    expression?.type === 'CallExpression' &&
    expression.callee.type === 'MemberExpression' &&
    expression.callee.property.name === 'take' &&
    expression.arguments.length === 1
  );
}
