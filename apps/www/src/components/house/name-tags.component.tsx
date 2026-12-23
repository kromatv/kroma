import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import type { CSSProperties, RefObject } from 'react';
import { COLOR_OF, type HouseName } from '#site/lib/house/plan';
import { AT_REST, type Place } from '#site/lib/house/at-rest';
import { m } from '#site/paraglide/messages';

export type Tags = RefObject<Map<HouseName, HTMLElement>>;

const TAGS = [
  { name: 'server', label: m.home_house_server, place: 'house-tag' },
  {
    name: 'television',
    label: m.home_house_television,
    place: 'house-tag house-tag-room',
    color: COLOR_OF.television,
  },
  {
    name: 'tablet',
    label: m.home_house_tablet,
    place: 'house-tag house-tag-room',
    color: COLOR_OF.tablet,
  },
  {
    name: 'laptop',
    label: m.home_house_laptop,
    place: 'house-tag house-tag-room',
    color: COLOR_OF.laptop,
  },
  { name: 'phone', label: m.home_house_phone, place: 'house-tag', color: COLOR_OF.phone },
] as const;

type TagStyle = CSSProperties & Record<`--${string}`, string>;

const percent = (number: number) => `${number.toFixed(1)}%`;

/** Its place in both of the still pictures, for the style sheet to choose. */
function atRest(name: HouseName): TagStyle {
  const { wide, tall } = AT_REST[name];
  return {
    '--wide-x': percent(wide[0]),
    '--wide-y': percent(wide[1]),
    '--tall-x': percent(tall[0]),
    '--tall-y': percent(tall[1]),
  };
}

/** Moves a name to its place in the live scene. */
export function moveTag(tag: HTMLElement, { x, y }: Place): void {
  tag.style.setProperty('--x', percent(100 * x));
  tag.style.setProperty('--y', percent(100 * y));
}

/** Gives a name back its place in the still picture. */
export function restTag(tag: HTMLElement): void {
  tag.style.removeProperty('--x');
  tag.style.removeProperty('--y');
}

function keep(tags: Tags, name: HouseName, tag: HTMLElement | null): void {
  if (tag) {
    tags.current.set(name, tag);
  } else {
    tags.current.delete(name);
  }
}

/** What everything in the house is, with the colour of the cable that goes to it. */
export function NameTags({ tags }: Readonly<{ tags: Tags }>) {
  return TAGS.map(({ name, label, place, ...way }) => (
    <p
      key={name}
      ref={(tag) => keep(tags, name, tag)}
      dir="auto"
      className={place}
      style={atRest(name)}
    >
      {'color' in way && <span style={{ background: WHEEL_COLORS[way.color] }} />}
      {label()}
    </p>
  ));
}
