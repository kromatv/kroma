import type { IconComponent } from '#site/components/download/icon';

export interface Brand {
  name: string;
  viewBox: string;
  /** How many times wider than tall the mark is. */
  ratio?: number;
  path: string;
}

/** A brand's mark, drawn as the icon a Tabler one can stand beside. */
export function brandIcon({ name, viewBox, ratio = 1, path }: Brand): IconComponent {
  return ({ size = 24, className, 'aria-hidden': hidden }) => (
    <svg
      width={typeof size === 'number' ? size * ratio : size}
      height={size}
      viewBox={viewBox}
      fill="currentColor"
      className={className}
      aria-hidden={hidden}
      aria-label={name}
      role="img"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}
