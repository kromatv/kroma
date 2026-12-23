import { dedent } from './dedent.mjs';

function shownRender(expression) {
  if (expression.type !== 'ArrowFunctionExpression' || expression.params.length > 0) {
    return expression;
  }
  return expression.body.type === 'BlockStatement' ? expression : expression.body;
}

function declarationOf(statement) {
  const declared = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
  return declared?.type === 'VariableDeclaration' ? declared : null;
}

function definitionIn(declaration) {
  for (const declared of declaration.declarations) {
    if (declared.id.type !== 'Identifier' || declared.id.name !== 'story') {
      continue;
    }
    const init = declared.init;
    const definition = init?.type === 'CallExpression' ? init.arguments[0] : init;
    return definition?.type === 'ObjectExpression' ? definition : null;
  }
  return null;
}

function storyDefinition(body) {
  for (const statement of body) {
    const declaration = declarationOf(statement);
    if (declaration) {
      return definitionIn(declaration);
    }
  }
  return null;
}

function renderProperty(definition) {
  for (const entry of definition.properties) {
    if (entry.type !== 'Property' || entry.key.type !== 'Identifier') {
      continue;
    }
    if (entry.key.name === 'render') {
      return entry.value;
    }
  }
  return null;
}

/**
 * The source of the declaration's own `render`, for the code drawer: the story
 * is `export const story = defineStory({ ... })` in one of the document's ESM
 * blocks, whose estree carries document offsets.
 *
 * A parameterless arrow is ceremony that binds nothing, so a reader gets its
 * body; one that takes the args is kept whole, because the parameter is where
 * the controls reach the JSX.
 */
export function renderCode(tree, doc) {
  for (const node of tree.children) {
    if (node.type !== 'mdxjsEsm' || !node.data?.estree) {
      continue;
    }
    const definition = storyDefinition(node.data.estree.body);
    if (!definition) {
      continue;
    }
    const value = renderProperty(definition);
    if (!value) {
      return undefined;
    }
    const shown = shownRender(value);
    return dedent(doc.slice(shown.start, shown.end).trim());
  }
  return undefined;
}
