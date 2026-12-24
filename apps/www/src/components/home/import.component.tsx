import type { CSSProperties } from 'react';
import { Panel } from '#site/components/home/panel.component';
import { Lockup } from '#site/components/lockup.component';
import type { SiteModule } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

const WIDE = 300;
const MIDDLE = 150;

/** How large the light of a comet is, in the units of the drawing. */
const LIGHT = 14;

/** Where each of them leaves, and how far it leans on its way to the middle, in degrees. */
const WAYS = [
  { from: 50, lean: -66, path: 'M50 0C50 70 150 40 150 120' },
  { from: MIDDLE, lean: 0, path: 'M150 0V120' },
  { from: 250, lean: 66, path: 'M250 0C250 70 150 40 150 120' },
];

const COLORS: Readonly<Record<string, string>> = {
  'tv.kroma.import.plex': '#f4b642',
  'tv.kroma.import.jellyfin': '#a855f7',
  'tv.kroma.import.emby': '#5fbf8f',
};

type Flight = CSSProperties & Record<'--across' | '--lean' | '--after', string | number>;

function flightOf(way: number): Flight {
  const { from, lean } = WAYS[way] ?? { from: MIDDLE, lean: 0 };
  return {
    left: `${(100 * from) / WIDE}%`,
    '--across': `${(100 * (MIDDLE - from)) / LIGHT}%`,
    '--lean': `${lean}deg`,
    '--after': way / WAYS.length,
  };
}

function Ways({ colors }: Readonly<{ colors: readonly string[] }>) {
  return (
    <div className="relative mt-3">
      <svg aria-hidden viewBox={`0 0 ${WIDE} 120`} className="w-full">
        {WAYS.slice(0, colors.length).map(({ path }, way) => (
          <path key={path} d={path} stroke={colors[way]} className="import-way" />
        ))}
      </svg>
      {colors.slice(0, WAYS.length).map((color, way) => (
        <span key={color} className="import-comet" style={{ color, ...flightOf(way) }}>
          <span />
        </span>
      ))}
    </div>
  );
}

function Sources({ sources }: Readonly<{ sources: readonly SiteModule[] }>) {
  return (
    <div className="grid grid-cols-3 justify-items-center">
      {sources.map(({ id, icon }) => (
        <img
          key={id}
          src={icon ?? ''}
          alt=""
          width={72}
          height={72}
          className="import-icon size-16"
        />
      ))}
    </div>
  );
}

/** The three servers a household can move from, and where it arrives. */
export function Import({ modules }: Readonly<{ modules: readonly SiteModule[] }>) {
  const sources = modules.filter(({ id, icon }) => icon && COLORS[id]);
  return (
    <Panel
      title={m.home_import_title()}
      body={m.home_import_body()}
      light="#f4b642"
      className="lg:col-span-5"
    >
      <div
        aria-hidden
        dir="ltr"
        className="relative mx-auto mt-auto w-full max-w-[21rem] px-6 pb-12 pt-14"
      >
        <Sources sources={sources} />
        <Ways colors={sources.map(({ id }) => COLORS[id] ?? '')} />
        <p className="mt-4 text-center">
          <Lockup className="h-9 translate-x-[4.3%]" />
        </p>
      </div>
    </Panel>
  );
}
