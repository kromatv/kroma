import type { KromaClient } from '@kromatv/client';
import type { CardSection, SectionItem, SectionLayoutRequest } from '@kromatv/client/media';
import { homeLayouts } from '@kromatv/core';
import { useFlagValues } from '@kromatv/core/react';
import { useRequiredContext } from '@kromatv/ui/kit';
import {
  createContext,
  type ReactNode,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type LauncherBackend, useLauncherBackend } from '#tv/shared/launcher/launcher';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { useRevisit } from '#tv/shared/revisit.hook';
import { useResetWhenOff } from '#tv/shared/switched-off.hook';
import { buildHomeChannels } from '#tv/shared/launcher/cards';

const DRAWN_LAYOUTS: readonly SectionLayoutRequest[] = [
  'hero',
  'spotlight',
  'collection',
  'ranked',
  'wide',
];

interface Rows {
  sections: CardSection[];
  featured: SectionItem | null;
  /** The top of them is there, or the server did not answer. */
  isAnswered: boolean;
  /** The rows under the top are still being read. */
  isPartial: boolean;
}

interface Recommend extends Rows {
  refresh: () => void;
  /** Asks for the rows again when the home opens. */
  revisit: () => void;
}

const NO_ROWS: Rows = { sections: [], featured: null, isAnswered: false, isPartial: false };

const Ctx = createContext<Recommend | null>(null);

interface Shown {
  show: (rows: Partial<Rows>) => void;
  showTop: (top: CardSection) => void;
}

interface Request extends Shown {
  client: KromaClient;
  layouts: readonly SectionLayoutRequest[];
  current: () => boolean;
}

const isHero = ({ layout }: CardSection) => layout === 'hero';

const DONE = { isAnswered: true, isPartial: false } as const;

async function ask({ client, layouts, current, show, showTop }: Request): Promise<void> {
  let showWhole = show;
  const first = (top: CardSection) => {
    if (current() && isHero(top)) {
      showTop(top);
      showWhole = (rows) => startTransition(() => show(rows));
    }
  };
  try {
    const home = await client.media.homeCards({ layouts, first });
    if (current() && home.some(isHero)) {
      showWhole({ sections: home, ...DONE });
    } else if (current()) {
      show({ sections: home });
      const featured = await client.media.featured();
      show(current() ? { featured, ...DONE } : {});
    }
  } catch {
    show(current() ? DONE : {});
  }
}

function useHomeRequest({ show, showTop }: Shown): ReturnType<typeof useRevisit> {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const flags = useFlagValues();
  const layouts = useMemo(() => homeLayouts(DRAWN_LAYOUTS, flags), [flags]);
  const asked = useRef(0);

  const askAgain = useCallback(() => {
    asked.current += 1;
    if (!ready || !user || !client) {
      return;
    }
    const mine = asked.current;
    void ask({ client, layouts, current: () => mine === asked.current, show, showTop });
  }, [ready, user, client, layouts, show, showTop]);

  return useRevisit(askAgain);
}

function useHomeRows(): Recommend {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const [rows, setRows] = useState<Rows>(NO_ROWS);

  useResetWhenOff({ on: ready && !!user && !!client, reset: () => setRows(NO_ROWS) });

  const show = (part: Partial<Rows>) => setRows((was) => ({ ...was, ...part }));
  const showTop = (top: CardSection) =>
    setRows((was) =>
      was.isAnswered ? was : { ...was, sections: [top], isAnswered: true, isPartial: true },
    );
  return { ...rows, ...useHomeRequest({ show, showTop }) };
}

interface Pushed {
  backend: LauncherBackend;
  json: string;
}

/** An empty push only clears what was published before. */
const isNews = (last: Pushed | null, { backend, json }: Pushed): boolean =>
  last ? last.backend !== backend || last.json !== json : json !== '[]';

/** Bearer-scoped, so it must be mounted inside auth + connection; stays empty
 * until there is a session and a reachable server. */
export function RecommendProvider({ children }: Readonly<{ children: ReactNode }>) {
  const launcher = useLauncherBackend();
  const { client } = useConnection();
  const value = useHomeRows();
  const { sections, isPartial } = value;

  const lastPushed = useRef<Pushed | null>(null);
  useEffect(() => {
    if (!launcher || !client || isPartial) {
      return;
    }
    const push = {
      backend: launcher,
      json: JSON.stringify(buildHomeChannels(sections, client)),
    };
    if (isNews(lastPushed.current, push)) {
      lastPushed.current = push;
      launcher.setHomeChannel(push.json);
    }
  }, [sections, isPartial, client, launcher]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRecommend(): Recommend {
  return useRequiredContext(Ctx, 'useRecommend() must be used inside <RecommendProvider>');
}
