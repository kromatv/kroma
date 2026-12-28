/** The size of the largest icon a registry lists, in bytes. */
export const ICON_MAX_BYTES = 64 * 1024;

const ACTIVE_SVG = [
  /<(?:script|foreignobject|iframe|embed|object)/i,
  /\son[a-z]+\s*=/i,
  /javascript:/i,
  /(?:href|src)\s*=\s*["']?(?!#)[^\s"'>]/i,
];

/** Whether `text` is an SVG that only draws: no script, no event handler, no
 *  embedded document and no reference outside itself. */
export function isStillSvg(text: string): boolean {
  return (
    /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text) &&
    !ACTIVE_SVG.some((pattern) => pattern.test(text))
  );
}
