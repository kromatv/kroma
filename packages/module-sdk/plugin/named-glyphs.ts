/** The kit's icon source with every icon of `names` (`IconArrowUp`) and none of
 *  the drawings: an icon draws an empty `svg` under the class Tabler gives it
 *  (`tabler-icon-arrow-up`), which is what a test reads. */
export function namedGlyphs(names: readonly string[]): string {
  const known = names.filter((name) => /^Icon[A-Z0-9]/.test(name) && name !== 'IconProps');
  return `
import icon from '@tabler/icons-react/dist/esm/createReactComponent.mjs';

const slugOf = (name) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([a-zA-Z])(\\d)/g, '$1-$2').toLowerCase();

const NAMES = ${JSON.stringify(known.map((name) => name.slice('Icon'.length)).join(' '))};

export const EXPORTS = Object.fromEntries(
  NAMES.split(' ').map((name) => [\`Icon\${name}\`, icon('outline', slugOf(name), name, [])]),
);

export const FALLBACK = EXPORTS.IconHelpCircle;
`;
}
