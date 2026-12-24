import { useMemo, useRef } from 'react';
import { useNodeHost } from './navigator-context';

interface ResumeFocus {
  onFocusInside: ((path: readonly string[]) => void) | undefined;
  /** Asks for the focus back where it last was inside node `id`, if it ever
   *  was. Called before the node registers, so the request replaces the one a
   *  control under it made and is the first to land. */
  resume: (id: string) => void;
}

function useResumeFocus({ resumes }: Readonly<{ resumes: boolean }>): ResumeFocus {
  const { host } = useNodeHost();
  const left = useRef<readonly string[]>([]);
  return useMemo(() => {
    if (!resumes) {
      return { onFocusInside: undefined, resume: () => {} };
    }
    return {
      onFocusInside: (path) => {
        left.current = path;
      },
      resume: (id) => {
        if (left.current.length > 0) {
          host.requestFocus(...left.current, id);
        }
      },
    };
  }, [host, resumes]);
}

export { useResumeFocus };
