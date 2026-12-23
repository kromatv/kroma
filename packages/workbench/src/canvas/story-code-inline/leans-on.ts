const BETWEEN_PATHS = /[^\w$.]+/;

function rootsOf(expression: string): (string | undefined)[] {
  return expression.split(BETWEEN_PATHS).map((path) => path.split('.')[0]);
}

/** Whether an expression needs one of `names`, or spreads something whose props
 * the markup never names. `props.a` needs `props`, and not `a`. */
function leansOn(expression: string, names: readonly string[]): boolean {
  const roots = rootsOf(expression);
  return expression.startsWith('...') || names.some((name) => roots.includes(name));
}

export { leansOn };
