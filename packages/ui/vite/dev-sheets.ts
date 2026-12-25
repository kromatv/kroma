import { isServed, servedUrl } from './stylesheet-id.ts';

interface DevModule {
  id: string | null;
  type?: string;
}

interface CssUpdate {
  type: 'css-update';
  path: string;
  acceptedPath: string;
  timestamp: number;
}

/** The parts of a dev server's environment a stylesheet is swapped through. */
export interface DevEnvironment {
  moduleGraph: {
    getModuleById(id: string): DevModule | undefined;
    invalidateModule?(module: DevModule): void;
  };
  reloadModule?(module: DevModule): unknown;
  hot?: { send(payload: { type: 'update'; updates: CssUpdate[] }): void };
}

// The id of a sheet of ours is no address, and Vite would hand it to the page
// as one: a <link> is told the address it was loaded from.
function relink({ moduleGraph, hot }: DevEnvironment, module: DevModule, path: string): void {
  moduleGraph.invalidateModule?.(module);
  hot?.send({
    type: 'update',
    updates: [{ type: 'css-update', path, acceptedPath: path, timestamp: Date.now() }],
  });
}

async function reload(environment: DevEnvironment, id: string, base: string): Promise<void> {
  const module = environment.moduleGraph.getModuleById(id);
  if (module?.type === 'css' && isServed(id)) {
    relink(environment, module, servedUrl(base, id));
  } else if (module) {
    await environment.reloadModule?.(module);
  }
}

/** Has the page take the stylesheets under `ids` again, as they are now. */
export async function reloadSheets(
  environment: DevEnvironment | undefined,
  ids: Iterable<string>,
  base: string,
): Promise<void> {
  if (environment?.reloadModule) {
    await Promise.all([...ids].map((id) => reload(environment, id, base)));
  }
}
