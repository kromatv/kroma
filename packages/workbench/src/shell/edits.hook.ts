import { useMemo, useState } from 'react';
import type { Args } from '../story/derive';
import type { Story } from '../story/story';

interface Edits {
  args: Args;
  change: (key: string, value: unknown) => void;
  reset: () => void;
}

/** The args the story is drawn with: its own, under what the controls changed.
 * The changes to a story are kept while another one is open. */
function useEdits(story: Story | undefined, id: string): Edits {
  const [edits, setEdits] = useState<Record<string, Args>>({});
  const own = edits[id];
  const args = useMemo(() => ({ ...story?.args, ...own }), [story, own]);

  return {
    args,
    change: (key, value) => setEdits((prev) => ({ ...prev, [id]: { ...prev[id], [key]: value } })),
    reset: () => setEdits((prev) => ({ ...prev, [id]: {} })),
  };
}

export { useEdits };
