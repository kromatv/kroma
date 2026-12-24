import { IconCheck, IconDots, IconFlag, IconMoon, IconPlayerPlayFilled } from '@tabler/icons-react';
import { appWords, exampleWords } from '#site/lib/developers/example';
import { type FilmId, filmOf, MENU_FILMS } from '#site/lib/developers/films';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

export interface FilmPageProps {
  film: FilmId;
  onLook: (film: FilmId) => void;
  onKeep: () => void;
}

function Menu({ onKeep }: Readonly<{ onKeep: () => void }>) {
  return (
    <div className="dev-menu">
      <p className="dev-menu-row">
        <IconCheck size={18} stroke={1.75} aria-hidden />
        {appWords('watched')}
      </p>
      <p className="dev-menu-row">
        <IconFlag size={18} stroke={1.75} aria-hidden />
        {appWords('report')}
      </p>
      <button type="button" onClick={onKeep} className="dev-menu-row dev-menu-ours">
        <IconMoon size={18} stroke={1.75} aria-hidden />
        {exampleWords('actions.keep')}
      </button>
    </div>
  );
}

function Shelf({ film, onLook }: Readonly<Omit<FilmPageProps, 'onKeep'>>) {
  return (
    <div className="mt-auto flex gap-2.5 pt-8">
      {MENU_FILMS.map(({ id, title }) => (
        <button
          key={id}
          type="button"
          onClick={() => onLook(id)}
          aria-label={title}
          aria-pressed={id === film}
          className="dev-shelf-film"
        >
          <img src={picture(`poster-${id}`)} alt="" loading="lazy" />
        </button>
      ))}
    </div>
  );
}

/** The page of a film with its menu open, where the module put an entry. */
export function FilmPage({ film, onLook, onKeep }: Readonly<FilmPageProps>) {
  const { title, year, minutes } = filmOf(film);
  const poster = picture(`poster-${film}`);
  return (
    <div className="dev-film">
      <img key={film} src={poster} alt="" className="dev-film-backdrop" />
      <div className="flex gap-5 sm:gap-7">
        <img src={poster} alt="" className="dev-film-poster" />
        <div className="min-w-0 pt-2">
          <p className="dev-app-title">{title}</p>
          <p className="mt-1.5 text-sm text-muted">
            {year} · {m.dev_app_minutes({ count: minutes })}
          </p>
          <div className="mt-5 flex items-center gap-2.5" aria-hidden>
            <span className="dev-app-button dev-app-button-main">
              <IconPlayerPlayFilled size={16} />
              {appWords('play')}
            </span>
            <span className="dev-app-round">
              <IconDots size={20} stroke={1.75} />
            </span>
          </div>
          <Menu onKeep={onKeep} />
        </div>
      </div>
      <Shelf film={film} onLook={onLook} />
    </div>
  );
}
