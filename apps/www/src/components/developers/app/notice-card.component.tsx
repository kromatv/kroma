import { appWords, exampleWords } from '#site/lib/developers/example';
import { filmOf } from '#site/lib/developers/films';
import type { Picked } from '#site/lib/developers/playground';
import { picture } from '#site/lib/pictures';
import { m } from '#site/paraglide/messages';

export interface NoticeCardProps {
  picked?: Picked;
  canPick: boolean;
  onPick: () => void;
}

function Notice({ film, among }: Readonly<Picked>) {
  const { title } = filmOf(film);
  return (
    <div className="dev-notice">
      <img src={picture(`poster-${film}`)} alt="" className="w-16 flex-none rounded-lg sm:w-20" />
      <div className="min-w-0">
        <p className="font-semibold">{exampleWords('picked.title', { title })}</p>
        <p className="mt-1 text-sm text-muted">{exampleWords('picked.body', { count: among })}</p>
        <span className="dev-app-button dev-app-button-main mt-4" aria-hidden>
          {appWords('watch')}
        </span>
      </div>
    </div>
  );
}

/** What everyone at home hears when a film is picked. */
export function NoticeCard({ picked, canPick, onPick }: Readonly<NoticeCardProps>) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 py-8">
      <p className="font-display text-7xl font-extrabold tracking-[-0.05em] tabular-nums">18:00</p>
      {picked ? (
        <Notice {...picked} />
      ) : (
        <p className="max-w-[24rem] text-center text-muted">{m.dev_app_no_notice()}</p>
      )}
      <button type="button" onClick={onPick} disabled={!canPick} className="dev-app-button">
        {exampleWords('page.pick')}
      </button>
    </div>
  );
}
