import type { EnvironmentModuleNode, ViteDevServer } from 'vite';

/**
 * Renders again what imports the module `anchored`, for a switch the panel made.
 *
 * Only the importers that accept their own updates, and never the module
 * itself. Re-running the module the messages come from would rebuild the
 * object the app renders through while the app may be hydrating; and an
 * importer that does NOT accept is one React Refresh cannot re-render in
 * place, so re-running it throws its component away and builds a new one
 * - which is a flash on screen and lost focus, for a switch that changed
 * no code. What is left re-renders with its DOM intact, in one message: one
 * each would be its own round trip and its own paint, and the page would be seen
 * rebuilding itself a piece at a time.
 */
export function renderAgain(server: ViteDevServer, anchored: string | null): void {
  const { hot, moduleGraph } = server.environments.client;
  const importers = (anchored && moduleGraph.getModuleById(anchored)?.importers) || [];
  const accepting = [...importers].filter((one) => one.isSelfAccepting && one.url);
  for (const importer of accepting) {
    moduleGraph.invalidateModule(importer);
  }
  if (accepting.length > 0) {
    hot.send({ type: 'update', updates: accepting.map(updateOf(Date.now())) });
  }
}

function updateOf(timestamp: number) {
  return ({ url }: EnvironmentModuleNode) => ({
    type: 'js-update' as const,
    path: url,
    acceptedPath: url,
    timestamp,
  });
}
