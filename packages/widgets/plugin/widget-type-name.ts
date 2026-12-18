/** The native type a widget kind is declared as, in Swift and in Kotlin: `up-next`
 * is `UpNextWidget`. */
export function widgetTypeName(kind: string): string {
  const words = kind.split('-').filter(Boolean);
  return `${words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('')}Widget`;
}
