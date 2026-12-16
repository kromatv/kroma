/** The rules of `sheet`, or none for a cross-origin sheet the browser will not let a script read. */
export function readableRules(sheet: CSSStyleSheet): CSSRule[] {
  try {
    return Array.from(sheet.cssRules);
  } catch {
    return [];
  }
}
