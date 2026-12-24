import { defineRule } from '../define-rule.mjs';

const isWorklet = (node) =>
  node?.body?.type === 'BlockStatement' &&
  node.body.body.some(({ directive }) => directive === 'worklet');

const declarationIn = (statement) =>
  statement.type.startsWith('Export') ? statement.declaration : statement;

const valuesOf = (declaration) =>
  declaration?.type === 'VariableDeclaration'
    ? declaration.declarations.map(({ init }) => init)
    : [declaration];

const workletsOf = (program) =>
  program.body.flatMap((statement) => valuesOf(declarationIn(statement))).filter(isWorklet);

const HELD = { Variable: () => true, ClassName: () => true, FunctionName: isWorklet };

const waitsForItsLine = ({ type, node }) => HELD[type]?.(node) === true;

function readsBelow({ defs, references }, worklets) {
  const [definition] = defs;
  if (!definition || !waitsForItsLine(definition)) {
    return [];
  }
  const above = worklets.filter(({ end }) => end < definition.node.start);
  return references
    .map(({ identifier }) => identifier)
    .filter((read) => above.some(({ start, end }) => start < read.start && read.start < end));
}

export default defineRule(
  'worklet-reads-above',
  {
    description: 'Declare what a module-level worklet reads above it.',
    why: 'The worklets plugin turns each worklet into a constant that captures what it reads as soon as its line runs. A worklet, a constant or a class declared below it has no value yet, so the module throws as it loads and the app closes at launch. Unit tests do not run that plugin and pass.',
    scope:
      "Module-level functions, arrows included, whose body starts with the 'worklet' directive, and what they read at the module's level.",
    repair: 'Move the declaration the message names above the worklet that reads it.',
    exceptions:
      'A plain function declared below is allowed: it is hoisted. Callbacks made worklets by a hook such as useAnimatedStyle capture when the component renders, and are not inspected. Two worklets that call each other cannot be ordered: make them one.',
    verification:
      'Run bun run lint, then start the phone app: a module that throws as it loads leaves a blank screen.',
    invalid: [
      "function a() { 'worklet'; return b(); } function b() { 'worklet'; return 1; }",
      "function a() { 'worklet'; return STEP; } const STEP = 4;",
    ],
    valid: ["function b() { 'worklet'; return 1; } function a() { 'worklet'; return b(); }"],
  },
  {
    meta: {
      messages: {
        below:
          '`{{name}}` is declared below the worklet that reads it, so the built app throws as it loads. Move it above. Run bun run --cwd packages/lint-rules rules worklet-reads-above for repair steps.',
      },
    },
    create(context) {
      return {
        Program(program) {
          const worklets = workletsOf(program);
          const reads = context.sourceCode.scopeManager.scopes
            .filter(({ block }) => block === program)
            .flatMap(({ variables }) => variables)
            .flatMap((variable) => readsBelow(variable, worklets));
          for (const read of reads) {
            context.report({ node: read, messageId: 'below', data: { name: read.name } });
          }
        },
      };
    },
  },
);
