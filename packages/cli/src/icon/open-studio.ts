import type { IconSubject } from './icon-subject';
import { studioApp } from './studio-app';
import { studioFiles } from './studio-files';

const PORT = 4141;

/** An icon studio, running on this machine. */
export interface Studio {
  url: string;
  close: () => Promise<void>;
}

/** Serves the icon studio on `subject`, on the same port each time unless it is
 *  taken. `server` is where `kroma dev` installs each save, if anywhere. */
export function openStudio(subject: IconSubject, server: string | null): Studio {
  const files = studioFiles();
  const { fetch } = studioApp({ subject, server, tabler: files.tabler, page: files.page });
  const listen = (port: number) => Bun.serve({ port, hostname: '127.0.0.1', fetch });
  const served = firstFree(listen);
  return {
    url: `http://localhost:${served.port}`,
    close: async () => {
      await served.stop(true);
      await files.close();
    },
  };
}

function firstFree<T>(listen: (port: number) => T): T {
  try {
    return listen(PORT);
  } catch {
    return listen(0);
  }
}
