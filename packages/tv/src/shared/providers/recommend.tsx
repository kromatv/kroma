import type { KromaClient } from '@kromatv/client';
import type { CardSection, SectionItem, SectionLayoutRequest } from '@kromatv/client/media';
import { homeLayouts } from '@kromatv/core';
import { useFlagValues } from '@kromatv/core/react';
import { useRequiredContext } from '@kromatv/ui/kit';
import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLauncherBackend } from '#tv/shared/launcher/launcher';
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
  /** The server answered for all of them, or did not. */
  isAnswered: boolean;
}

interface Recommend extends Rows {
  refresh: () => void;
  /** Asks for the rows again when the home opens. */
  revisit: () => void;
}

const NO_ROWS: Rows = { sections: [], featured: null, isAnswered: false };

const Ctx = createContext<Recommend | null>(null);

interface Request {
  client: KromaClient;
  layouts: readonly SectionLayoutRequest[];
  current: () => boolean;
  show: (rows: Partial<Rows>) => void;
}

function ask({ client, layouts, current, show }: Request): void {
  client.media
    .homeCards({ layouts })
    .then((home) => {
      if (!current()) {
        return null;
      }
      show({ sections: home });
      return home.some((section) => section.layout === 'hero') ? null : client.media.featured();
    })
    .then((pick) => {
      if (current() && pick) {
        show({ featured: pick });
      }
    })
    .catch(() => undefined)
    .finally(() => {
      if (current()) {
        show({ isAnswered: true });
      }
    });
}

function useHomeRequest(show: Request['show']): ReturnType<typeof useRevisit> {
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
    ask({ client, layouts, current: () => mine === asked.current, show });
  }, [ready, user, client, layouts, show]);

  return useRevisit(askAgain);
}

function useHomeRows(): Recommend {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const [rows, setRows] = useState<Rows>(NO_ROWS);

  useResetWhenOff({ on: ready && !!user && !!client, reset: () => setRows(NO_ROWS) });

  const show = (part: Partial<Rows>) => setRows((was) => ({ ...was, ...part }));
  return { ...rows, ...useHomeRequest(show) };
}

/** Bearer-scoped, so it must be mounted inside auth + connection; stays empty
 * until there is a session and a reachable server. */
export function RecommendProvider({ children }: Readonly<{ children: ReactNode }>) {
  const launcher = useLauncherBackend();
  const { client } = useConnection();
  const value = useHomeRows();
  const { sections } = value;

  // The same payload is not pushed again.
  const lastPushed = useRef<{ backend: typeof launcher; json: string } | null>(null);
  useEffect(() => {
    if (!launcher || !client) {
      return;
    }
    const json = JSON.stringify(buildHomeChannels(sections, client));
    if (lastPushed.current?.backend === launcher && json === lastPushed.current.json) {
      return;
    }
    // An empty push only clears what was published before.
    if (json === '[]' && lastPushed.current === null) {
      return;
    }
    lastPushed.current = { backend: launcher, json };
    launcher.setHomeChannel(json);
  }, [sections, client, launcher]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRecommend(): Recommend {
  return useRequiredContext(Ctx, 'useRecommend() must be used inside <RecommendProvider>');
}
