/** The estree of `name: value`. */
export const property = (name, value) => ({
  type: 'Property',
  kind: 'init',
  method: false,
  shorthand: false,
  computed: false,
  key: { type: 'Identifier', name },
  value,
});

/** The estree of a literal. */
export const literal = (value) => ({ type: 'Literal', value });

/** The estree of `() => body`. */
export const arrow = (body) => ({
  type: 'ArrowFunctionExpression',
  id: null,
  expression: true,
  generator: false,
  async: false,
  params: [],
  body,
});

const program = (statement) => ({ type: 'Program', sourceType: 'module', body: [statement] });

/** The JSX attribute `name={expression}`, written as `code`. */
export const attributeOf = (name, expression, code) => ({
  type: 'mdxJsxAttribute',
  name,
  value: {
    type: 'mdxJsxAttributeValueExpression',
    value: code,
    data: { estree: program({ type: 'ExpressionStatement', expression }) },
  },
});

/** The document block `export const name = init`. */
export const namedExport = (name, init) => ({
  type: 'mdxjsEsm',
  value: '',
  data: {
    estree: program({
      type: 'ExportNamedDeclaration',
      specifiers: [],
      source: null,
      declaration: {
        type: 'VariableDeclaration',
        kind: 'const',
        declarations: [{ type: 'VariableDeclarator', id: { type: 'Identifier', name }, init }],
      },
    }),
  },
});
