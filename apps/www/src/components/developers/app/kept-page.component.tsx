import { IconMoon } from '@tabler/icons-react';
import { exampleWords } from '#site/lib/developers/example';
import { type FilmId, filmOf } from '#site/lib/developers/films';

const WHO = 'Alex';

export interface KeptPageProps {
  kept: readonly FilmId[];
  onPick: () => void;
  onRemove: (film: FilmId) => void;
}

function Kept({ kept, onRemove }: Readonly<Omit<KeptPageProps, 'onPick'>>) {
  return (
    <ul className="dev-list">
      {kept.map((film) => (
        <li key={film} className="dev-list-row">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{filmOf(film).title}</p>
            <p className="text-sm text-muted">{exampleWords('page.keptBy', { name: WHO })}</p>
          </div>
          <button type="button" onClick={() => onRemove(film)} className="dev-app-quiet">
            {exampleWords('page.remove')}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The module's own page: the films kept, and a button that picks one. */
export function KeptPage({ kept, onPick, onRemove }: Readonly<KeptPageProps>) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="dev-app-title">{exampleWords('page.title')}</p>
          <p className="mt-1.5 max-w-[22rem] text-sm text-muted">{exampleWords('page.lead')}</p>
        </div>
        <button
          type="button"
          onClick={onPick}
          disabled={kept.length === 0}
          className="dev-app-button dev-app-button-main"
        >
          {exampleWords('page.pick')}
        </button>
      </div>
      {kept.length > 0 ? (
        <Kept kept={kept} onRemove={onRemove} />
      ) : (
        <div className="mt-14 flex flex-col items-center gap-5 text-center">
          <span className="dev-app-round size-14">
            <IconMoon size={24} stroke={1.75} aria-hidden />
          </span>
          <p className="max-w-[24rem] font-semibold">{exampleWords('page.empty')}</p>
        </div>
      )}
    </div>
  );
}
