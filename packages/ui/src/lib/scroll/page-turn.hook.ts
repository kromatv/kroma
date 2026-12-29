import { startTransition, useContext, useEffect, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { type PageTurns, PageTurnsContext, ScreenMotionContext } from './page-turns';

const APART_MS = 80;

interface PageTurn {
  /** Whether the row is drawn, or only its height kept. */
  drawn: boolean;
  /** Whether it has been drawn since the page is there. */
  made: boolean;
  /** How tall it was when it was last drawn, in px. */
  height: number;
  reach: () => void;
  onLayout: ((event: LayoutChangeEvent) => void) | undefined;
}

interface Row {
  turns: PageTurns;
  at: number;
}

const NOWHERE = { turns: null, at: 0 };

const isInView = (row: Row | null) => row === null || row.turns.inView(row.at);

function onTurn({ turns, at }: Row, { rest, draw }: { rest: boolean; draw: () => void }) {
  const drop = turns.onReach(() => (turns.inView(at) ? draw() : undefined));
  const id = rest ? setTimeout(draw, turns.turnOf(at) * APART_MS) : undefined;
  return () => {
    drop();
    clearTimeout(id);
  };
}

function useDrawn(row: Row | null): Pick<PageTurn, 'drawn' | 'made'> {
  const rest = useContext(ScreenMotionContext) !== 'in' || row === null;
  const [now, setNow] = useState(() => {
    const drawn = rest || isInView(row);
    return { rest, drawn, made: drawn };
  });
  if (now.rest !== rest) {
    const drawn = rest ? now.drawn : isInView(row);
    setNow({ rest, drawn, made: now.made || drawn });
  }

  const { turns, at } = now.drawn || row === null ? NOWHERE : row;
  useEffect(() => {
    const draw = () => startTransition(() => setNow({ rest, drawn: true, made: true }));
    return turns ? onTurn({ turns, at }, { rest, draw }) : undefined;
  }, [turns, at, rest]);

  return now;
}

const measured =
  ({ turns, at }: Row) =>
  ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (layout.width > 0) {
      turns.measure(at, layout.height);
    }
  };

/** When the row `at` of the page is drawn. While its screen comes in, only what is in view is, and
 *  the other rows follow one by one once it stands still. */
export function usePageTurn(at: number | undefined): PageTurn {
  const turns = useContext(PageTurnsContext);
  const row = turns && at !== undefined ? { turns, at } : null;
  const { drawn, made } = useDrawn(row);
  return {
    drawn,
    made,
    height: drawn || !row ? 0 : row.turns.heightOf(row.at),
    reach: () => row?.turns.reach(row.at),
    onLayout: row && drawn ? measured(row) : undefined,
  };
}
