import { exampleWords } from '#site/lib/developers/example';
import { filmsWithin } from '#site/lib/developers/films';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

/** The row the module adds to the home page. */
export function HomeRow({ minutes }: Readonly<{ minutes: number }>) {
  return (
    <div>
      <p className="dev-app-title">{exampleWords('row.title')}</p>
      <p className="mt-1.5 text-sm text-muted">{exampleWords('row.reason', { minutes })}</p>
      <ul className="dev-row">
        {filmsWithin(minutes).map((film) => (
          <li key={film.id} className="dev-row-film">
            <img src={picture(`poster-${film.id}`)} alt="" loading="lazy" />
            <p className="mt-2 truncate text-sm font-semibold">{film.title}</p>
            <p className="text-sm text-muted">{m.dev_app_minutes({ count: film.minutes })}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
