/** What an identifier or a string that stands for one says. */
export const spelled = (node) => node.name ?? String(node.value);

/** A property's name, or nothing where an expression works it out. */
export const keyName = ({ computed, key }) =>
  computed && key.type !== 'Literal' ? '' : spelled(key);

/** The variable an identifier reads, from its own scope outwards, or null. */
export function variableOf(context, identifier) {
  for (let scope = context.sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    if (variable) {
      return variable;
    }
  }
  return null;
}
