import { variableOf } from './names.mjs';

const KIT = /^(?:#ui\/core(?:\/(?:styles|recipe))?|@kromatv\/ui(?:\/kit)?)$/;
const MAKERS = new Set(['styles', 'sv', 'svFor']);

export const nameOf = (node) => node?.property?.name ?? node?.name;

const callee = (node) => (node?.type === 'CallExpression' ? node.callee : null);

function kitImport(context, identifier) {
  const definition = variableOf(context, identifier)?.defs[0];
  const imported = definition?.type === 'ImportBinding' ? definition : null;
  return KIT.test(imported?.parent.source.value ?? '') ? nameOf(imported.node.imported) : null;
}

export function makerOf(context, init) {
  const called = callee(init);
  const maker = callee(called) ?? called;
  const name = maker?.type === 'Identifier' ? kitImport(context, maker) : null;
  return MAKERS.has(name) ? name : null;
}
