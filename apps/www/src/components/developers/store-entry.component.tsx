import { icon } from 'virtual:kroma-example';
import { useState } from 'react';
import { appWords } from '#site/lib/developers/example';
import { m } from '#site/paraglide/messages';

/** The example module as whoever runs a server finds it. */
export function StoreEntry() {
  const [isInstalled, setIsInstalled] = useState(false);
  return (
    <div className="dev-store mt-5 flex flex-wrap items-center gap-4 p-5">
      <img src={icon} alt="" width={52} height={52} className="flex-none rounded-[23%]" />
      <div className="min-w-40 flex-1">
        <p className="font-display text-xl font-bold tracking-[-0.025em]">Tonight</p>
        <p className="text-pretty text-sm text-muted">{m.dev_store_tagline()}</p>
      </div>
      <button
        type="button"
        onClick={() => setIsInstalled((before) => !before)}
        aria-pressed={isInstalled}
        className={isInstalled ? 'dev-app-button' : 'dev-app-button dev-app-button-main'}
      >
        {isInstalled ? appWords('installed') : appWords('install')}
      </button>
    </div>
  );
}
