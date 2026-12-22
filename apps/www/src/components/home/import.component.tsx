import { Panel } from '#site/components/home/panel.component';
import { Lockup } from '#site/components/lockup.component';
import type { SiteModule } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

const WAYS = [
  { color: '#f4b642', path: 'M50 0C50 70 150 40 150 120' },
  { color: '#a855f7', path: 'M150 0V120' },
  { color: '#5fbf8f', path: 'M250 0C250 70 150 40 150 120' },
];

const FROM = new Set(['tv.kroma.import.plex', 'tv.kroma.import.jellyfin', 'tv.kroma.import.emby']);

function Ways() {
  return (
    <svg viewBox="0 0 300 120" className="mt-3 w-full" aria-hidden="true">
      {WAYS.map(({ color, path }) => (
        <g key={color} stroke={color}>
          <path d={path} className="import-way" />
          <path d={path} pathLength={100} className="import-flow" />
        </g>
      ))}
    </svg>
  );
}

/** The three servers a household can move from, and where it arrives. */
export function Import({ modules }: Readonly<{ modules: readonly SiteModule[] }>) {
  const sources = modules.filter(({ id, icon }) => icon && FROM.has(id));
  return (
    <Panel
      title={m.home_import_title()}
      body={m.home_import_body()}
      light="#f4b642"
      className="lg:col-span-5"
    >
      <div aria-hidden className="relative mx-auto mt-auto w-full max-w-[21rem] px-6 pb-12 pt-14">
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
        <Ways />
        <p dir="ltr" className="mt-4 text-center">
          <Lockup className="h-9 translate-x-[4.3%]" />
        </p>
      </div>
    </Panel>
  );
}
