const requiredText = ['description', 'why', 'scope', 'repair', 'exceptions', 'verification'];

const isText = (value) =>
  typeof value === 'string' && value.trim() !== '' && !/^\s*TODO\s*:/.test(value);

const areExamples = (value) => Array.isArray(value) && value.length > 0 && value.every(isText);

function checkGuidance(name, guidance) {
  const vague = requiredText.find((field) => !isText(guidance[field]));
  if (vague) {
    throw new Error(`${name}: guidance.${vague} must explain the rule.`);
  }
  const bare = ['valid', 'invalid'].find((kind) => !areExamples(guidance[kind]));
  if (bare) {
    throw new Error(`${name}: guidance.${bare} must contain code examples.`);
  }
}

const isImplemented = ({ create, meta }) =>
  typeof create === 'function' && Object.keys(meta?.messages ?? {}).length > 0;

export function defineRule(name, guidance, implementation) {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) {
    throw new Error(`Invalid rule name: ${name}`);
  }
  checkGuidance(name, guidance);
  if (!isImplemented(implementation)) {
    throw new Error(`${name}: provide create() and meta.messages.`);
  }
  return {
    ...implementation,
    guidance: { ...guidance, id: `kroma/${name}` },
    meta: {
      type: 'problem',
      schema: [],
      ...implementation.meta,
      docs: {
        description: guidance.description,
        url: `https://github.com/kromatv/kroma/blob/main/packages/lint-rules/README.md#${name}`,
      },
    },
  };
}
