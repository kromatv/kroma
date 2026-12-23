import { picture } from '#site/lib/pictures';
import type { SiteModule } from '#site/lib/modules';

const ROWS = 3;
const STEP = 10;
const REACH = 'translateZ(-60rem)';
const APPROACH = 'translateZ(50rem)';

function rowsOf(modules: readonly SiteModule[]): SiteModule[][] {
  const long = Math.ceil(modules.length / ROWS);
  return Array.from({ length: ROWS }, (_, at) => modules.slice(at * long, (at + 1) * long));
}

interface TileProps {
  module: SiteModule;
  /** How far the tile is turned towards the middle of the wall, in degrees. */
  turn: number;
}

function Tile({ module: { name, icon }, turn }: Readonly<TileProps>) {
  return (
    <li className="module-tile" style={{ transform: `${APPROACH} rotateY(${turn}deg) ${REACH}` }}>
      {icon && (
        <span className="module-icon">
          <img src={icon} alt="" aria-hidden className="module-halo" />
          <img src={icon} alt="" width={96} height={96} className="relative size-full" />
        </span>
      )}
      <span className="mt-3 text-balance text-center text-[0.8rem] font-semibold leading-tight sm:text-[0.95rem]">
        {name}
      </span>
    </li>
  );
}

/** Every official module, on a wall that curves around the reader. */
export function ModuleWall({ modules }: Readonly<{ modules: readonly SiteModule[] }>) {
  return (
    <div className="module-room">
      <div className="module-wall">
        {rowsOf(modules).map((row) => (
          <ul key={row[0]?.id} className="module-row">
            {row.map((module, at) => (
              <Tile key={module.id} module={module} turn={((row.length - 1) / 2 - at) * STEP} />
            ))}
          </ul>
        ))}
      </div>
      <img
        src={picture('podium')}
        alt=""
        width={2200}
        height={739}
        loading="lazy"
        className="module-podium"
      />
    </div>
  );
}
