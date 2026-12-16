import type { KromaClient } from '@kromatv/client';
import type { CardSection, SectionItem, SectionLayoutRequest } from '@kromatv/client/media';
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
}

interface Recommend extends Rows {
  refresh: () => void;
}

const NO_ROWS: Rows = { sections: [], featured: null };

const Ctx = createContext<Recommend | null>(null);

interface Request {
  client: KromaClient;
  current: () => boolean;
  show: (rows: Partial<Rows>) => void;
}

function ask({ client, current, show }: Request): void {
  client.media
    .homeCards({ layouts: DRAWN_LAYOUTS })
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
    .catch(() => undefined);
}

function useHomeRequest(show: Request['show']): () => void {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const asked = useRef(0);

  const refresh = useCallback(() => {
    if (!ready || !user || !client) {
      return;
    }
    asked.current += 1;
    const mine = asked.current;
    ask({ client, current: () => mine === asked.current, show });
  }, [ready, user, client, show]);

  useEffect(() => {
    refresh();
    return () => {
      asked.current += 1;
    };
  }, [refresh]);

  return refresh;
}

function useHomeRows(): Recommend {
  const { user, ready } = useAuth();
  const { client } = useConnection();
  const [rows, setRows] = useState<Rows>(NO_ROWS);

  const active = ready && !!user && !!client;
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) {
      setRows(NO_ROWS);
    }
  }

  const show = useCallback((part: Partial<Rows>) => setRows((was) => ({ ...was, ...part })), []);
  const refresh = useHomeRequest(show);
  return useMemo(() => ({ ...rows, refresh }), [rows, refresh]);
}

/** Bearer-scoped, so it must be mounted inside auth + connection; stays empty
 * until there is a session and a reachable server. */
export function RecommendProvider({ children }: Readonly<{ children: ReactNode }>) {
  const launcher = useLauncherBackend();
  const { client } = useConnection();
  const value = useHomeRows();
  const { sections } = value;

  // Mirror the rows into the Android TV / Google TV launcher home, guarded on the
  // serialized payload so render churn does not re-push. No-op without a backend.
  const lastPushed = useRef<{ backend: typeof launcher; json: string } | null>(null);
  useEffect(() => {
    if (!launcher || !client) {
      return;
    }
    const json = JSON.stringify(buildHomeChannels(sections, client));
    if (lastPushed.current?.backend === launcher && json === lastPushed.current.json) {
      return;
    }
    // An empty push is only meaningful as a clear after something was published.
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
